import type { ReplayDemo, TeamSide } from '../types/replay';
import { classifyRoundBuy, type RoundBuyCategory } from './tacticalMath';

export interface PlayerMatchStats {
  id: number;
  name: string;
  initialSide: TeamSide;
  kills: number;
  deaths: number;
  assists: number;
  kdDiff: number;
  headshots: number;
  hsPct: number;
  damage: number;
  adr: number;
  openingKills: number;
  flashAssists: number;
  utilityThrown: number;
  roundsPlayed: number;
}

export interface RoundSummaryRow {
  roundIdx: number;
  number: number;
  score: [number, number];
  winner: TeamSide;
  reason: string;
  ctEquip: number;
  tEquip: number;
  ctBuy: RoundBuyCategory;
  tBuy: RoundBuyCategory;
  plantSite?: 'A' | 'B';
  killCount: number;
}

export interface MatchAnalyticsResult {
  players: PlayerMatchStats[];
  rounds: RoundSummaryRow[];
  totalRounds: number;
}

export function computeMatchAnalytics(demo: ReplayDemo): MatchAnalyticsResult {
  const roundsCount = Math.max(1, demo.rounds.length);
  const statsMap = new Map<number, PlayerMatchStats>();

  for (const pm of demo.meta.players) {
    statsMap.set(pm.id, {
      id: pm.id,
      name: pm.name,
      initialSide: pm.initialSide,
      kills: 0,
      deaths: 0,
      assists: 0,
      kdDiff: 0,
      headshots: 0,
      hsPct: 0,
      damage: 0,
      adr: 0,
      openingKills: 0,
      flashAssists: 0,
      utilityThrown: 0,
      roundsPlayed: demo.rounds.length,
    });
  }

  const rounds: RoundSummaryRow[] = [];

  demo.rounds.forEach((r, roundIdx) => {
    let firstKillSeen = false;
    let plantSite: 'A' | 'B' | undefined;
    let killCount = 0;

    for (const ev of r.events) {
      if (ev.type === 'kill') {
        killCount++;
        const att = statsMap.get(ev.attackerId);
        const vic = statsMap.get(ev.victimId);
        const ast = ev.assisterId ? statsMap.get(ev.assisterId) : undefined;

        if (att && ev.attackerId !== ev.victimId) {
          att.kills++;
          if (ev.headshot) att.headshots++;
          if (!firstKillSeen) {
            att.openingKills++;
            firstKillSeen = true;
          }
        }
        if (vic) vic.deaths++;
        if (ast) {
          ast.assists++;
          if (ev.flashAssist) ast.flashAssists++;
        }
      } else if (ev.type === 'hurt') {
        if (ev.attackerId && ev.attackerId !== ev.victimId) {
          const att = statsMap.get(ev.attackerId);
          if (att) att.damage += Math.min(100, Math.max(0, ev.damage));
        }
      } else if (ev.type === 'grenade') {
        const th = statsMap.get(ev.throwerId);
        if (th) th.utilityThrown++;
      } else if (ev.type === 'bomb_planted' || ev.type === 'bomb_plant_start') {
        if (ev.site && (!plantSite || ev.type === 'bomb_planted')) {
          plantSite = ev.site;
        }
      }
    }

    rounds.push({
      roundIdx,
      number: r.number,
      score: r.score,
      winner: r.winner,
      reason: r.reason,
      ctEquip: r.economy.ctEquip,
      tEquip: r.economy.tEquip,
      ctBuy: classifyRoundBuy(r.economy.ctEquip, r.number),
      tBuy: classifyRoundBuy(r.economy.tEquip, r.number),
      plantSite,
      killCount,
    });
  });

  const players = [...statsMap.values()].map((p) => {
    const kdDiff = p.kills - p.deaths;
    const hsPct = p.kills > 0 ? Math.round((p.headshots / p.kills) * 100) : 0;
    // If real demo did not extract hurt events, estimate clean ADR from kills * 92 fallback
    const effectiveDmg = p.damage > 0 ? p.damage : p.kills * 92 + p.assists * 28;
    const adr = Math.round(effectiveDmg / roundsCount);
    return {
      ...p,
      kdDiff,
      hsPct,
      damage: effectiveDmg,
      adr,
    };
  });

  players.sort((a, b) => b.adr - a.adr || b.kills - a.kills);

  return {
    players,
    rounds,
    totalRounds: demo.rounds.length,
  };
}
