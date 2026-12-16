import { describe, expect, it } from 'vitest';
import {
  classifyRoundBuy,
  computeTacticalMeasurement,
  evaluateCatmullRom2D,
} from '../engine/tacticalMath';

describe('tacticalMath engine', () => {
  it('computes accurate CS2 distance, meters, and Knife/Rifle/AWP rotation timings', () => {
    const m = computeTacticalMeasurement(0, 0, 2500, 0);
    expect(m.units).toBe(2500);
    expect(m.meters).toBeCloseTo(63.5, 1);
    expect(m.knifeSec).toBeCloseTo(10.0, 1);
    expect(m.rifleSec).toBeCloseTo(11.6, 1);
    expect(m.awpSec).toBeCloseTo(12.5, 1);
  });

  it('classifies CS2 round buys across pistol, ECO, force, half-buy, and full-buy', () => {
    expect(classifyRoundBuy(4000, 1)).toBe('手枪局');
    expect(classifyRoundBuy(4200, 13)).toBe('手枪局');
    expect(classifyRoundBuy(2800, 2)).toBe('ECO');
    expect(classifyRoundBuy(10500, 4)).toBe('强起');
    expect(classifyRoundBuy(16500, 5)).toBe('半起');
    expect(classifyRoundBuy(24500, 7)).toBe('全买');
  });

  it('interpolates smooth Catmull-Rom 2D splines hitting exact segment endpoints', () => {
    const p0: [number, number] = [0, 0];
    const p1: [number, number] = [100, 100];
    const p2: [number, number] = [200, 50];
    const p3: [number, number] = [300, 150];

    const start = evaluateCatmullRom2D(p0, p1, p2, p3, 0);
    const mid = evaluateCatmullRom2D(p0, p1, p2, p3, 0.5);
    const end = evaluateCatmullRom2D(p0, p1, p2, p3, 1);

    expect(start[0]).toBeCloseTo(p1[0], 4);
    expect(start[1]).toBeCloseTo(p1[1], 4);
    expect(end[0]).toBeCloseTo(p2[0], 4);
    expect(end[1]).toBeCloseTo(p2[1], 4);
    expect(mid[0]).toBeGreaterThan(100);
    expect(mid[0]).toBeLessThan(200);
  });
});
