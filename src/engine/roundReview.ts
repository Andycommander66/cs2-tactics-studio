import { CS_MAPS } from '../data/maps';
import type { ReplayDemo, ReplayEvent, ReplayRound, TeamSide } from '../types/replay';
import type { ReviewMoment, StratActor, StratDocument, StratKeyframe, StratUtility } from '../types/strat';
import { resolvePlayerSide } from './replayState';
import { distribution, interpolateKey, measuredPosition, zoneAt, visibleAt } from './reviewTracks';

type Kill = Extract<ReplayEvent, { type: 'kill' }>;
const coord = (n: number) => Math.round(n * 10) / 10;
const safeText = (text: string) => text.replace(/\d{17,}/g, 'player').replace(/[<>\r\n]/g, '').slice(0, 100);
const finitePoint = (p: number[]) => p.length === 3 && p.every(Number.isFinite);
const between = (r: ReviewClock, t: number) => t >= r.freezeEndTick && t <= r.endTick;

// Split wherever a retained segment would lose a turn, floor change or look direction.
// Always measure error against the original samples, including stationary rotations.
export function simplifyTrack(points: StratKeyframe[]) {
  if (points.length <= 2) return points;
  const keep = new Set([0, points.length - 1]);
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    if (end <= start + 1) continue;
    let max = 1, split = -1;
    for (let i = start + 1; i < end; i++) {
      const p = points[i];
      const q = interpolateKey(points[start], points[end], p.t);
      const angle = Math.abs(((p.yaw ?? 0) - q.yaw + 540) % 360 - 180);
      const error = Math.max(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / 8, angle / 12);
      if (error > max) { max = error; split = i; }
    }
    if (split !== -1) {
      keep.add(split);
      stack.push([start, split], [split, end]);
    }
  }
  return points.filter((_, i) => keep.has(i));
}

function roundTracks(demo: ReplayDemo, round: ReplayRound, kills: Kill[], anonymize: boolean) {
  const rate = demo.meta.tickRate;
  const zero = round.freezeEndTick;
  const roster = new Map(demo.meta.players.map(p => [p.id, p]));
  const actors = new Map<number, StratActor>();
  const slots = { CT: 0, T: 0 };
  const missing = new Set<number>();
  const times = new Map<number, number>();
  let previous = -Infinity;
  let lastFreeze = round.frames.length - 1;
  while (lastFreeze >= 0 && round.frames[lastFreeze][0] > zero) lastFreeze--;
  for (let i = Math.max(0, lastFreeze); i < round.frames.length; i++) {
    const [tick, frame] = round.frames[i];
    if (tick <= previous || tick > round.endTick) continue;
    previous = tick;
    const t = Math.max(0, (tick - zero) / rate);
    for (const pf of frame) {
      const [id, x, y, z, yaw, hp] = pf;
      if (![id, x, y, z, yaw, hp].every(Number.isFinite)) continue;
      const meta = roster.get(id);
      let actor = actors.get(id);
      const alive = hp > 0 && Boolean(pf[11] & 1);
      if (!actor && alive) {
        const side = resolvePlayerSide(pf, meta, round);
        if (slots[side] >= 5) { missing.add(id); continue; }
        const slot = ++slots[side];
        const label = (!anonymize && meta?.name && safeText(meta.name)) || side + ' ' + slot;
        const death = kills.find(k => k.victimId === id);
        actor = {
          id: side.toLowerCase() + slot, side, slot, label, keyframes: [],
          recording: { from: t, ...(death && { until: (death.tick - zero) / rate, reason: 'kill' as const }) },
        };
        actors.set(id, actor);
      }
      if (!actor) continue;
      const rec = actor.recording!;
      if (!alive && rec.until === undefined) { rec.until = t; rec.reason = 'hp'; }
      if (!alive || (rec.until !== undefined && t >= rec.until)) continue;
      const last = actor.keyframes.at(-1);
      if (last && t <= last.t) continue;
      if (last && t - last.t > Math.max(0.75, 3 / (demo.meta.sampleRate || 8))) {
        (rec.gaps ??= []).push([last.t, t]);
      }
      times.set(id, t);
      actor.keyframes.push({ t, x: coord(x), y: coord(y), z: coord(z), yaw: coord(yaw) });
    }
  }
  for (const [id, actor] of actors) {
    const rec = actor.recording!;
    const end = times.get(id);
    if (end === undefined) { actors.delete(id); continue; }
    if (rec.until === undefined && (round.endTick - zero) / rate - end > 0.75) {
      rec.until = end + 1 / rate;
      rec.reason = 'track-end';
    }
    if (rec.until !== undefined && rec.until - end > 0.75) (rec.gaps ??= []).push([end, rec.until]);
    const keys = actor.keyframes;
    if (rec.gaps?.length) {
      const anchors = new Set(rec.gaps.flat());
      let start = 0;
      actor.keyframes = [];
      for (let i = 1; i < keys.length; i++) {
        if (anchors.has(keys[i].t)) {
          actor.keyframes.push(...simplifyTrack(keys.slice(start, i + 1)).slice(0, -1));
          start = i;
        }
      }
      actor.keyframes.push(...simplifyTrack(keys.slice(start)));
    } else actor.keyframes = simplifyTrack(keys);
  }
  return { actors, missing: missing.size };
}

export interface RoundOptions {
  side: TeamSide;
  id: string;
  title?: string;
  anonymize?: boolean;
  en?: boolean;
  sourceDigest?: string;
}

export function makeReview(demo: ReplayDemo, round: ReplayRound, options: RoundOptions): StratDocument {
  if (round.roundEndTick !== undefined && round.roundEndTick <= round.endTick && round.roundEndTick > round.freezeEndTick) {
    round = { ...round, endTick: round.roundEndTick };
  }
  const { en = false, anonymize = true } = options;
  const tr = (zh: string, english: string) => en ? english : zh;
  const { map, tickRate: rate } = demo.meta;
  const seconds = (tick: number) => (tick - round.freezeEndTick) / rate;
  const duration = seconds(round.endTick);
  if (!CS_MAPS[map] || !Number.isFinite(rate) || rate <= 0 || !(duration > 0 && duration <= 180)) {
    throw new Error(tr('地图或回合时间无效，请检查冻结结束和回合结束 tick。', 'Invalid map or round clock. Check the freeze and end ticks.'));
  }
  const kills = round.events.filter((e): e is Kill => e.type === 'kill' && between(round, e.tick)).sort((a, b) => a.tick - b.tick);
  const { actors, missing } = roundTracks(demo, round, kills, anonymize);
  const sourceName = anonymize ? CS_MAPS[map].name : safeText(demo.title);
  const doc = describeRound(map, rate, round, actors, { ...options, sourceName }, missing);
  if (demo.source?.includes('Showcase')) {
    doc.review!.simulation = true;
    doc.review!.caveats.unshift(tr('内置模拟回合，仅演示流程。','Built-in simulation for practice.'));
  }
  return doc;
}

// Used by both new recordings and old boards with independently verified event data.
export type ReviewClock = Pick<ReplayRound, 'number' | 'events' | 'freezeEndTick' | 'endTick' | 'winner'> &
  Partial<Pick<ReplayRound, 'score' | 'reason' | 'economy'>>;
export function describeRound(map: StratDocument['map'], rate: number, round: ReviewClock, actors: Map<number, StratActor>,
    options: RoundOptions & { sourceName: string }, missing = 0): StratDocument {
  const { side, sourceName, en = false } = options;
  const tr = (zh: string, english: string) => en ? english : zh;
  const seconds = (tick: number) => (tick - round.freezeEndTick) / rate;
  const duration = seconds(round.endTick);
  const kills = round.events.filter((e): e is Kill => e.type === 'kill' && between(round, e.tick)).sort((a,b) => a.tick - b.tick);
  const all = [...actors.values()];
  const own = all.filter(a => a.side === side);
  const opponents = all.filter(a => a.side !== side);
  if (!own.length || !opponents.length) throw new Error(tr('本局缺少一方的有效轨迹，无法生成双方讲解板。', 'Both teams need valid tracks for a review.'));
  const caveats = [
    tr('位置为采样近似。距离不代表可见，建议与实录分开，未读取队内语音。', 'Positions are sampled. Distance does not prove visibility or intent. No team comms.'),
  ];
  if (own.length !== 5 || opponents.length !== 5 || missing) caveats.push(tr('仅展示已记录的参赛者，未补齐缺席队员。', 'Partial roster. No missing players were invented.'));
  if (all.some(a => a.recording?.gaps || a.recording?.reason === 'track-end')) caveats.push(tr('位置缺失处中断显示，轨迹结束不计为击杀。', 'Missing samples interrupt tracks. Track ends are not kills.'));
  const utilities: StratUtility[] = [];
  const moments: ReviewMoment[] = [];
  const point = (at: number, moment: Omit<ReviewMoment, 'at' | 'id' | 'opponent'>) => {
    if (!(at >= 0 && at <= duration)) return;
    moments.push({ ...moment, at, id: 'm' + moments.length, opponent: distribution(map, opponents, at, en) });
  };
  point(0, { kind: 'opening', title: tr('冻结结束', 'Live start'), fact: distribution(map, own, 0, en),
    context: tr('开局 ' + Math.min(12, duration).toFixed(1) + ' 秒时，对方' + distribution(map, opponents, Math.min(12, duration), false),
      'Opponents at ' + Math.min(12, duration).toFixed(1) + 's · ' + distribution(map, opponents, Math.min(12, duration), true)),
    prompt: tr('开局谁在前位？观察首颗道具和第一名支援队员是否同步到达。', 'Who takes first contact? Check if utility and support arrive together.') });

  const firstHurt = round.events.filter((e): e is Extract<ReplayEvent,{type:'hurt'}> =>
    e.type === 'hurt' && between(round, e.tick) && e.attackerId !== undefined && actors.has(e.attackerId) &&
    actors.has(e.victimId) && actors.get(e.attackerId)?.side !== actors.get(e.victimId)?.side
  ).sort((a, b) => a.tick - b.tick)[0];
  if (firstHurt && (!kills.length || firstHurt.tick < kills[0].tick)) {
    const target = actors.get(firstHurt.victimId)!;
    const attacker = actors.get(firstHurt.attackerId!)!;
    point(seconds(firstHurt.tick), { kind: 'contact', title: tr('首次伤害', 'First damage'),
      fact: attacker.label + ' → ' + target.label + ' · ' + firstHurt.damage + ' HP',
      prompt: tr('判断先有道具伤害还是枪线接触，谁能根据这条信息改变站位？', 'Was it utility or a duel? Who can reposition on this information?') });
  }

  const consumed = new Set<Kill>();
  for (const kill of kills) {
    const victim = actors.get(kill.victimId);
    const killer = actors.get(kill.attackerId);
    const at = seconds(kill.tick);
    const before = Math.max(0, at - 0.125);
    const here = victim && measuredPosition(victim, before);
    const support = victim && here ? all.filter(a => a !== victim && a.side === victim.side && visibleAt(a, at))
      .flatMap(a => {
        const p = measuredPosition(a, before);
        return p ? [{ actor: a.id, label: a.label, distance: Math.round(Math.hypot(p.x - here.x, p.y - here.y, p.z - here.z)) }] : [];
      }).sort((a,b) => a.distance - b.distance)[0] : undefined;
    let next: Kill | undefined;
    if (victim && killer && killer.side !== victim.side) {
      // A return kill only answers the latest eligible casualty.
      next = kills.find(other => {
        if (other.tick <= kill.tick || other.tick - kill.tick > 5 * rate || consumed.has(other)) return false;
        if (other.attackerId === kill.victimId || other.victimId !== kill.attackerId || actors.get(other.attackerId)?.side !== victim.side) return false;
        return !kills.some(k => k.tick > kill.tick && k.tick < other.tick && k.attackerId === kill.attackerId &&
          actors.get(k.victimId)?.side === victim.side);
      });
    }
    if (next) consumed.add(next);
    const trader = next && actors.get(next.attackerId);
    const trade = next && trader ? { actor: trader.id, delay: (next.tick - kill.tick) / rate } : undefined;
    const title = !victim ? tr('击杀记录', 'Kill') : victim.side === side ? tr('我方阵亡', 'Ally down') : tr('对方阵亡', 'Enemy down');
    const action = (killer?.label || tr('环境 / 未知', 'World / unknown')) + ' → ' + (victim?.label || '?') + ' · ' + safeText(kill.weapon || '');
    const info = support ? tr('阵亡者最近的队友 ' + support.label + '，约 ' + support.distance + ' u', 'Closest ally ' + support.label + ', ~' + support.distance + ' u') : '';
    const traded = trade ? tr(trader!.label + ' 在 ' + trade.delay.toFixed(2) + ' 秒后补枪', trader!.label + ' traded in ' + trade.delay.toFixed(2) + 's')
      : killer && victim && victim.side !== killer.side ? tr('未记录 5 秒内补枪', 'No trade recorded within 5s') : '';
    const alive = (team: StratActor[], time: number) => team.filter(a => visibleAt(a,time)).length;
    const numbers = (time: number) => alive(own,time) + 'v' + alive(opponents,time);
    const total = tr('我方人数对比 ', 'Us vs them ') + numbers(Math.max(0, at - 1 / rate)) + ' → ' + numbers(at);
    const hereAfter = Math.min(duration, at + 3);
    const where = killer && measuredPosition(killer, at);
    const move = killer && measuredPosition(killer, hereAfter);
    const distance = where && move && Math.round(Math.hypot(where.x-move.x,where.y-move.y,where.z-move.z));
    const context = [total, where && killer && tr(killer.label + ' 在' + zoneAt(map, where, false) + '交火',
      killer.label + ' fought near ' + zoneAt(map, where, true)), distance != null && hereAfter - at >= 3 &&
      tr('随后 3 秒位移约 ' + distance + ' u', 'Moved ~' + distance + ' u in the next 3s')].filter(Boolean).join(' · ');
    let hypothesis: string | undefined;
    if (victim && killer && killer.side !== victim.side) {
      if (trade && trader) {
        hypothesis = tr(trader.label + ' 能在短时间内击杀同一名对手。拉开第二条枪线可能让对手来不及重新架枪，也可能是延时道具造成击杀。',
          trader.label + ' answered quickly. A second angle may have denied a reset. Check for delayed utility damage too.');
      } else if (support && support.distance > 1000) {
        hypothesis = tr(support.label + ' 距离较远，若要移动到原交火位置再接战，可能错过补枪窗口。先退到能互保的位置可减少连续掉人。',
          support.label + ' was far away. Crossing that distance could cost the trade window. Falling back may prevent a second loss.');
      } else if (support && support.distance < 300) {
        hypothesis = tr(support.label + ' 离阵亡者很近，仍没有及时补枪。可能被掩体或烟隔开，也可能两人面向不同方向。',
          support.label + ' was close, but no quick trade followed. Check for cover, smoke or different look directions.');
      } else if (distance != null && distance > 300 && hereAfter - at >= 3) {
        hypothesis = tr(killer.label + ' 击杀后迅速换位，可能是为了避开对手按最后报点进行的预瞄。',
          killer.label + ' moved quickly after the kill, possibly to avoid a pre-aimed return peek.');
      }
    }
    point(at, { kind: 'kill', title, context, hypothesis, fact: [action, info, traded].filter(Boolean).join(' · '),
      killer: killer?.id, victim: victim?.id, trade, support: support && { actor: support.actor, distance: support.distance },
      position: finitePoint([kill.vx, kill.vy, kill.vz]) ? [kill.vx,kill.vy,kill.vz] : undefined,
      prompt: victim?.side === side
        ? trade ? tr('回看补枪前的距离和掩体，谁在封第二条枪线？', 'Check spacing, cover and the second angle before the trade.')
          : tr('谁能接替失去的枪线？若支援被烟隔开，先退到可互保的位置。', 'Who covers the lost angle? Regroup if smoke cuts off support.')
        : tr('人数变化后，检查对方是否在附近架补枪。先确认队友能跟上再争下一区域。', 'Check the return angle and support before taking more space.') });
  }
  for (const e of round.events) {
    if (e.type === 'grenade') {
      const actor = actors.get(e.throwerId);
      if (!actor || !between(round, e.throwTick) || e.detonateTick < e.throwTick || !finitePoint(e.from) || !finitePoint(e.to)) continue;
      const at = seconds(e.throwTick);
      const possibleDrop = actor.recording?.until !== undefined && at >= actor.recording.until - 1 / rate;
      const path = (e.path ?? []).filter(([tick,x,y,z]) => tick >= e.throwTick && tick <= e.detonateTick && finitePoint([x,y,z]))
        .map(([tick,x,y,z]) => [seconds(tick),coord(x),coord(y),coord(z)] as [number,number,number,number]).sort((a,b)=>a[0]-b[0]);
      const samples = path.filter((p,i) => !i || p[0] > path[i-1][0]);
      const label = actor.label + ' · ' + e.grenadeType + (possibleDrop ? tr('（疑似掉落）',' (possible drop)') : '');
      const flightSec = (e.detonateTick - e.throwTick) / rate;
      const durationSec = Math.max(0, ((e.extinguishedTick ?? e.expireTick) - e.detonateTick) / rate);
      if (!Number.isFinite(flightSec + durationSec)) continue;
      utilities.push({ id: 'throw-' + utilities.length, type: e.grenadeType, actorId: actor.id,
        from: [...e.from], to: [...e.to], label, tThrow: at, flightSec, durationSec,
        samples: samples.length >= 2 ? samples : undefined, evidence: possibleDrop ? 'possible-drop' : samples.length >= 2 ? 'sampled' : 'endpoints' });
      if (!possibleDrop) {
        const end = seconds(e.detonateTick);
        const area = zoneAt(map, { x: e.to[0], y: e.to[1], z: e.to[2] }, en);
        const extra = e.grenadeType === 'flash' ? round.events.filter(b => b.type === 'blind' && b.attackerId === e.throwerId &&
          b.tick >= e.detonateTick && b.tick - e.detonateTick <= rate * 0.3).length : 0;
        const before = distribution(map, opponents, at, en);
        const after = distribution(map, opponents, Math.min(duration, end + 3), en);
        const context = end + 3 <= duration ? (before === after ?
          tr('落地 3 秒后，对方报点分布未变。', 'The same opponent distribution 3s after landing.') :
          tr('落地 3 秒后对方分布为' + after, 'Opponents 3s after landing · ' + after)) : undefined;
        const hypothesis = e.grenadeType === 'smoke'
          ? tr('这颗烟可能想隔开' + area + '的一条枪线。观察烟起时，哪名队员可以减少需要同时检查的角度。',
            'This smoke may isolate a sightline near ' + area + '. Who has fewer angles to clear as it blooms?')
          : e.grenadeType === 'flash'
            ? tr('这颗闪可能为靠近' + area + '的队员争取先出枪的时间。核对爆点和探身是否同步。',
              'This flash may buy the first shot near ' + area + '. Compare the detonation and peek.')
            : ['molotov','incendiary'].includes(e.grenadeType)
              ? tr('火可能用于逼离' + area + '的近点或拖延支援。检查谁能接住被迫移动的对手。',
                'Fire may clear a close angle or delay support at ' + area + '. Check who watches the escape route.')
              : undefined;
        point(at, { kind: 'utility', context, hypothesis, title: actor.side + ' · ' + e.grenadeType, position: [...e.from],
          fact: label + ' → ' + area + ' · ' + end.toFixed(2) + 's' + (extra ? tr(' · 邻近致盲记录 ' + extra, ' · nearby blind events ' + extra) : ''),
          prompt: tr('落点前后谁在移动？核对道具到达后 3 秒内，队友能否接上枪线。', 'Compare who moved within three seconds of landing. Could teammates follow?') });
      }
    } else if (e.type === 'bomb_planted' || e.type === 'bomb_defused' || e.type === 'bomb_exploded') {
      const kind = e.type === 'bomb_planted' ? 'plant' : e.type === 'bomb_defused' ? 'defuse' : 'explosion';
      const title = (kind === 'plant' ? tr('下包', 'Plant') : kind === 'defuse' ? tr('拆包', 'Defuse') : tr('爆炸', 'Explosion')) + ' ' + (e.site || '');
      point(seconds(e.tick), { kind, title, position: finitePoint([e.x,e.y,e.z]) ? [e.x,e.y,e.z] : undefined,
        fact: [title, e.playerId !== undefined && actors.get(e.playerId)?.label].filter(Boolean).join(' · '),
        prompt: kind !== 'plant' ? tr('回看下包后留给回防和拆包的时间，再选择推演起点。','Check the retake time before choosing a practice point.') : side === 'CT' ? tr('哪两条回防路线能同时到达？谁先接触，谁留拆包时间？','Which retake routes arrive together? Who protects the defuse?')
          : tr('谁能看到包，谁负责断后？检查交叉枪线能否覆盖拆包。','Who watches the bomb and the flank? Check the crossfire.') });
    }
  }
  if (utilities.some(u => u.evidence !== 'sampled')) caveats.push(tr('缺少实体采样的弹道用直线示意，疑似掉落不生成教学点。','Unsampled flights are schematic. Possible drops are not lineups.'));
  point(duration, { kind: 'end', title: tr('回合结束', 'Round end'), fact: round.winner + tr(' 获胜', ' win') + (round.reason ? ' · ' + round.reason : ''),
    prompt: tr('从一个关键决定重新推演，比较人员和道具的先后顺序。','Try another decision and compare the order of players and utility.') });
  moments.sort((a, b) => a.at - b.at);
  const landmarks = [moments[0], moments.find(m => m.kind === 'contact' || m.kind === 'kill'), moments.find(m => m.kind === 'plant')]
    .filter((m): m is ReviewMoment => !!m && m.at < duration)
    .filter((m, i, list) => !i || m.at > list[i - 1].at);
  return {
    version: 1, id: options.id, map, side, duration,
    title: options.title?.trim() || CS_MAPS[map].name + ' · R' + round.number + ' · ' + side + tr(' 复盘讲解', ' review'),
    description: sourceName + ' · R' + round.number + ' · ' + tr('以冻结结束为零点，双方同步复盘。', 'Both teams, synced to freeze end.'),
    actors: own, lineups: [], drawings: [],
    phases: landmarks.map((m,i) => ({ id: 'phase-' + i, title: m.title, start: m.at, end: landmarks[i+1]?.at ?? duration, note: m.fact })),
    utilities: utilities.filter(u => own.some(a => a.id === u.actorId)),
    review: { version: 1, source: 'replay', sourceName, sourceDigest: options.sourceDigest,
      tickRate: rate, freezeTick: round.freezeEndTick, round: round.number, score: round.score && [...round.score], winner: round.winner,
      economy: round.economy && { ...round.economy }, opponents, moments, caveats,
      opposingUtilities: utilities.filter(u => opponents.some(a => a.id === u.actorId)) },
  };
}
