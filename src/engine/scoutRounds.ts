import type { ReplayDemo, TeamSide } from '../types/replay';
import { resolvePlayerSide } from './replayState';
import { classifyRoundBuy } from './tacticalMath';

const colors = ['#76caff', '#ffbb4d', '#78e9af', '#ff8282', '#ca9bff',
  '#2ce0ed', '#faea70', '#e490bc', '#ff8657', '#b9d39d'];

// One CS-Scout track per player and round. All clocks start at freeze end.
export function scoutRounds(demo: ReplayDemo) {
  const { tickRate, players } = demo.meta;
  const roster = new Map(players.map((p, i) => [p.id, { meta: p, color: colors[i % colors.length] }]));
  return demo.rounds.flatMap(round => {
    const seconds = (tick: number) => (tick - round.freezeEndTick) / tickRate;
    const paths = new Map<number, { side: TeamSide; samples: number[][]; awp: boolean }>();
    for (const [tick, frame] of round.frames) {
      if (tick > round.endTick || seconds(tick) > 116) break;
      for (const pf of frame) {
        if (!(pf[11] & 1)) continue;
        let path = paths.get(pf[0]);
        if (!path) {
          path = { side: resolvePlayerSide(pf, roster.get(pf[0])?.meta, round), samples: [], awp: false };
          paths.set(pf[0], path);
        }
        if (tick >= round.freezeEndTick && /^(weapon_)?awp$/i.test(pf[14] || pf[9])) path.awp = true;
        // Keep one sample before zero for interpolation.
        if (tick < round.freezeEndTick) path.samples.length = 0;
        path.samples.push([seconds(tick), pf[1], pf[2], pf[4]]);
      }
    }
    return Array.from(paths, ([id, { side, samples, awp }]) => {
      const player = roster.get(id);
      const buy = classifyRoundBuy(side === 'CT' ? round.economy.ctEquip : round.economy.tEquip, round.number);
      const death = round.events.find(e => e.type === 'kill' && e.victimId === id);
      const kills = round.events.filter(e => e.type === 'kill' && e.attackerId === id &&
        e.victimId !== id && paths.get(e.victimId)?.side !== side).length;
      const grenades = round.events.flatMap(e => {
        if (e.type !== 'grenade' || e.throwerId !== id) return [];
        return [{
          type: e.grenadeType === 'incendiary' ? 'molotov' : e.grenadeType,
          throw_t: seconds(e.throwTick), land_t: seconds(e.detonateTick),
          expire_t: seconds(e.extinguishedTick ?? e.expireTick), land: e.to,
          arc: e.path?.length ? e.path.map(([tick, x, y]) => [seconds(tick), x, y])
            : [[seconds(e.throwTick), ...e.from], [seconds(e.detonateTick), ...e.to]],
        }];
      });
      return {
        round_id: round.number, playerKey: String(id), name: player?.meta.name || String(id),
        color: player?.color, side, rtype: buy === '手枪局' ? 'Pistol' : 'Buy',
        path: samples, grenades, kills, awp,
        death_t: death?.type === 'kill' ? seconds(death.tick) : null,
        death_pos: death?.type === 'kill' ? [death.vx, death.vy] : null,
      };
    });
  });
}
