import { describe, expect, it } from 'vitest';
import { CS_MAPS } from '../data/maps';
import { resolveCs2WeaponIconKey, resolveGrenadeIconKey } from '../components/icons/CsIcons';
import {
  computeFireExtinguishBySmoke,
  computePlayerEnvStates,
  computeSmokeBreakState,
  getFireSpreadLobes,
  getVolumetricSmokeLobes,
  type ActiveUtilityLike,
  type GrenadeEventLike,
} from '../engine/utilityPhysics';
import { computeActiveUtilitiesAtTick } from '../engine/replayState';
import { MIRAGE_SHOWCASE_DEMO } from '../data/demos/mirageShowcase';
import { rxToWorld } from '../data/demos/simBuilder';

describe('CS2 Utility Physics & Environment States', () => {
  const mirage = CS_MAPS.de_mirage;
  const tickRate = 64;

  it('models deterministic HE smoke-break ("炸烟") open, hold, refill and scrub rollback', () => {
    const smokePos = rxToWorld(mirage, 522, 594, 0);
    const hePos = rxToWorld(mirage, 524, 602, 0);
    const heEvents: GrenadeEventLike[] = [
      {
        id: 'he1',
        grenadeType: 'he',
        throwTick: 880,
        detonateTick: 1000,
        expireTick: 1045,
        from: rxToWorld(mirage, 462, 604, 0),
        to: hePos,
      },
    ];

    // Before HE detonates -> zero holes (rewind-safe)
    expect(computeSmokeBreakState(smokePos, 600, 1880, heEvents, 990, tickRate, mirage)).toHaveLength(0);

    // At +0.35s after detonation -> full dispersed hole
    const atOpen = computeSmokeBreakState(
      smokePos,
      600,
      1880,
      heEvents,
      1000 + Math.round(0.35 * tickRate),
      tickRate,
      mirage
    );
    expect(atOpen).toHaveLength(1);
    expect(atOpen[0].strength).toBeCloseTo(1, 2);

    // At +1.4s -> refilling back toward zero
    const atRefill = computeSmokeBreakState(
      smokePos,
      600,
      1880,
      heEvents,
      1000 + Math.round(1.4 * tickRate),
      tickRate,
      mirage
    );
    expect(atRefill).toHaveLength(1);
    expect(atRefill[0].strength).toBeLessThan(0.6);

    // At +2.0s -> fully refilled
    expect(
      computeSmokeBreakState(smokePos, 600, 1880, heEvents, 1000 + 2 * tickRate, tickRate, mirage)
    ).toHaveLength(0);
  });

  it('models smoke-extinguishes-fire ("烟灭火") cleanly and deterministically', () => {
    const pos = rxToWorld(mirage, 625, 655, 0);
    const fireEv: GrenadeEventLike = {
      id: 'inc1',
      grenadeType: 'incendiary',
      throwTick: 300,
      detonateTick: 400,
      expireTick: 752,
      from: rxToWorld(mirage, 462, 604, 0),
      to: pos,
    };
    const smokeEvents: GrenadeEventLike[] = [
      {
        id: 'sm1',
        grenadeType: 'smoke',
        throwTick: 480,
        detonateTick: 580,
        expireTick: 1860,
        from: rxToWorld(mirage, 704, 664, 0),
        to: rxToWorld(mirage, 615, 655, 0),
      },
    ];

    // Before smoke hits -> fire burns normally
    const before = computeFireExtinguishBySmoke(fireEv, smokeEvents, 520, tickRate, mirage);
    expect(before.extinguished).toBe(false);

    // Right after smoke blooms -> fire enters steam dissipation
    const after = computeFireExtinguishBySmoke(fireEv, smokeEvents, 610, tickRate, mirage);
    expect(after.extinguished).toBe(true);
    expect(after.steamProgress).toBeGreaterThan(0);
    expect(after.steamProgress).toBeLessThan(1);
  });

  it('generates NavGrid-constrained smoke billows and progressive outward fire spread', () => {
    const rampCenter = rxToWorld(mirage, 690, 662, 0);
    const smokeLobes = getVolumetricSmokeLobes(mirage, rampCenter, 0.42);
    expect(smokeLobes.length).toBeGreaterThanOrEqual(6);

    const fireLobes = getFireSpreadLobes(mirage, rampCenter, 'molotov', 0.42);
    expect(fireLobes.length).toBeGreaterThanOrEqual(6);
    expect(fireLobes[0].ignitionDelaySec).toBe(0);
    expect(fireLobes.some((l) => l.ignitionDelaySec > 0.3)).toBe(true);
  });

  it('detects player inSmoke ("混烟") and clears inSmoke when HE breaks the smoke around player', () => {
    const smokePos = rxToWorld(mirage, 522, 594, 0);
    const player = { id: 6, x: smokePos[0] + 15, y: smokePos[1], z: 0, alive: true };

    const activeIntactSmoke: ActiveUtilityLike[] = [
      {
        id: 's1',
        type: 'smoke',
        phase: 'active',
        to: smokePos,
        ageSec: 3.0,
        totalSec: 18.0,
      },
    ];
    const envInside = computePlayerEnvStates([player], activeIntactSmoke, [], 1000, tickRate, mirage);
    expect(envInside.get(6)?.inSmoke).toBe(true);

    const activeBrokenSmoke: ActiveUtilityLike[] = [
      {
        ...activeIntactSmoke[0],
        smokeBreaks: [
          { x: smokePos[0], y: smokePos[1], z: 0, radiusWorld: 118, strength: 1.0, ageSec: 0.35, shockProgress: 0.7 },
        ],
      },
    ];
    const envCleared = computePlayerEnvStates([player], activeBrokenSmoke, [], 1022, tickRate, mirage);
    expect(envCleared.get(6)?.inSmoke).toBe(false);
  });

  it('replays Mirage showcase HE smoke-break and Smoke-extinguish physics deterministically', () => {
    const r1 = MIRAGE_SHOWCASE_DEMO.rounds[0];
    // At sec=15.5 (right after HE breaks Stairs smoke at 15.2s)
    const tickHe = r1.freezeEndTick + Math.round(15.5 * 64);
    const utils = computeActiveUtilitiesAtTick(r1, tickHe, 64, mirage);
    const stairsSmoke = utils.find((u) => u.id === 'm_r1_s1');
    expect(stairsSmoke?.smokeBreaks?.length).toBeGreaterThanOrEqual(1);
    expect(stairsSmoke?.path?.length).toBeGreaterThanOrEqual(3);
  });

  it('maps CS2 weapons and grenades accurately to official SVG keys', () => {
    expect(resolveCs2WeaponIconKey('AK-47')).toBe('ak47');
    expect(resolveCs2WeaponIconKey('weapon_m4a1_silencer')).toBe('m4a1_silencer');
    expect(resolveCs2WeaponIconKey('M4A4')).toBe('m4a1');
    expect(resolveCs2WeaponIconKey('Skeleton Knife')).toBe('knife');
    expect(resolveCs2WeaponIconKey('Desert Eagle')).toBe('deagle');
    expect(resolveGrenadeIconKey('incendiary')).toBe('incgrenade');
    expect(resolveGrenadeIconKey('molotov')).toBe('molotov');
    expect(resolveGrenadeIconKey('smoke')).toBe('smokegrenade');
  });
});
