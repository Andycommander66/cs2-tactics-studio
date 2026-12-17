import { CS_MAPS, normalizeMapId } from '../data/maps';
import type { MapId, MapRenderStyle } from '../types/map';
import type { ReplayDemo } from '../types/replay';
import type { StratDocument } from '../types/strat';
import type { NoteMapFilter } from '../types/notes';
import { encodeStratToHash } from './demoLoader';

const MAP_TOKENS: [string, MapId][] = [
  ['dust2', 'de_dust2'],
  ['de_dust2', 'de_dust2'],
  ['mirage', 'de_mirage'],
  ['de_mirage', 'de_mirage'],
  ['inferno', 'de_inferno'],
  ['de_inferno', 'de_inferno'],
  ['nuke', 'de_nuke'],
  ['de_nuke', 'de_nuke'],
  ['ancient', 'de_ancient'],
  ['de_ancient', 'de_ancient'],
  ['anubis', 'de_anubis'],
  ['de_anubis', 'de_anubis'],
  ['train', 'de_train'],
  ['de_train', 'de_train'],
  ['overpass', 'de_overpass'],
  ['de_overpass', 'de_overpass'],
  ['vertigo', 'de_vertigo'],
  ['de_vertigo', 'de_vertigo'],
];

export function detectMapFromText(text: string): NoteMapFilter {
  const lower = (text || '').toLowerCase();
  for (const [kw, id] of MAP_TOKENS) {
    if (lower.includes(kw)) return id;
  }
  return 'general';
}

export function buildStratEmbedMarkdown(
  strat: StratDocument,
  mapStyle: MapRenderStyle = 'official',
  currentTime = 0,
  isCustom = false
): string {
  const mapMeta = CS_MAPS[strat.map];
  const lines: string[] = [];
  lines.push(`### ${strat.title}（${mapMeta?.zhName || strat.map}）\n`);
  lines.push(strat.description || '按阶段协同推进与道具覆盖方案：');
  lines.push('');

  for (const actor of strat.actors.slice(0, 5)) {
    const actorUtils = strat.utilities
      .filter((u) => u.actorId === actor.id)
      .map((u) => `${u.label || u.type} (${u.tThrow.toFixed(1)}s)`)
      .join('、');
    lines.push(`- **${actor.label}（${actor.side}）**${actorUtils ? `：${actorUtils}` : ''}`);
  }
  if (strat.utilities.length > 0) {
    const utilSummary = strat.utilities
      .slice(0, 6)
      .map((u) => `${u.label || u.type} @ ${u.tThrow.toFixed(1)}s`)
      .join(' · ');
    lines.push(`- **道具时序**：${utilSummary}`);
  }
  lines.push('');

  const tAttr = currentTime > 0 ? `\n     data-t="${currentTime.toFixed(1)}"` : '';
  const srcOrStratAttr = isCustom
    ? `\n     data-src="../assets/strats/${strat.id}.strat.json"\n     data-hash="${encodeStratToHash(strat)}"`
    : `\n     data-strat="${strat.id}"`;

  lines.push(
    `<div class="cs2-tactics-embed"\n     data-mode="strat"\n     data-map="${strat.map}"${srcOrStratAttr}\n     data-present="1"\n     data-style="${mapStyle}"${tAttr}\n     data-height="580px"></div>`
  );
  lines.push('');
  return lines.join('\n');
}

export function buildReplayEmbedMarkdown(
  demo: ReplayDemo,
  roundNum: number,
  mapStyle: MapRenderStyle = 'official'
): string {
  const mapMeta = CS_MAPS[demo.meta.map];
  const srcAttr = `\n     data-demo="${demo.id}"`;
  return [
    `### ${demo.title} · 第 ${roundNum} 回合（${mapMeta?.zhName || demo.meta.map}）`,
    '',
    `!!! tip "第 ${roundNum} 回合 2D 实战复盘"`,
    `    点击播放回放完整站位与道具博弈，滚轮可直接缩放雷达。`,
    '',
    `<div class="cs2-tactics-embed"`,
    `     data-mode="replay"${srcAttr}`,
    `     data-map="${demo.meta.map}"`,
    `     data-round="${roundNum}"`,
    `     data-style="${mapStyle}"`,
    `     data-height="600px"></div>`,
    '',
  ].join('\n');
}

export { normalizeMapId };
