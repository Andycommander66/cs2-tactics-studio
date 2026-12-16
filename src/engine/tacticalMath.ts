export interface TacticalMeasurement {
  units: number;
  meters: number;
  knifeSec: number;
  rifleSec: number;
  awpSec: number;
}

export type RoundBuyCategory = '手枪局' | 'ECO' | '强起' | '半起' | '全买';

/**
 * Converts Source 2 world delta into game units, real meters (~0.0254 m/unit),
 * and CS2 movement rotation times (Knife 250 u/s, Rifle 215 u/s, AWP 200 u/s).
 */
export function computeTacticalMeasurement(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): TacticalMeasurement {
  const units = Math.hypot(x2 - x1, y2 - y1);
  const meters = units * 0.0254;
  return {
    units: Math.round(units),
    meters: Math.round(meters * 10) / 10,
    knifeSec: Math.round((units / 250) * 10) / 10,
    rifleSec: Math.round((units / 215) * 10) / 10,
    awpSec: Math.round((units / 200) * 10) / 10,
  };
}

/**
 * Classifies a team's total equipment value for a 5-player CS2 round.
 */
export function classifyRoundBuy(equipValue: number, roundNumber: number): RoundBuyCategory {
  if (roundNumber === 1 || roundNumber === 13 || (roundNumber > 24 && (roundNumber - 25) % 3 === 0)) {
    if (equipValue <= 6000) return '手枪局';
  }
  if (equipValue < 5500) return 'ECO';
  if (equipValue < 12500) return '强起';
  if (equipValue < 19500) return '半起';
  return '全买';
}

/**
 * Evaluates a smooth cubic Catmull-Rom 2D spline point between p1 and p2
 * given neighbor control points p0 and p3, clamped gently to avoid overshoot spikes.
 */
export function evaluateCatmullRom2D(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number,
  tension = 0.42
): [number, number] {
  const s = Math.min(1, Math.max(0, t));
  const s2 = s * s;
  const s3 = s2 * s;

  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;

  const m1x = tension * (p2[0] - p0[0]);
  const m1y = tension * (p2[1] - p0[1]);
  const m2x = tension * (p3[0] - p1[0]);
  const m2y = tension * (p3[1] - p1[1]);

  return [
    h00 * p1[0] + h10 * m1x + h01 * p2[0] + h11 * m2x,
    h00 * p1[1] + h10 * m1y + h01 * p2[1] + h11 * m2y,
  ];
}
