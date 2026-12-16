/// <reference lib="webworker" />
import { DemoReader, EntityMode } from 'cs2parser/browser';
import { CS_MAPS, normalizeMapId } from '../data/maps';
import { resolveBombsite } from '../engine/replayState';
import type {
  CompactFrame,
  CompactPlayerFrame,
  GrenadeType,
  ReplayDemo,
  ReplayEvent,
  ReplayPlayerMeta,
  ReplayRound,
  TeamSide,
} from '../types/replay';

function roundNum(n: number, dec = 1): number {
  const f = 10 ** dec;
  return Math.round((Number(n) || 0) * f) / f;
}

function normalizeWeapon(raw?: string | null): string {
  if (!raw) return 'knife';
  const low = String(raw).toLowerCase().trim();
  if (low.includes('knife') || low.includes('bayonet') || low.includes('karambit') || low.includes('daggers')) {
    return 'knife';
  }
  return low
    .replace(/^weapon_/, '')
    .replace(/[^a-z0-9_]/g, '_');
}

const WORKER_WEAPON_TIER: Record<string, number> = {
  awp: 4, ssg08: 4, scar20: 4, g3sg1: 4,
  ak47: 3, m4a1: 3, m4a1_silencer: 3, aug: 3, sg556: 3, famas: 3, galilar: 3, m249: 3, negev: 3,
  mp9: 2, mac10: 2, mp7: 2, mp5sd: 2, ump45: 2, p90: 2, bizon: 2, xm1014: 2, mag7: 2, nova: 2, sawedoff: 2,
  deagle: 1, usp_silencer: 1, hkp2000: 1, p2000: 1, glock: 1, p250: 1, fiveseven: 1, tec9: 1, cz75a: 1, elite: 1, revolver: 1,
};

function resolvePrimaryWeaponFromItems(
  items: readonly { name?: string | null }[] | null | undefined,
  activeWep: string
): string {
  let best = '';
  let bestTier = 0;
  if (items) {
    for (const it of items) {
      const n = normalizeWeapon(it?.name);
      const tier = WORKER_WEAPON_TIER[n] || 0;
      if (tier > bestTier) {
        bestTier = tier;
        best = n;
      }
    }
  }
  if (!best && WORKER_WEAPON_TIER[activeWep]) best = activeWep;
  return best;
}

function mapReason(reason?: number | string): ReplayRound['reason'] {
  const s = String(reason || '').toLowerCase();
  if (s.includes('target_bombed') || s.includes('exploded') || reason === 1) return 'bomb_exploded';
  if (s.includes('defused') || reason === 7) return 'bomb_defused';
  if (s.includes('time') || s.includes('saved') || reason === 12) return 'time';
  return 'elimination';
}

function encodeInventoryUtilMask(items?: readonly { name?: string | null }[] | null): {
  utilMask: number;
  hasC4: boolean;
} {
  if (!items || !items.length) return { utilMask: 0, hasC4: false };
  let utilMask = 0;
  let flashes = 0;
  let hasC4 = false;
  for (const item of items) {
    const n = String(item?.name || '').toLowerCase();
    if (n.includes('c4')) hasC4 = true;
    else if (n.includes('smoke')) utilMask |= 1;
    else if (n.includes('flash')) {
      flashes++;
      utilMask |= flashes >= 2 ? 4 : 2;
    } else if (n.includes('molotov') || n.includes('incgrenade')) utilMask |= 8;
    else if (n.includes('hegrenade')) utilMask |= 16;
    else if (n.includes('decoy')) utilMask |= 32;
  }
  return { utilMask, hasC4 };
}

self.onmessage = async (ev: MessageEvent<{ file: File | ArrayBuffer; fileName: string }>) => {
  const { file, fileName } = ev.data;
  const totalBytes = file instanceof File ? file.size : file.byteLength;

  try {
    if (totalBytes < 32) {
      throw new Error('文件为空或过小，无法作为 CS2 Demo 解析');
    }

    // Validate Demo magic header before allocating full parser
    const headBuf =
      file instanceof File ? await file.slice(0, 8).arrayBuffer() : file.slice(0, 8);
    const magic = new TextDecoder().decode(new Uint8Array(headBuf));
    if (magic.startsWith('HL2DEMO')) {
      throw new Error('检测到旧版 CS:GO Demo (HL2DEMO)，本工作台仅支持 Source 2 CS2 Demo (PBDEMS2)');
    }
    if (!magic.startsWith('PBDEMS2')) {
      throw new Error('无效的 .dem 文件头：该文件可能已损坏或不是标准 CS2 录像');
    }

    self.postMessage({ type: 'progress', percent: 2, stage: '初始化 CS2 解析内核...' });

    const parser = new DemoReader({ entities: EntityMode.GAMEPLAY });
    let lastProgressReport = 0;

    parser.on('progress', (bytesParsed: number) => {
      const pct = Math.min(96, Math.round((bytesParsed / Math.max(1, totalBytes)) * 92) + 4);
      if (pct - lastProgressReport >= 2) {
        lastProgressReport = pct;
        self.postMessage({
          type: 'progress',
          percent: pct,
          stage: `解析战局数据 (${pct}%)`,
        });
      }
    });

    const tickRate = 64;
    const sampleRate = 16;
    const stepTicks = Math.round(tickRate / sampleRate);

    const playerMap = new Map<string, ReplayPlayerMeta>();
    let nextPlayerId = 1;
    let ctSlot = 1;
    let tSlot = 1;

    const getOrCreatePlayerId = (
      steamId?: string,
      name?: string,
      teamNum?: number
    ): number => {
      const key = steamId || name || 'unknown';
      const existing = playerMap.get(key);
      if (existing) return existing.id;
      const initialSide: TeamSide = teamNum === 3 ? 'CT' : 'T';
      const id = nextPlayerId++;
      const slot = initialSide === 'CT' ? ctSlot++ : tSlot++;
      playerMap.set(key, {
        id,
        name: (name || `Player ${id}`).trim(),
        steamId: steamId || undefined,
        slot,
        initialSide,
      });
      return id;
    };

    interface RoundBuild {
      number: number;
      startTick: number;
      freezeEndTick: number;
      endTick: number;
      winner: TeamSide;
      reason: ReplayRound['reason'];
      score: [number, number];
      ctEquip: number;
      tEquip: number;
      isWarmup: boolean;
      ended: boolean;
      frames: CompactFrame[];
      events: ReplayEvent[];
    }

    const rounds: RoundBuild[] = [];
    let currentRound: RoundBuild | null = null;
    let ctScore = 0;
    let tScore = 0;
    let currentTick = 0;
    let matchStarted = false;
    let resolvedMapId = normalizeMapId(fileName);

    parser.on('header', (hdr) => {
      resolvedMapId = normalizeMapId(hdr.map_name);
    });

    const ensureRound = (tick: number): RoundBuild => {
      if (!currentRound) {
        currentRound = {
          number: rounds.length + 1,
          startTick: tick,
          freezeEndTick: tick,
          endTick: tick,
          winner: 'CT',
          reason: 'elimination',
          score: [ctScore, tScore],
          ctEquip: 0,
          tEquip: 0,
          isWarmup: Boolean(parser.gameRules?.isWarmup),
          ended: false,
          frames: [],
          events: [],
        };
      }
      return currentRound;
    };

    const activeGrenades = new Map<
      string,
      { throwTick: number; from: [number, number, number]; throwerId: number; side: TeamSide }
    >();

    parser.gameEvents.on('round_announce_match_start', () => {
      matchStarted = true;
      rounds.length = 0;
      ctScore = 0;
      tScore = 0;
      currentRound = null;
    });

    parser.gameEvents.on('round_start', () => {
      if (currentRound && !currentRound.isWarmup && currentRound.ended && currentRound.frames.length > 2) {
        rounds.push(currentRound);
      }
      currentRound = {
        number: rounds.length + 1,
        startTick: currentTick,
        freezeEndTick: currentTick + tickRate * 10,
        endTick: currentTick,
        winner: 'CT',
        reason: 'elimination',
        score: [ctScore, tScore],
        ctEquip: 0,
        tEquip: 0,
        isWarmup: Boolean(parser.gameRules?.isWarmup),
        ended: false,
        frames: [],
        events: [],
      };
    });

    parser.gameEvents.on('round_freeze_end', () => {
      const r = ensureRound(currentTick);
      r.freezeEndTick = currentTick;
      r.isWarmup = Boolean(parser.gameRules?.isWarmup);
      // Sample freeze-end equipment totals
      let ctEq = 0;
      let tEq = 0;
      for (const ctrl of parser.playerControllers) {
        if (!ctrl || ctrl.isHLTV) continue;
        const eq = ctrl.round_equipmentValue || 0;
        if (ctrl.teamNumber === 3) ctEq += eq;
        else if (ctrl.teamNumber === 2) tEq += eq;
      }
      r.ctEquip = ctEq;
      r.tEquip = tEq;
    });

    parser.gameEvents.on('round_end', (e: Record<string, any>) => {
      const r = ensureRound(currentTick);
      if (r.isWarmup || parser.gameRules?.isWarmup) {
        r.isWarmup = true;
        return;
      }
      const winNum = Number(e.winner);
      if (e.winner == null || (winNum !== 2 && winNum !== 3 && !/^(CT|T)$/i.test(String(e.winner)))) {
        return;
      }
      const winner: TeamSide = winNum === 3 || String(e.winner).toUpperCase() === 'CT' ? 'CT' : 'T';
      if (!r.ended) {
        if (winner === 'CT') ctScore++;
        else tScore++;
      }
      r.winner = winner;
      r.reason = mapReason(e.reason);
      r.score = [ctScore, tScore];
      r.endTick = currentTick;
      r.ended = true;
    });

    parser.gameEvents.on('player_death', (e: Record<string, any>) => {
      const r = ensureRound(currentTick);
      const victim = e.player;
      const attacker = e.attackerPlayer;
      const assister = e.assisterPlayer;
      const vid = victim ? getOrCreatePlayerId(victim.steamId, victim.name, victim.teamNumber) : 0;
      const aid = attacker ? getOrCreatePlayerId(attacker.steamId, attacker.name, attacker.teamNumber) : 0;
      const asid = assister ? getOrCreatePlayerId(assister.steamId, assister.name, assister.teamNumber) : undefined;
      const vPos = victim?.position || { x: 0, y: 0, z: 0 };
      const aPos = attacker?.position;

      r.events.push({
        type: 'kill',
        tick: currentTick,
        attackerId: aid,
        victimId: vid,
        assisterId: asid,
        attackerSide: attacker?.teamNumber === 3 ? 'CT' : 'T',
        victimSide: victim?.teamNumber === 3 ? 'CT' : 'T',
        weapon: normalizeWeapon(e.weapon),
        headshot: Boolean(e.headshot),
        wallbang: Number(e.penetrated || 0) > 0,
        throughSmoke: Boolean(e.thrusmoke),
        noScope: Boolean(e.noscope),
        blindKill: Boolean(e.attackerblind),
        flashAssist: Boolean(e.assistedflash),
        ax: aPos ? roundNum(aPos.x) : undefined,
        ay: aPos ? roundNum(aPos.y) : undefined,
        az: aPos ? roundNum(aPos.z) : undefined,
        vx: roundNum(vPos.x),
        vy: roundNum(vPos.y),
        vz: roundNum(vPos.z),
      });
    });

    parser.gameEvents.on('weapon_fire', (e: Record<string, any>) => {
      const r = ensureRound(currentTick);
      const wep = normalizeWeapon(e.weapon);
      if (wep.includes('knife') || wep.includes('grenade') || wep === 'flashbang' || wep === 'molotov') return;
      const pl = e.player;
      if (!pl || !pl.position) return;
      const pid = getOrCreatePlayerId(pl.steamId, pl.name, pl.teamNumber);
      r.events.push({
        type: 'shot',
        tick: currentTick,
        playerId: pid,
        weapon: wep,
        x: roundNum(pl.position.x),
        y: roundNum(pl.position.y),
        z: roundNum(pl.position.z),
        yaw: roundNum(pl.eyeAngles?.yaw || 0),
      });
    });

    parser.gameEvents.on('player_blind', (e: Record<string, any>) => {
      const r = ensureRound(currentTick);
      const v = e.player;
      const a = e.attackerPlayer;
      if (!v || !a) return;
      r.events.push({
        type: 'blind',
        tick: currentTick,
        attackerId: getOrCreatePlayerId(a.steamId, a.name, a.teamNumber),
        victimId: getOrCreatePlayerId(v.steamId, v.name, v.teamNumber),
        duration: roundNum(e.blind_duration || 1.5, 2),
      });
    });

    const bindBomb = (evName: any, outType: any, includeSite = false) => {
      parser.gameEvents.on(evName, (e: Record<string, any>) => {
        const r = ensureRound(currentTick);
        const pl = e.player;
        const pos = pl?.position || { x: 0, y: 0, z: 0 };
        const bx = roundNum(pos.x);
        const by = roundNum(pos.y);
        const bz = roundNum(pos.z);
        const mapMeta = CS_MAPS[resolvedMapId];
        r.events.push({
          type: outType,
          tick: currentTick,
          playerId: pl ? getOrCreatePlayerId(pl.steamId, pl.name, pl.teamNumber) : undefined,
          site: includeSite && mapMeta ? resolveBombsite(bx, by, bz, mapMeta) : undefined,
          hasKit: outType === 'bomb_defuse_start' ? Boolean(pl?.hasDefuser) : undefined,
          x: bx,
          y: by,
          z: bz,
        });
      });
    };

    bindBomb('bomb_beginplant', 'bomb_plant_start', true);
    bindBomb('bomb_abortplant', 'bomb_plant_abort');
    bindBomb('bomb_planted', 'bomb_planted', true);
    bindBomb('bomb_begindefuse', 'bomb_defuse_start');
    bindBomb('bomb_abortdefuse', 'bomb_defuse_abort');
    bindBomb('bomb_defused', 'bomb_defused', true);
    bindBomb('bomb_exploded', 'bomb_exploded', true);
    bindBomb('bomb_dropped', 'bomb_dropped');
    bindBomb('bomb_pickup', 'bomb_pickup');

    const recordDetonate = (evName: any, baseType: GrenadeType, durationSec: number) => {
      parser.gameEvents.on(evName, (e: Record<string, any>) => {
        const r = ensureRound(currentTick);
        const pl = e.player;
        const pid = pl ? getOrCreatePlayerId(pl.steamId, pl.name, pl.teamNumber) : 1;
        const side: TeamSide = pl?.teamNumber === 3 ? 'CT' : 'T';
        const gType: GrenadeType = baseType === 'molotov' && side === 'CT' ? 'incendiary' : baseType;
        const dur = gType === 'incendiary' ? 5.5 : durationSec;
        const to: [number, number, number] = [roundNum(e.x || 0), roundNum(e.y || 0), roundNum(e.z || 0)];
        const fromPos = pl?.position;
        const from: [number, number, number] = fromPos
          ? [roundNum(fromPos.x), roundNum(fromPos.y), roundNum(fromPos.z)]
          : to;
        const key = `${pid}_${baseType}`;
        const thrown = activeGrenades.get(key);
        r.events.push({
          type: 'grenade',
          id: `${gType}_${currentTick}_${e.entityid || Math.random().toString(36).slice(2, 6)}`,
          grenadeType: gType,
          throwerId: pid,
          throwerSide: side,
          throwTick: thrown?.throwTick ?? Math.max(r.startTick, currentTick - 64),
          detonateTick: currentTick,
          expireTick: currentTick + Math.round(dur * tickRate),
          from: thrown?.from ?? from,
          to,
        });
        activeGrenades.delete(key);
      });
    };

    recordDetonate('smokegrenade_detonate', 'smoke', 20);
    recordDetonate('flashbang_detonate', 'flash', 0.55);
    recordDetonate('hegrenade_detonate', 'he', 0.7);
    recordDetonate('inferno_startburn', 'molotov', 7);

    const expireGrenade = (evName: any, gType: GrenadeType) => {
      parser.gameEvents.on(evName, (e: Record<string, any>) => {
        if (!currentRound) return;
        const entityId = e.entityid;
        for (let i = currentRound.events.length - 1; i >= 0; i--) {
          const evItem = currentRound.events[i];
          if (
            evItem.type === 'grenade' &&
            evItem.grenadeType === gType &&
            entityId &&
            evItem.id.includes(`_${entityId}`)
          ) {
            evItem.expireTick = Math.min(evItem.expireTick, currentTick);
            break;
          }
        }
      });
    };
    expireGrenade('smokegrenade_expired', 'smoke');
    expireGrenade('inferno_expire', 'molotov');

    parser.on('tickend', (tick: number) => {
      currentTick = tick;
      if (tick % stepTicks !== 0) return;
      const r = ensureRound(tick);
      if (r.isWarmup) return;
      if (r.ended && tick > r.endTick + tickRate * 3) return;

      const compactPlayers: CompactPlayerFrame[] = [];
      for (const ctrl of parser.playerControllers) {
        if (!ctrl || ctrl.isHLTV || !ctrl.name) continue;
        if (ctrl.teamNumber !== 2 && ctrl.teamNumber !== 3) continue;
        const pos = ctrl.position;
        if (!pos) continue;

        const pid = getOrCreatePlayerId(ctrl.steamId, ctrl.name, ctrl.teamNumber);
        const activeWep = normalizeWeapon(ctrl.inventory?.activeItem?.name);
        const { utilMask, hasC4 } = encodeInventoryUtilMask(ctrl.inventory?.items);
        const primaryWep = resolvePrimaryWeaponFromItems(ctrl.inventory?.items, activeWep);
        let flags = 256; // explicit per-frame team bit present
        if (ctrl.teamNumber === 3) flags |= 128;
        if (ctrl.isAlive) flags |= 1;
        if (ctrl.isScoped) flags |= 2;
        if ((ctrl as any).isDucking || (ctrl as any).ducking) flags |= 4;
        if (hasC4 || activeWep === 'c4') flags |= 8;
        if (ctrl.isDefusing) flags |= 32;
        if ((ctrl as any).isWalking) flags |= 512;

        compactPlayers.push([
          pid,
          roundNum(pos.x),
          roundNum(pos.y),
          roundNum(pos.z),
          roundNum(ctrl.eyeAngles?.yaw || 0),
          Math.max(0, Math.round(ctrl.health || 0)),
          Math.max(0, Math.round(ctrl.armor || 0)),
          ctrl.hasHelmet ? 1 : 0,
          ctrl.hasDefuser ? 1 : 0,
          activeWep,
          0,
          flags,
          Math.round(ctrl.money || 0),
          utilMask,
          primaryWep || '',
          Math.round((ctrl as any).round_equipmentValue || 0),
        ]);
      }

      if (compactPlayers.length > 0) {
        r.frames.push([tick, compactPlayers]);
      }
    });

    await parser.parseDemo(file instanceof File ? file : new Uint8Array(file));
    const tailRound = currentRound as RoundBuild | null;
    if (tailRound && !tailRound.isWarmup && tailRound.frames.length > 2) {
      if (tailRound.endTick <= tailRound.startTick) {
        tailRound.endTick = tailRound.frames[tailRound.frames.length - 1][0];
      }
      rounds.push(tailRound);
    }

    const chosenRounds = rounds.filter((r) => !r.isWarmup && r.frames.length >= 4 && r.ended);
    const sourceRounds = chosenRounds.length ? chosenRounds : rounds.filter((r) => !r.isWarmup && r.frames.length >= 4);
    if (!sourceRounds.length && !matchStarted) {
      throw new Error('未在该录像中找到有效的竞技回合数据');
    }

    const plantDurTicks = Math.round(3.15 * tickRate);
    for (const r of sourceRounds) {
      for (const ps of r.events) {
        if (ps.type !== 'bomb_plant_start') continue;
        const hasExplicitPlant = r.events.some(
          (ev) => ev.type === 'bomb_planted' && ev.tick >= ps.tick && ev.tick <= ps.tick + Math.round(4.5 * tickRate)
        );
        if (hasExplicitPlant) continue;
        const aborted = r.events.some(
          (ev) => ev.type === 'bomb_plant_abort' && ev.tick >= ps.tick && ev.tick <= ps.tick + plantDurTicks
        );
        if (aborted) continue;
        const planterDied = r.events.some(
          (ev) =>
            ev.type === 'kill' &&
            ps.playerId !== undefined &&
            ev.victimId === ps.playerId &&
            ev.tick >= ps.tick &&
            ev.tick <= ps.tick + plantDurTicks
        );
        if (planterDied) continue;
        const hasSubsequentOutcome = r.events.some(
          (ev) =>
            (ev.type === 'bomb_defuse_start' || ev.type === 'bomb_defused' || ev.type === 'bomb_exploded') &&
            ev.tick >= ps.tick
        );
        const hasLaterPlantStart = r.events.some(
          (ev) => ev.type === 'bomb_plant_start' && ev.tick > ps.tick && ev.tick <= ps.tick + plantDurTicks
        );
        if (
          ps.tick + plantDurTicks <= r.endTick &&
          (hasSubsequentOutcome || r.reason === 'bomb_exploded' || r.reason === 'bomb_defused' || !hasLaterPlantStart)
        ) {
          r.events.push({
            type: 'bomb_planted',
            tick: Math.min(r.endTick - 1, ps.tick + plantDurTicks),
            playerId: ps.playerId,
            site: ps.site,
            x: ps.x,
            y: ps.y,
            z: ps.z,
          });
        }
      }
      r.events.sort((a, b) => {
        const ta = a.type === 'grenade' ? a.throwTick : a.tick;
        const tb = b.type === 'grenade' ? b.throwTick : b.tick;
        return ta - tb;
      });
    }

    const finalRounds: ReplayRound[] = sourceRounds.map((r, idx) => ({
      number: idx + 1,
      score: r.score,
      winner: r.winner,
      reason: r.reason,
      startTick: r.startTick,
      freezeEndTick: r.freezeEndTick,
      endTick: r.endTick,
      economy: { ctEquip: r.ctEquip, tEquip: r.tEquip },
      frames: r.frames,
      events: r.events,
    }));

    const mapId = normalizeMapId(parser.header?.map_name || resolvedMapId);

    const demo: ReplayDemo = {
      version: 1,
      id: `dem-${Date.now()}`,
      title: `${fileName.replace(/\.dem$/i, '')} (${mapId})`,
      source: parser.header?.server_name || 'Local .dem (Browser WASM)',
      meta: {
        map: mapId,
        tickRate,
        sampleRate,
        teams: { ct: 'CT', t: 'T' },
        players: [...playerMap.values()],
      },
      rounds: finalRounds,
    };

    self.postMessage({ type: 'progress', percent: 100, stage: '解析完成' });
    self.postMessage({ type: 'done', demo });
  } catch (err) {
    self.postMessage({
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
