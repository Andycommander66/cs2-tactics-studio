import { describe, expect, it } from 'vitest';
import { CS_MAPS } from '../data/maps';
import { rxToWorld } from '../data/demos/simBuilder';
import { MIRAGE_A_EXEC_STRAT } from '../data/strats/mirageAExec';
import { evaluateActorAtTime } from '../engine/StratAnimator';
import {
  assignAndRouteThrower,
  calibrateStratRealisticTimings,
  computeSegmentSpeedUnitsPerSec,
  evaluateActorLoadoutAtTime,
  normalizeCarriedUtilities,
  retimeWaypoint,
  setActorLoadoutInStrat,
  setWaypointHold,
} from '../engine/stratChoreography';
import { newBoard } from '../engine/boardSetup';
import { decodeStratFromHash, encodeStratToHash } from '../utils/demoLoader';
// @ts-ignore - canonical skill validator script
import { validateStratDocument } from '../../.agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs';
import fs from 'node:fs';
import type { StratDocument } from '../types/strat';

const mapsMeta = JSON.parse(fs.readFileSync('public/maps/metadata.json', 'utf8'));
const mirage = CS_MAPS.de_mirage;
const W = (rx: number, ry: number): [number, number, number] => [
  rxToWorld(mirage, rx, ry, 0)[0],
  rxToWorld(mirage, rx, ry, 0)[1],
  0,
];

describe('Strat Choreography — Thrower Auto-Routing, Holds, Realistic Sync, Loadouts', () => {
  it('routes an assigned thrower to u.from via A*, aims at u.to, adds holdSec, and syncs tThrow', () => {
    const base: StratDocument = {
      ...newBoard('de_mirage', { side: 'T', deployment: 'spawn', title: 'Route Test' }),
      phases: [{ id: 'p1', title: 'Exec', start: 0, end: 18, note: '' }],
      utilities: [
        {
          id: 'u-stairs',
          type: 'smoke',
          actorId: '',
          tThrow: 4.0,
          flightSec: 1.8,
          durationSec: 18,
          from: W(682, 658),
          to: W(552, 636),
          label: 'Stairs Smoke @ 4.0s',
        },
      ],
    };

    const routed = assignAndRouteThrower(base, 'u-stairs', 't3', {
      map: mirage,
      autoNav: true,
      smoothPaths: true,
      autoRoute: true,
      holdSec: 1.4,
    });

    const u = routed.utilities[0];
    const t3 = routed.actors.find((a) => a.id === 't3')!;
    expect(u.actorId).toBe('t3');
    const wp = t3.keyframes.find((k) => k.linkedUtilityId === 'u-stairs');
    expect(wp).toBeDefined();
    expect(wp!.action).toBe('throw');
    expect(wp!.holdSec).toBe(1.4);
    expect(wp!.yaw).toBeDefined();
    expect(u.tThrow).toBeGreaterThanOrEqual(wp!.t);
    expect(u.tThrow).toBeLessThanOrEqual(wp!.t + wp!.holdSec!);
    // Thrower automatically received a smoke in their loadout
    expect(t3.loadout?.utilities).toContain('smoke');
    // Label timestamp updated
    expect(u.label).toContain(`@ ${u.tThrow.toFixed(1)}s`);
  });

  it('keeps an actor stationary with holding=true during middle-waypoint holdSec and ripples downstream', () => {
    const [x1, y1] = W(880, 400);
    const [x2, y2] = W(720, 410);
    const [x3, y3] = W(620, 470);
    const base: StratDocument = {
      ...newBoard('de_mirage', { side: 'T', deployment: 'empty', title: 'Hold Test' }),
      duration: 14,
      phases: [{ id: 'p1', title: 'Default', start: 0, end: 14, note: '' }],
      actors: [
        {
          id: 't1',
          side: 'T',
          slot: 1,
          label: 'Lurker',
          keyframes: [
            { t: 0, x: x1, y: y1, z: 0 },
            { t: 4, x: x2, y: y2, z: 0, yaw: 180 },
            { t: 8, x: x3, y: y3, z: 0 },
          ],
        },
      ],
      utilities: [
        {
          id: 'u1',
          type: 'flash',
          actorId: 't1',
          tThrow: 7.5,
          flightSec: 1.0,
          durationSec: 0.7,
          from: [x3, y3, 0],
          to: [x3 - 150, y3, 0],
          label: 'Pop Flash @ 7.5s',
        },
      ],
    };

    const held = setWaypointHold(base, 't1', 1, 3.0, { ripple: true, action: 'hold' });
    const t1 = held.actors[0];
    expect(t1.keyframes[1].holdSec).toBe(3.0);
    // Downstream keyframe and downstream bound utility rippled by +3.0s
    expect(t1.keyframes[2].t).toBe(11.0);
    expect(held.utilities[0].tThrow).toBe(10.5);

    // At t=4.5 and t=6.5 (inside [4, 7]), actor stays frozen at waypoint #2 looking 180°
    const midHold1 = evaluateActorAtTime(t1, 4.5, { map: mirage, autoNav: false, smoothPaths: false })!;
    const midHold2 = evaluateActorAtTime(t1, 6.5, { map: mirage, autoNav: false, smoothPaths: false })!;
    expect(midHold1.holding).toBe(true);
    expect(midHold2.holding).toBe(true);
    expect(midHold1.x).toBeCloseTo(x2, 1);
    expect(midHold1.y).toBeCloseTo(y2, 1);
    expect(midHold2.x).toBeCloseTo(x2, 1);
    expect(midHold2.y).toBeCloseTo(y2, 1);
    expect(midHold1.yaw).toBe(180);

    // After t=7.0, actor smoothly departs toward waypoint #3
    const moving = evaluateActorAtTime(t1, 9.0, { map: mirage, autoNav: false, smoothPaths: false })!;
    expect(moving.holding).toBeFalsy();
    expect(Math.hypot(moving.x - x2, moving.y - y2)).toBeGreaterThan(20);

    // Retiming waypoint #1 with ripple shifts downstream keyframe & bound utility
    const retimed = retimeWaypoint(held, 't1', 1, 5.5, { ripple: true });
    expect(retimed.actors[0].keyframes[1].t).toBe(5.5);
    expect(retimed.actors[0].keyframes[2].t).toBe(12.5);
    expect(retimed.utilities[0].tThrow).toBe(12.0);
  });

  it('calibrates realistic run/walk speeds while preserving holds and synchronizing bound salvo throws', () => {
    const [a0x, a0y] = W(880, 420);
    const [a1x, a1y] = W(740, 420);
    const [b0x, b0y] = W(890, 560);
    const [b1x, b1y] = W(640, 660);
    const base: StratDocument = {
      ...newBoard('de_mirage', { side: 'T', deployment: 'empty', title: 'Calibrate Sync' }),
      duration: 15,
      phases: [{ id: 'p1', title: 'Exec', start: 0, end: 15, note: '' }],
      actors: [
        {
          id: 't1',
          side: 'T',
          slot: 1,
          label: 'Early Thrower',
          keyframes: [
            { t: 0, x: a0x, y: a0y, z: 0 },
            { t: 1.0, x: a1x, y: a1y, z: 0, holdSec: 1.0, action: 'throw', linkedUtilityId: 'u-early' },
          ],
        },
        {
          id: 't2',
          side: 'T',
          slot: 2,
          label: 'Late Walk Thrower',
          keyframes: [
            { t: 0, x: b0x, y: b0y, z: 0 },
            { t: 1.0, x: b1x, y: b1y, z: 0, walk: true, holdSec: 1.0, action: 'throw', linkedUtilityId: 'u-late' },
          ],
        },
      ],
      utilities: [
        {
          id: 'u-early',
          type: 'smoke',
          actorId: 't1',
          tThrow: 1.5,
          flightSec: 1.8,
          durationSec: 18,
          from: [a1x, a1y, 0],
          to: W(550, 635),
          label: 'Smoke A @ 1.5s',
        },
        {
          id: 'u-late',
          type: 'smoke',
          actorId: 't2',
          tThrow: 1.5,
          flightSec: 1.8,
          durationSec: 18,
          from: [b1x, b1y, 0],
          to: W(460, 635),
          label: 'Smoke B @ 1.5s',
        },
      ],
    };

    // Original segment speeds should trigger overspeed warning
    expect(computeSegmentSpeedUnitsPerSec(base.actors[1].keyframes[0], base.actors[1].keyframes[1], { map: mirage, autoNav: true, smoothPaths: true }).overspeed).toBe(true);

    const cal = calibrateStratRealisticTimings(base, {
      map: mirage,
      autoNav: true,
      smoothPaths: true,
    });
    const t1 = cal.actors[0];
    const t2 = cal.actors[1];
    const uEarly = cal.utilities.find((u) => u.id === 'u-early')!;
    const uLate = cal.utilities.find((u) => u.id === 'u-late')!;

    // Walking actor arrives later than short-run actor
    expect(t2.keyframes[1].t).toBeGreaterThan(t1.keyframes[1].t);
    // Synchronized salvo stays aligned to the late thrower
    expect(uEarly.tThrow).toBeCloseTo(uLate.tThrow, 1);
    expect(uLate.tThrow).toBeGreaterThanOrEqual(t2.keyframes[1].t);
    // Early thrower's hold extended so they actually wait at their lineup until salvoT
    expect(t1.keyframes[1].t + (t1.keyframes[1].holdSec || 0)).toBeGreaterThanOrEqual(uEarly.tThrow);
    // No overspeed remains
    expect(computeSegmentSpeedUnitsPerSec(t1.keyframes[0], t1.keyframes[1], { map: mirage, autoNav: true, smoothPaths: true }).overspeed).toBe(false);
    expect(computeSegmentSpeedUnitsPerSec(t2.keyframes[0], t2.keyframes[1], { map: mirage, autoNav: true, smoothPaths: true }).overspeed).toBe(false);
  });

  it('enforces CS2 C4 exclusivity, 4-grenade cap, pre-throw weapon pullout, and dynamic consumption', () => {
    let doc = structuredClone(MIRAGE_A_EXEC_STRAT);
    expect(doc.actors[2].loadout?.hasC4).toBe(true);

    // Giving C4 to t1 clears C4 from t3
    doc = setActorLoadoutInStrat(doc, 't1', { hasC4: true });
    expect(doc.actors.find((a) => a.id === 't1')?.loadout?.hasC4).toBe(true);
    expect(doc.actors.find((a) => a.id === 't3')?.loadout?.hasC4).toBe(false);

    // CS2 grenade limit normalization (max 4, max 2 flash, max 1 smoke/fire/he/decoy)
    expect(
      normalizeCarriedUtilities(['smoke', 'smoke', 'flash', 'flash', 'flash', 'molotov', 'incendiary', 'he'])
    ).toEqual(['smoke', 'flash', 'flash', 'molotov']);

    // Pre-throw grenade equipped & consumed after tThrow
    const t3 = MIRAGE_A_EXEC_STRAT.actors.find((a) => a.id === 't3')!;
    const stairsSmoke = MIRAGE_A_EXEC_STRAT.utilities.find((u) => u.actorId === 't3')!;
    expect(stairsSmoke).toBeDefined();

    const before = evaluateActorLoadoutAtTime(t3, MIRAGE_A_EXEC_STRAT.utilities, 0);
    expect(before.activeWeapon).toBe('ak47');
    expect(before.remainingUtilities).toContain(stairsSmoke.type);

    const pulling = evaluateActorLoadoutAtTime(t3, MIRAGE_A_EXEC_STRAT.utilities, stairsSmoke.tThrow - 0.3);
    expect(pulling.activeWeapon).toBe(stairsSmoke.type);

    const after = evaluateActorLoadoutAtTime(t3, MIRAGE_A_EXEC_STRAT.utilities, stairsSmoke.tThrow + 1.0);
    expect(after.activeWeapon).toBe('ak47');
    expect(after.remainingUtilities.length).toBeLessThan(before.remainingUtilities.length);
  });

  it('round-trips new choreography & loadout fields losslessly and passes skill validator', async () => {
    const base = structuredClone(MIRAGE_A_EXEC_STRAT);
    const enriched = setWaypointHold(base, 't1', 1, 2.5, { ripple: true, action: 'hold' });
    const decoded = decodeStratFromHash(encodeStratToHash(enriched));
    expect(decoded).toEqual(enriched);

    const errs = await validateStratDocument(enriched, mapsMeta);
    expect(errs).toEqual([]);
  });
});
