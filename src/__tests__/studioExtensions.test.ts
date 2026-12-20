import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MIRAGE_SHOWCASE_DEMO as demo } from '../data/demos/mirageShowcase';
import { scoutRounds } from '../engine/scoutRounds';
import { evaluateActorAtTime } from '../engine/StratAnimator';
import { BUILTIN_STRATS } from '../store/useStudioStore';

describe('Multi-round replay', () => {
  const tracks = scoutRounds(demo);
  it('aligns tracks to freeze end and keeps samples ordered', () => {
    expect(tracks.length).toBeGreaterThanOrEqual(10);
    for (const track of tracks) {
      expect(track.path.every((s, i, a) => !i || a[i-1][0] < s[0])).toBe(true);
      expect(track.path.filter(s => s[0] < 0).length).toBeLessThanOrEqual(1);
      expect(track.path.flat().every(Number.isFinite)).toBe(true);
    }
  });

  it('attributes grenades and deaths to the correct player in each round', () => {
    for (const round of demo.rounds) {
      const active = tracks.filter(t => t.round_id === round.number);
      for (const e of round.events) {
        if (e.type === 'grenade') {
          const owner = active.find(t => t.playerKey === String(e.throwerId));
          expect(owner?.grenades.some(g => g.throw_t === (e.throwTick - round.freezeEndTick) / demo.meta.tickRate)).toBe(true);
        }
        if (e.type === 'kill') {
          expect(active.find(t => t.playerKey === String(e.victimId))?.death_t)
            .toBe((e.tick - round.freezeEndTick) / demo.meta.tickRate);
        }
      }
    }
  });

  it('preserves dense track boundaries and interpolation when seeking backwards', () => {
    const actor = { ...BUILTIN_STRATS[0].actors[0],
      keyframes: Array.from({ length: 1400 }, (_, i) => ({ t: i/10, x: i * 20, y: 0, z: 0 })),
    };
    for (const t of [139.9, 75.55, 90, 0, 1.1]) {
      expect(evaluateActorAtTime(actor, t, false)?.x).toBeCloseTo(t * 200);
    }
  });
});

describe('CS2Tricks snapshot', () => {
  const entries: {id: string; pos?: string; xy?: number[]}[] =
    JSON.parse(fs.readFileSync('public/lineups.json', 'utf8'));
  it('has unique map / type / slug paths and no mirrored media', () => {
    expect(entries.length).toBeGreaterThanOrEqual(1555);
    expect(new Set(entries.map(r => r.id)).size).toBe(entries.length);
    expect(new Set(entries.map(r => r.id.split('/')[0])).size).toBe(11);
    expect(entries.every(r => /^[a-z0-9]+\/(smokes|grenades|flashbangs|molotovs)\/[^/?#]+$/.test(r.id))).toBe(true);
    expect(JSON.stringify(entries)).not.toMatch(/https?:|7656119\d{10}/);
  });

  it('contains finite routes and only numeric position / angle commands', () => {
    expect(entries.filter(r => r.xy).length).toBeGreaterThanOrEqual(1402);
    for (const {pos, xy} of entries) {
      if (xy) expect(xy.length === 4 && xy.every(Number.isFinite)).toBe(true);
      if (pos) expect(pos).toMatch(/^setpos(?:_exact)?(?: -?\d+(?:\.\d+)?){3}; *setang(?:_exact)?(?: -?\d+(?:\.\d+)?){2,3}$/i);
    }
  });
});
