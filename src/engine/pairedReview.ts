import type { ReviewMoment, StratActor, StratDocument } from '../types/strat';
import { describeRound, simplifyTrack } from './roundReview';
import type { ReplayEvent, TeamSide } from '../types/replay';
import { readGzipJson } from '../utils/demoLoader';
import { distribution, isLegacyRound, legacyActor } from './reviewTracks';

function sourceKey(doc: StratDocument) {
  return doc.description?.match(/^(.+? R(\d+)) · /);
}

export function pairBoards(ours: StratDocument, theirs: StratDocument, en = false): StratDocument {
  const source = sourceKey(ours);
  if (!source || !isLegacyRound(ours) || !isLegacyRound(theirs) || source[1] !== sourceKey(theirs)?.[1] ||
      ours.map !== theirs.map || ours.side === theirs.side || ours.duration !== theirs.duration ||
      ![ours, theirs].every(d => d.actors.every(a => a.side === d.side && a.keyframes.length))) {
    throw new Error(en ? 'Round identity mismatch' : '回合证据不一致，已保留原板');
  }
  const actors = ours.actors.map(a => legacyActor(a, ours.duration));
  const opponents = theirs.actors.map(a => ({ ...legacyActor(a, ours.duration), id: 'opp-' + a.id }));
  const opposingUtilities = theirs.utilities.map(u => ({ ...u, actorId: 'opp-' + u.actorId, id: 'opp-' + u.id, evidence: 'endpoints' as const }));
  const moments: ReviewMoment[] = [];
  const add = (at: number, title: string, fact: string, prompt: string) => {
    moments.push({ id: 'legacy-' + moments.length, at, kind: 'legacy', title, fact, prompt,
      opponent: distribution(ours.map, opponents, at, en) });
  };
  for (const phase of ours.phases) {
    add(phase.start, phase.title, phase.note, en ? 'Compare both teams at this stage. The heading marks the phase start.' : '对照双方站位与支援路线。时间标记是阶段起点，具体事件以原注释为准。');
  }
  for (const actor of [...actors, ...opponents] as StratActor[]) {
    const at = actor.recording?.until;
    if (at !== undefined) {
      add(at, actor.side + (en ? ' · Track end' : ' · 轨迹结束'), actor.label + (en ? ' · No further position samples' : ' · 后续无位置采样'),
        en ? 'Who could replace this player’s angle? Death time unverified.' : '这条枪线由谁接替？旧板缺少精确阵亡事件，不能确认死因。');
    }
  }
  moments.sort((a, b) => a.at - b.at);
  return {
    ...ours, drawings: [], lineups: [], id: 'paired-' + ours.id, actors,
    review: {
      version: 1, source: 'legacy-pair', pairIds: ours.side === 'CT' ? [ours.id, theirs.id] : [theirs.id, ours.id], sourceName: source[1], round: Number(source[2]),
      opponents, opposingUtilities, moments,
      caveats: [en ? 'Two matched legacy views. Tracks stop at their last sample. No verified death ticks or sampled utility paths.'
        : '已配对同局两侧旧板。无精确阵亡 tick，以最后采样标记离场，道具飞行为示意。'],
    },
  };
}

interface Evidence {
  ids: [string, string];
  map: string;
  duration: number;
  title: string;
  labels: string[];
  start: number[][];
  source: string;
  digest?: string;
  zero: number;
  winner: TeamSide;
  events: ReplayEvent[];
}

// Never attach events by a round number or board suffix alone. Check both
// rosters, positions, phase clock and each terminal sample against the archive.
export function attachEvidence(pair: StratDocument, record: Evidence, en = false): StratDocument {
  const guide = pair.review!;
  if (!record || record.title !== guide.sourceName || record.duration !== pair.duration ||
      record.map !== pair.map || record.labels.length !== 10 || record.ids[0] !== guide.pairIds?.[0] ||
      record.ids[1] !== guide.pairIds?.[1] || !Number.isInteger(record.zero)) throw Error('Unmatched source');
  const actors = new Map<number, StratActor>();
  for (const actor of [...pair.actors, ...guide.opponents]) {
    const i = record.labels.indexOf(actor.label);
    const first = actor.keyframes[0];
    const last = actor.keyframes.at(-1)!;
    const pos = record.start[i];
    if (!pos || actor.side !== (i < 5 ? 'CT' : 'T') || actors.has(i + 1) ||
      Math.hypot(first.x-pos[0],first.y-pos[1],first.z-pos[2]) > 1) throw Error('Roster mismatch');
    const death = record.events.find(e => e.type === 'kill' && e.victimId === i + 1);
    const until = death?.type === 'kill' ? (death.tick-record.zero)/64 : undefined;
    if (Math.abs(last.t - (until ?? pair.duration)) > .125) throw Error('Clock mismatch');
    const keys = actor.keyframes.filter(k => until === undefined || k.t < until);
    if (!keys.length) throw Error('No live samples');
    actors.set(i + 1, { ...actor, keyframes: simplifyTrack(keys), recording: {
      from: first.t, until, reason: until === undefined ? undefined : 'kill',
    } });
  }
  const result = describeRound(pair.map, 64, {
    number:guide.round, freezeEndTick:record.zero, endTick:record.zero + pair.duration * 64,
    events:record.events, winner:record.winner,
  }, actors, { side:pair.side, sourceName:guide.sourceName, id:pair.id, sourceDigest:record.digest,
    title:pair.title + (en ? ' · Round review' : ' · 双方复盘'), en });
  const review = result.review!;
  review.source = 'legacy-pair';
  review.pairIds = guide.pairIds;
  review.sourceUrl = record.source;
  review.caveats.push(en ? 'Synced from archived positions and recorded events. Return to the original for its notes and pins.'
    : '已复核双方轨迹与事件时钟。原战术注释和道具点位可在原板查看。');
  return result;
}

async function getEvents(key: string, signal: AbortSignal) {
  const batch = key.replace(/-\d+$/, '');
  const res = await fetch('./round-evidence/' + batch + '.json.gz', {signal});
  if (!res.ok) throw Error('Missing event archive');
  return (await readGzipJson<Record<string, Evidence>>(await res.arrayBuffer()))[key];
}

export async function loadPair(doc: StratDocument, en: boolean, signal: AbortSignal) {
  const index = await fetch('./round-pairs.json', { signal });
  if (!index.ok) throw new Error(en ? 'Round index unavailable' : '回合索引暂不可用');
  const pairs: string[][] = await index.json();
  const id = pairs.find(p => p.includes(doc.id))?.find(id => id !== doc.id);
  if (!id || !/^v3-round-[a-z0-9]+-(ct|t)-[pehr]-\d+$/.test(id)) throw new Error(en ? 'Matching round unavailable' : '未找到同局对手');
  const [result, evidence] = await Promise.all([
    fetch('/assets/strats/' + id + '.strat.json', { signal }),
    getEvents(doc.side === 'CT' ? doc.id : id, signal).catch(() => null),
  ]);
  if (!result.ok) throw new Error(en ? 'Opponent board unavailable' : '对手战术板加载失败');
  const match = await result.json();
  if (match.id !== id) throw new Error(en ? 'Wrong match' : '对手战术板编号不一致');
  const pair = pairBoards(doc, match, en);
  if (evidence) {
    try { return attachEvidence(pair, evidence, en); }
    catch { /* Edited or stale sources can still be compared without inferred kills. */ }
  }
  return pair;
}
