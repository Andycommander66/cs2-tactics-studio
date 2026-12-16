import { describe, expect, it } from 'vitest';
import { computeMatchAnalytics } from '../engine/matchAnalytics';
import type { ReplayDemo } from '../types/replay';

describe('matchAnalytics aggregation', () => {
  it('computes K/D/A, HS%, opening kills, flash assists, utility usage, ADR, and round summaries', () => {
    const demo: ReplayDemo = {
      version: 1,
      id: 'test-analytics',
      title: 'Test Match',
      source: 'unit-test',
      meta: {
        map: 'de_mirage',
        tickRate: 64,
        sampleRate: 12,
        teams: { ct: 'CT Team', t: 'T Team' },
        players: [
          { id: 1, name: 'StarCT', steamId: '1', slot: 1, initialSide: 'CT' },
          { id: 2, name: 'SupportCT', steamId: '2', slot: 2, initialSide: 'CT' },
          { id: 6, name: 'EntryT', steamId: '6', slot: 1, initialSide: 'T' },
        ],
      },
      rounds: [
        {
          number: 1,
          score: [1, 0],
          winner: 'CT',
          reason: 'elimination',
          startTick: 0,
          freezeEndTick: 64,
          endTick: 1000,
          economy: { ctEquip: 4200, tEquip: 3900 },
          frames: [],
          events: [
            {
              type: 'hurt',
              tick: 200,
              attackerId: 1,
              victimId: 6,
              damage: 100,
              vx: 0,
              vy: 0,
              vz: 0,
            },
            {
              type: 'kill',
              tick: 200,
              attackerId: 1,
              victimId: 6,
              assisterId: 2,
              attackerSide: 'CT',
              victimSide: 'T',
              weapon: 'usp_silencer',
              headshot: true,
              flashAssist: true,
              vx: 0,
              vy: 0,
              vz: 0,
            },
            {
              type: 'grenade',
              id: 'fl_1',
              grenadeType: 'flash',
              throwerId: 2,
              throwerSide: 'CT',
              throwTick: 120,
              detonateTick: 180,
              expireTick: 220,
              from: [0, 0, 0],
              to: [50, 50, 0],
            },
          ],
        },
        {
          number: 2,
          score: [1, 1],
          winner: 'T',
          reason: 'bomb_exploded',
          startTick: 1100,
          freezeEndTick: 1200,
          endTick: 3000,
          economy: { ctEquip: 15000, tEquip: 22000 },
          frames: [],
          events: [
            {
              type: 'bomb_planted',
              tick: 2000,
              playerId: 6,
              site: 'A',
              x: 0,
              y: 0,
              z: 0,
            },
            {
              type: 'kill',
              tick: 2100,
              attackerId: 6,
              victimId: 1,
              attackerSide: 'T',
              victimSide: 'CT',
              weapon: 'ak47',
              headshot: false,
              vx: 0,
              vy: 0,
              vz: 0,
            },
          ],
        },
      ],
    };

    const res = computeMatchAnalytics(demo);
    expect(res.totalRounds).toBe(2);

    const star = res.players.find((p) => p.id === 1)!;
    expect(star.kills).toBe(1);
    expect(star.deaths).toBe(1);
    expect(star.hsPct).toBe(100);
    expect(star.openingKills).toBe(1);
    expect(star.adr).toBe(50);

    const sup = res.players.find((p) => p.id === 2)!;
    expect(sup.assists).toBe(1);
    expect(sup.flashAssists).toBe(1);
    expect(sup.utilityThrown).toBe(1);

    expect(res.rounds[0].ctBuy).toBe('手枪局');
    expect(res.rounds[1].tBuy).toBe('全买');
    expect(res.rounds[1].plantSite).toBe('A');
  });
});
