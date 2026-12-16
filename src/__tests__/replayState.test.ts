import { describe, expect, it } from 'vitest';
import { CS_MAPS } from '../data/maps';
import { radarToWorld } from '../engine/CoordMapper';
import {
  computeActiveUtilitiesAtTick,
  computeC4StateAtTick,
  computePlayerFlashAlpha,
  resolveBombsite,
  resolvePlayerSide,
} from '../engine/replayState';
import type { CompactPlayerFrame, ReplayRound } from '../types/replay';

function makeDummyRound(overrides: Partial<ReplayRound> = {}): ReplayRound {
  return {
    number: 1,
    score: [0, 0],
    winner: 'CT',
    reason: 'bomb_defused',
    startTick: 0,
    freezeEndTick: 64,
    endTick: 4000,
    economy: { ctEquip: 4000, tEquip: 4000 },
    frames: [],
    events: [],
    ...overrides,
  };
}

describe('replayState deterministic engine', () => {
  it('resolves Bombsite A vs B accurately including multi-level Nuke Z split', () => {
    const d2 = CS_MAPS.de_dust2;
    const [ax, ay] = radarToWorld(816, 214, d2);
    const [bx, by] = radarToWorld(204, 216, d2);
    expect(resolveBombsite(ax, ay, 0, d2)).toBe('A');
    expect(resolveBombsite(bx, by, 0, d2)).toBe('B');

    // On Nuke, A and B overlap horizontally, only Z differs
    const nuke = CS_MAPS.de_nuke;
    const [nx, ny] = radarToWorld(590, 515, nuke);
    expect(resolveBombsite(nx, ny, -380, nuke)).toBe('A');
    expect(resolveBombsite(nx, ny, -760, nuke)).toBe('B');
  });

  it('resolves explicit team bits first, then falls back cleanly across MR12 halftime and OT swaps', () => {
    const baseFrame = (pid: number, flags: number): CompactPlayerFrame => [
      pid, 0, 0, 0, 0, 100, 100, 1, 0, 'ak47', 0, flags, 800, 0,
    ];
    const metaCT = { id: 1, name: 'P1', steamId: '1', slot: 1, initialSide: 'CT' as const };

    // Explicit team bits override round number (flag 256 | 0 => T)
    expect(resolvePlayerSide(baseFrame(1, 256 | 1), metaCT, makeDummyRound({ number: 1 }))).toBe('T');
    // Flag 256 | 128 => CT even in Round 15
    expect(resolvePlayerSide(baseFrame(1, 256 | 128 | 1), metaCT, makeDummyRound({ number: 15 }))).toBe('CT');

    // Legacy fallback without bit 256: R12 CT -> R13 T -> R25..R27 CT?
    // Legacy formula: R13..24 swapped; after R24, otIndex = floor((round-25)/3), odd otIndex swapped
    expect(resolvePlayerSide(baseFrame(1, 1), metaCT, makeDummyRound({ number: 12 }))).toBe('CT');
    expect(resolvePlayerSide(baseFrame(1, 1), metaCT, makeDummyRound({ number: 13 }))).toBe('T');
    expect(resolvePlayerSide(baseFrame(1, 1), metaCT, makeDummyRound({ number: 28 }))).toBe('T');
  });

  it('evaluates full C4 lifecycle including 5s vs 10s defuse and cleanly rolls back on rewind', () => {
    const mirage = CS_MAPS.de_mirage;
    const [ax, ay] = radarToWorld(528, 678, mirage);
    const players = [
      { id: 6, x: ax - 30, y: ay, z: 0, alive: true, hasC4: true, hasKit: false, planting: false, defusing: false },
      { id: 1, x: ax + 40, y: ay, z: 0, alive: true, hasC4: false, hasKit: true, planting: false, defusing: false },
    ];
    const playersNoC4 = players.map((p) => ({ ...p, hasC4: false }));

    const round = makeDummyRound({
      events: [
        { type: 'bomb_dropped', tick: 200, x: ax - 20, y: ay, z: 0 },
        { type: 'bomb_pickup', tick: 260, playerId: 6, x: ax - 10, y: ay, z: 0 },
        { type: 'bomb_plant_start', tick: 500, playerId: 6, site: 'A', x: ax, y: ay, z: 0 },
        { type: 'bomb_planted', tick: 702, playerId: 6, site: 'A', x: ax, y: ay, z: 0 },
        { type: 'bomb_defuse_start', tick: 1200, playerId: 1, hasKit: true, x: ax, y: ay, z: 0 },
        { type: 'bomb_defused', tick: 1520, playerId: 1, site: 'A', x: ax, y: ay, z: 0 },
      ],
    });

    expect(computeC4StateAtTick(round, players, 100, mirage, 64).status).toBe('carried');
    expect(computeC4StateAtTick(round, playersNoC4, 220, mirage, 64).status).toBe('dropped');
    expect(computeC4StateAtTick(round, playersNoC4, 600, mirage, 64).status).toBe('planting');

    const planted = computeC4StateAtTick(round, playersNoC4, 1022, mirage, 64); // +5.0s after 702
    expect(planted.status).toBe('planted');
    expect(planted.site).toBe('A');
    expect(planted.bombTimeRemaining).toBeCloseTo(35, 1);

    const defusing = computeC4StateAtTick(round, playersNoC4, 1360, mirage, 64); // +2.5s defuse on 5s kit
    expect(defusing.status).toBe('defusing');
    expect(defusing.defuseDuration).toBe(5);
    expect(defusing.defuseProgress).toBeCloseTo(0.5, 2);

    expect(computeC4StateAtTick(round, playersNoC4, 1600, mirage, 64).status).toBe('defused');

    // Scrubbing backward after defused must rewind completely with zero stale defuse/planted state
    expect(computeC4StateAtTick(round, players, 150, mirage, 64).status).toBe('carried');
  });

  it('promotes missing bomb_planted events automatically for MatchZy demos without bomb_planted', () => {
    const nuke = CS_MAPS.de_nuke;
    const [bx, by] = radarToWorld(590, 528, nuke);
    const round = makeDummyRound({
      reason: 'bomb_exploded',
      events: [
        { type: 'bomb_plant_start', tick: 400, playerId: 6, site: 'B', x: bx, y: by, z: -765 },
        { type: 'bomb_exploded', tick: 3162, site: 'B', x: bx, y: by, z: -765 },
      ],
    });

    const atPlanted = computeC4StateAtTick(round, [], 900, nuke, 64);
    expect(atPlanted.status).toBe('planted');
    expect(atPlanted.site).toBe('B');
    expect(computeC4StateAtTick(round, [], 3200, nuke, 64).status).toBe('exploded');
  });

  it('eliminates ghost utilities cleanly outside [throwTick, expireTick] and computes flash decay', () => {
    const round = makeDummyRound({
      events: [
        {
          type: 'grenade',
          id: 'smk_1',
          grenadeType: 'smoke',
          throwerId: 6,
          throwerSide: 'T',
          throwTick: 200,
          detonateTick: 300,
          expireTick: 1580,
          from: [0, 0, 0],
          to: [300, 300, 0],
        },
        {
          type: 'blind',
          tick: 500,
          attackerId: 6,
          victimId: 1,
          duration: 2.0,
        },
      ],
    });

    expect(computeActiveUtilitiesAtTick(round, 150, 64)).toHaveLength(0);
    expect(computeActiveUtilitiesAtTick(round, 250, 64)[0].phase).toBe('flight');
    expect(computeActiveUtilitiesAtTick(round, 500, 64)[0].phase).toBe('active');
    expect(computeActiveUtilitiesAtTick(round, 1600, 64)).toHaveLength(0);

    expect(computePlayerFlashAlpha(1, 0, round.events, 564, 64)).toBeCloseTo(0.5, 2);
    expect(computePlayerFlashAlpha(1, 0, round.events, 700, 64)).toBe(0);
  });
});
