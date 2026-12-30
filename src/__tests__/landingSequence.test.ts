import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { LOOP_DURATION, REDUCED_MOTION_TIME, sequence } from '../landing/sequence';

function isEffectivelyVisible(node: { visible: boolean; parent: { visible: boolean; parent: unknown } | null }) {
  let cur: { visible: boolean; parent: unknown } | null = node;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent as { visible: boolean; parent: unknown } | null;
  }
  return true;
}

function maxOpacityIn(group: ReturnType<typeof sequence>['group']) {
  let max = 0;
  group.traverse((node) => {
    if (node instanceof Mesh && isEffectivelyVisible(node)) {
      const mat = node.material as MeshBasicMaterial | MeshLambertMaterial;
      if (typeof mat.opacity === 'number') {
        max = Math.max(max, mat.opacity);
      }
    }
  });
  return max;
}

describe('landing 3D tactical loop sequence', () => {
  it('produces finite transforms across the entire cycle and dissolves cleanly at wrap', () => {
    const seq = sequence();

    for (const t of [0, 0.01, 0.55, 2.8, 4.8, 6.9, REDUCED_MOTION_TIME, 12.2, LOOP_DURATION - 0.01, LOOP_DURATION]) {
      seq.seek(t);
      seq.group.traverse((node) => {
        expect(Number.isFinite(node.position.x)).toBe(true);
        expect(Number.isFinite(node.position.y)).toBe(true);
        expect(Number.isFinite(node.position.z)).toBe(true);
        expect(Number.isFinite(node.scale.x)).toBe(true);
        expect(Number.isFinite(node.scale.y)).toBe(true);
        expect(Number.isFinite(node.scale.z)).toBe(true);
      });
    }

    // Wrap seam: both end-of-cycle and start-of-cycle should be fully faded out (zero teleport jump).
    seq.seek(0);
    expect(maxOpacityIn(seq.group)).toBeLessThan(0.01);
    seq.seek(LOOP_DURATION - 0.02);
    expect(maxOpacityIn(seq.group)).toBeLessThan(0.01);

    // Mid-execute and post-plant showcase frames should have clearly visible actors & effects.
    seq.seek(REDUCED_MOTION_TIME);
    expect(maxOpacityIn(seq.group)).toBeGreaterThan(0.8);

    // Negative / overflow timestamps wrap smoothly modulo LOOP_DURATION.
    seq.seek(-LOOP_DURATION + REDUCED_MOTION_TIME);
    expect(maxOpacityIn(seq.group)).toBeGreaterThan(0.8);

    // Night mode switches material tint cleanly without throwing.
    expect(() => seq.setNight(true)).not.toThrow();
    expect(() => seq.setNight(false)).not.toThrow();
  });
});
