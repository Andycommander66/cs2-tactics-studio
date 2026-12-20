import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { CS_MAPS, normalizeMapId } from '../data/maps';
import type { StratDocument } from '../types/strat';
import type { NoteMapFilter, TacticalNoteDoc, TacticalNoteMeta } from '../types/notes';
import {
  detectMapFromText,
  buildStratEmbedMarkdown,
  buildReplayEmbedMarkdown,
} from './embedSnippet';

export { detectMapFromText, buildStratEmbedMarkdown, buildReplayEmbedMarkdown };

export const LOCAL_NOTES_KEY = 'cs2_tactics_custom_notes_v1';
export const HIDDEN_NOTES_KEY = 'cs2_tactics_hidden_notes_v1';
export const NOTES_CHANNEL_NAME = 'cs2-tactics-notes-sync';
export const SYNC_TOKEN_STORAGE_KEY = 'cs2_notes_sync_token';
export const RESERVED_NOTE_SLUGS = new Set(['index', 'tactics', 'editor']);

const ALLOWED_EMBED_ATTRS = [
  'class',
  'data-mode',
  'data-map',
  'data-strat',
  'data-demo',
  'data-src',
  'data-round',
  'data-style',
  'data-present',
  'data-t',
  'data-height',
  'data-hash',
  'data-title',
  'target',
  'rel',
];

export function slugifyNoteId(input: string, fallback = 'note'): string {
  const normalized = (input || '')
    .toLowerCase()
    .trim()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  const candidate = normalized || `${fallback}-${Date.now().toString(36).slice(-5)}`;
  if (!/^[a-z0-9]/.test(candidate)) return `note-${candidate}`.slice(0, 64);
  if (RESERVED_NOTE_SLUGS.has(candidate)) return `${candidate}-custom`;
  return candidate;
}

export function isValidNoteSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug) && !RESERVED_NOTE_SLUGS.has(slug);
}

export interface ParsedFrontmatter {
  title: string;
  tags: string[];
  map: NoteMapFilter;
  hidden: boolean;
  body: string;
}

export function setFrontmatterHidden(raw: string, hidden: boolean): string {
  const clean = (raw || '').replace(/\r\n/g, '\n');
  const fmMatch = clean.match(/^---\n([\s\S]*?)\n---(\n?[\s\S]*)$/);
  if (fmMatch) {
    const block = fmMatch[1];
    const rest = fmMatch[2];
    const strippedLines = block.split('\n').filter((line) => !/^hidden:\s*.*$/i.test(line));
    const collapsed: string[] = [];
    for (const line of strippedLines) {
      if (line.trim() === '' && collapsed.length > 0 && collapsed[collapsed.length - 1].trim() === '') {
        continue;
      }
      collapsed.push(line);
    }
    if (hidden) {
      const titleIdx = collapsed.findIndex((line) => /^title:\s*/.test(line));
      if (titleIdx >= 0) {
        collapsed.splice(titleIdx + 1, 0, 'hidden: true');
      } else {
        collapsed.unshift('hidden: true');
      }
    }
    const nextBlock = collapsed.join('\n').replace(/^\n+|\n+$/g, '');
    return `---\n${nextBlock}\n---${rest}`;
  }
  if (hidden) {
    return `---\nhidden: true\n---\n\n${clean}`;
  }
  return clean;
}

export function parseFrontmatter(raw: string, fallbackSlug = 'note'): ParsedFrontmatter {
  const clean = (raw || '').replace(/\r\n/g, '\n');
  let title = fallbackSlug;
  let tags: string[] = ['cs2'];
  let map: NoteMapFilter = detectMapFromText(fallbackSlug);
  let hidden = false;
  let body = clean;

  const fmMatch = clean.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (fmMatch) {
    const fmBlock = fmMatch[1];
    body = fmMatch[2].replace(/^\n+/, '');
    const titleMatch = fmBlock.match(/^title:\s*(.+)$/m);
    if (titleMatch) {
      title = titleMatch[1]
        .replace(/#.*$/, '')
        .trim()
        .replace(/^['"]|['"]$/g, '');
    }
    const mapMatch = fmBlock.match(/^map:\s*(.+)$/m);
    if (mapMatch) {
      const mRaw = mapMatch[1].trim().replace(/^['"]|['"]$/g, '');
      map = mRaw === 'general' ? 'general' : normalizeMapId(mRaw);
    }
    hidden = /^hidden:\s*(true|yes|1)\s*(?:#.*)?$/im.test(fmBlock);
    const tagsSection = fmBlock.match(/^tags:\s*\n((?:\s+-\s+.+\n?)*)/m);
    if (tagsSection) {
      const parsedTags = tagsSection[1]
        .split('\n')
        .map((line) => line.replace(/^\s*-\s*/, '').trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
      if (parsedTags.length) tags = parsedTags;
    }
  } else {
    const h1Match = clean.match(/^#\s+(.+)$/m);
    if (h1Match) title = h1Match[1].trim();
  }

  if (map === 'general') {
    map = detectMapFromText(`${fallbackSlug} ${title} ${tags.join(' ')}`);
  }

  return { title, tags, map, hidden, body };
}

// Keep custom frontmatter (including nested keys and inline tag arrays) intact.
export function updateNoteMarkdown(
  original: string,
  meta: { title: string; map: NoteMapFilter; hidden: boolean },
  body: string
): string {
  const match = original.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) return buildNoteMarkdown(meta, body);
  let header = match[1];
  const previous = parseFrontmatter(original);
  if (previous.title !== meta.title || !/^title:/m.test(header)) {
    const line = 'title: ' + JSON.stringify(meta.title.trim());
    header = /^title:/m.test(header) ? header.replace(/^title:.*$/m, () => line) : line + '\n' + header;
  }
  if (previous.map !== meta.map) {
    const line = 'map: ' + meta.map;
    header = /^map:/m.test(header) ? header.replace(/^map:.*$/m, line) : header + '\n' + line;
  }
  return setFrontmatterHidden('---\n' + header + '\n---\n\n' + body, meta.hidden);
}

export function buildNoteMarkdown(
  meta: { title: string; map: NoteMapFilter; tags?: string[]; hidden?: boolean },
  body: string
): string {
  const safeTitle = (meta.title || '未命名战术笔记').replace(/\r?\n/g, ' ').trim();
  const baseTags = new Set<string>(['cs2']);
  if (meta.map && meta.map !== 'general') {
    baseTags.add(meta.map.replace(/^de_/, ''));
  }
  for (const t of meta.tags || []) {
    const cleanTag = t.trim();
    if (cleanTag) baseTags.add(cleanTag);
  }
  const tagLines = Array.from(baseTags)
    .map((t) => `  - ${t}`)
    .join('\n');

  const bodyClean = (body || '').replace(/^---\n[\s\S]*?\n---\n*/, '').trimStart();
  const hiddenLine = meta.hidden ? 'hidden: true\n' : '';
  const mapLine = meta.map && meta.map !== 'general' ? `map: ${meta.map}\n` : '';
  return `---\ntitle: ${safeTitle}\n${hiddenLine}${mapLine}tags:\n${tagLines}\ncomments: false\n---\n\n${bodyClean}`;
}

export function extractNoteSummary(raw: string): string {
  const { body } = parseFrontmatter(raw);
  const lines = body.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (
      trimmed.startsWith('#') ||
      trimmed.startsWith('<') ||
      trimmed.startsWith('!') ||
      trimmed.startsWith('---') ||
      trimmed.startsWith('```') ||
      trimmed.startsWith('|')
    ) {
      continue;
    }
    const stripped = trimmed
      .replace(/^[-*+]\s+/, '')
      .replace(/\*\*/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim();
    if (stripped.length >= 6) {
      return stripped.length > 72 ? `${stripped.slice(0, 72)}...` : stripped;
    }
  }
  return 'CS2 实战复盘与道具战术笔记';
}

export function buildNoteTemplate(kind: 'blank' | 'exec' | 'defense' | 'review', map: NoteMapFilter): string {
  const mapName = map === 'general' ? '通用地图' : `${CS_MAPS[map].name} · ${CS_MAPS[map].zhName}`;
  if (kind === 'exec') {
    return `# ${mapName} 爆弹执行笔记\n\n!!! tip "战术目标"\n    明确首要夺控区域与同步道具落地时机。\n\n## 一、号位与道具分工\n\n| 号位 | 初始位置 | 核心道具 | 进点职责 |\n| --- | --- | --- | --- |\n| 1 号位 | 第一身位 | 瞬爆闪 / 燃烧瓶 | 突破手拉枪抢占关键掩体 |\n| 2 号位 | 辅助位 | 核心封烟 | 投掷过点隔离烟并补枪 |\n| 3 号位 | 道具位 | 后点遮断烟 | 保证烟墙无漏缝后再跟进 |\n| 4 号位 | 断后/架枪 | 防前压手雷 | 防守反清并携带 C4 进包点 |\n| 5 号位 | 自由人 | 佯攻道具 | 牵制转点兵力、切断回防 |\n\n## 二、动态演示沙盘\n\n（点击上方「插入当前战术板」可直接把沙盘动画嵌入此处）\n`;
  }
  if (kind === 'defense') {
    return `# ${mapName} 默认防守体系\n\n## 一、开局布阵与信息获取\n\n- **A 区防守**：双人交叉火力 / 前压反清方案\n- **中路控图**：开局烟火节奏与回防信号\n- **B 区单防**：延缓道具顺序与保点撤退时机\n\n## 二、回防协同\n\n1. 先清近点再协同高闪拉出\n2. 保留拆弹掩体烟与交叉补枪线\n`;
  }
  if (kind === 'review') {
    return `# ${mapName} 实战复盘记录\n\n## 一、关键回合拆解\n\n- **问题定位**：记录关键回合的站位脱节或道具失误\n- **改进方案**：对比正确站位与交火时间点\n\n（点击上方「插入当前复盘回合」可直接挂载对应 2D 录像）\n`;
  }
  return `# ${mapName} 战术笔记\n\n在此撰写你的地图攻略、道具站位与复盘要点，可随时插入当前战术板或复盘回合。\n`;
}

function preprocessAdmonitions(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = lines[i].match(/^!!!\s+(tip|note|info|warning|danger)\s*(?:"([^"]*)")?\s*$/i);
    if (m) {
      const kind = m[1].toLowerCase();
      const title = m[2] || kind.toUpperCase();
      const inner: string[] = [];
      i++;
      while (i < lines.length && (/^\s{2,}/.test(lines[i]) || lines[i].trim() === '')) {
        inner.push(lines[i].replace(/^\s{1,4}/, ''));
        i++;
      }
      const innerHtml = marked.parse(inner.join('\n').trim()) as string;
      out.push(
        `<div class="cs2-md-admonition cs2-md-admonition--${kind}"><div class="cs2-md-admonition-title">${title}</div><div class="cs2-md-admonition-body">${innerHtml}</div></div>`,
        ''
      );
      continue;
    }
    out.push(lines[i]);
    i++;
  }
  return out.join('\n');
}

function fallbackNodeSanitize(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export function renderMarkdownSafe(rawMd: string): string {
  const { body } = parseFrontmatter(rawMd);
  const withAdmonitions = preprocessAdmonitions(body);
  const rawHtml = marked.parse(withAdmonitions, { gfm: true, breaks: false }) as string;

  if (typeof window !== 'undefined' && DOMPurify && DOMPurify.isSupported) {
    return DOMPurify.sanitize(rawHtml, {
      ADD_ATTR: ALLOWED_EMBED_ATTRS,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
    });
  }
  return fallbackNodeSanitize(rawHtml);
}

// ============================================================================
// Sync Storage, Manifest & Backend API Helpers
// ============================================================================

export function getStoredSyncToken(): string {
  try {
    return window.localStorage?.getItem(SYNC_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredSyncToken(token: string): void {
  try {
    if (token) window.localStorage?.setItem(SYNC_TOKEN_STORAGE_KEY, token);
    else window.localStorage?.removeItem(SYNC_TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function readLocalNotes(): TacticalNoteDoc[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (n): n is TacticalNoteDoc =>
        Boolean(n && typeof n.slug === 'string' && typeof n.title === 'string' && typeof n.content === 'string')
    );
  } catch {
    return [];
  }
}

export function writeLocalNotes(notes: TacticalNoteDoc[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // ignore quota error
  }
}

export function readLocalHiddenMap(): Record<string, boolean> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(HIDDEN_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      out[k] = Boolean(v);
    }
    return out;
  } catch {
    return {};
  }
}

export function writeLocalHiddenMap(map: Record<string, boolean>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const keys = Object.keys(map);
    if (keys.length === 0) {
      window.localStorage.removeItem(HIDDEN_NOTES_KEY);
    } else {
      window.localStorage.setItem(HIDDEN_NOTES_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore quota error
  }
}

export function broadcastNotesUpdate(notes: TacticalNoteMeta[], slug?: string): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(NOTES_CHANNEL_NAME);
      ch.postMessage({ type: 'notes-updated', slug, notes });
      ch.close();
    }
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'cs2-tactics:notes-updated', slug, notes }, '*');
    }
  } catch {
    // ignore
  }
}

export async function canUseSyncApi(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage?.getItem('cs2_force_sync_api') === '1') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('sync') === '1') return true;
  } catch {
    // ignore
  }
  const assetsBase = getMkDocsAssetsBase();
  try {
    const res = await fetch(`${assetsBase}/cs2-notes-capabilities.json`, { cache: 'no-store' });
    if (!res.ok) return false;
    const cap = await res.json();
    return Boolean(cap?.syncApi);
  } catch {
    return false;
  }
}

export async function probeSyncServer(): Promise<{ online: boolean; authRequired: boolean }> {
  try {
    const enabled = await canUseSyncApi();
    if (!enabled) return { online: false, authRequired: false };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1400);
    const res = await fetch('/api/notes/health', { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!res.ok) return { online: false, authRequired: false };
    const data = await res.json();
    return { online: Boolean(data?.ok), authRequired: Boolean(data?.authRequired) };
  } catch {
    return { online: false, authRequired: false };
  }
}

function getMkDocsAssetsBase(): string {
  if (typeof window === 'undefined') return '/assets';
  if (window.location.pathname.includes('/apps/cs2-tactics/')) {
    return '../../assets';
  }
  return '/assets';
}

export async function loadAllNotes(): Promise<{ notes: TacticalNoteDoc[]; serverOnline: boolean }> {
  const bySlug = new Map<string, TacticalNoteDoc>();
  let serverOnline = false;

  // 1. Try Sync Server first only when capability check indicates backend is mounted
  if (await canUseSyncApi()) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1600);
      const res = await fetch('/api/notes', { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(timer);
      if (res.ok) {
        const payload = await res.json();
        if (payload?.ok && Array.isArray(payload.notes)) {
          serverOnline = true;
          for (const item of payload.notes) {
            bySlug.set(item.slug, {
              slug: item.slug,
              title: item.title || item.slug,
              map: (item.map || detectMapFromText(item.slug)) as NoteMapFilter,
              summary: item.summary || extractNoteSummary(item.content || ''),
              tags: Array.isArray(item.tags) ? item.tags : ['cs2'],
              updatedAt: item.updatedAt || new Date().toISOString(),
              source: 'server',
              hidden: Boolean(item.hidden ?? parseFrontmatter(item.content || '', item.slug).hidden),
              url: item.url || `cs2/${item.slug}/`,
              content: item.content || '',
            });
          }
        }
      }
    } catch {
      // Static mode fallback
    }
  }

  // 2. Load static manifest + raw files if not already fetched from server
  if (!serverOnline) {
    const assetsBase = getMkDocsAssetsBase();
    try {
      const res = await fetch(`${assetsBase}/cs2-notes-manifest.json`, { cache: 'no-store' });
      if (res.ok) {
        const list = (await res.json()) as TacticalNoteMeta[];
        await Promise.all(
          list.map(async (meta) => {
            let content = `# ${meta.title}\n\n${meta.summary || ''}\n`;
            try {
              const rawRes = await fetch(`${assetsBase}/notes-raw/${meta.slug}.txt`, { cache: 'no-store' });
              if (rawRes.ok) {
                content = await rawRes.text();
              }
            } catch {
              // keep summary fallback
            }
            bySlug.set(meta.slug, {
              ...meta,
              map: (meta.map || detectMapFromText(meta.slug)) as NoteMapFilter,
              source: 'builtin',
              hidden: Boolean(meta.hidden ?? parseFrontmatter(content, meta.slug).hidden),
              content,
            });
          })
        );
      }
    } catch {
      // Dev server without MkDocs manifest
    }
  }

  // 3. Merge browser-local notes (in static mode local overrides builtin; in server mode only add unsynced drafts)
  const localHiddenMap = readLocalHiddenMap();
  for (const loc of readLocalNotes()) {
    const existing = bySlug.get(loc.slug);
    if (!existing || existing.source === 'builtin') {
      const parsedHidden = parseFrontmatter(loc.content || '', loc.slug).hidden;
      bySlug.set(loc.slug, {
        ...loc,
        hidden: typeof loc.hidden === 'boolean' ? loc.hidden : parsedHidden,
        source: existing && serverOnline ? existing.source : 'local',
      });
    }
  }

  // Apply browser-local visibility overrides in static mode, or to unsynced local-only drafts in server mode
  for (const [slug, note] of bySlug.entries()) {
    const hasOverride = Object.prototype.hasOwnProperty.call(localHiddenMap, slug);
    if (!hasOverride) continue;
    if (!serverOnline || note.source !== 'server') {
      bySlug.set(slug, { ...note, hidden: Boolean(localHiddenMap[slug]) });
    }
  }

  const notes = Array.from(bySlug.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  return { notes, serverOnline };
}

export async function saveAndSyncNote(
  doc: TacticalNoteDoc,
  options?: { customStrat?: StratDocument | null }
): Promise<{ ok: boolean; syncedTo: 'server' | 'local'; error?: string }> {
  const token = getStoredSyncToken();
  const normalizedSlug = slugifyNoteId(doc.slug);
  const isHidden = Boolean(doc.hidden);
  const normalizedDoc: TacticalNoteDoc = {
    ...doc,
    slug: normalizedSlug,
    hidden: isHidden,
    content: setFrontmatterHidden(doc.content, isHidden),
    summary: extractNoteSummary(doc.content),
    updatedAt: new Date().toISOString(),
  };

  // Persist local mirror first so UI + static MkDocs hub always stay in sync
  const locals = readLocalNotes().filter((n) => n.slug !== normalizedSlug);
  writeLocalNotes([normalizedDoc, ...locals]);

  let syncedTo: 'server' | 'local' = 'local';
  try {
    const health = await probeSyncServer();
    if (health.online) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['X-Notes-Token'] = token;

      if (options?.customStrat) {
        const upload = await fetch(`/api/notes/strat/${encodeURIComponent(options.customStrat.id)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(options.customStrat),
        });
        if (!upload.ok) {
          return { ok: false, syncedTo: 'local', error: '战术板同步失败 (HTTP ' + upload.status + ')' };
        }
      }

      const res = await fetch(`/api/notes/${encodeURIComponent(normalizedSlug)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          title: normalizedDoc.title,
          map: normalizedDoc.map,
          tags: normalizedDoc.tags,
          hidden: isHidden,
          content: normalizedDoc.content,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          syncedTo: 'local',
          error: data?.error || `服务端同步失败 (HTTP ${res.status})`,
        };
      }
      syncedTo = 'server';
      const hiddenMap = readLocalHiddenMap();
      if (Object.prototype.hasOwnProperty.call(hiddenMap, normalizedSlug)) {
        delete hiddenMap[normalizedSlug];
        writeLocalHiddenMap(hiddenMap);
      }
    }
  } catch {
    syncedTo = 'local';
  }

  if (syncedTo === 'local') {
    const hiddenMap = readLocalHiddenMap();
    if (isHidden) hiddenMap[normalizedSlug] = true;
    else delete hiddenMap[normalizedSlug];
    writeLocalHiddenMap(hiddenMap);
  }

  const metaList: TacticalNoteMeta[] = readLocalNotes().map(({ content: _c, ...rest }) => rest);
  broadcastNotesUpdate(metaList, normalizedSlug);
  return { ok: true, syncedTo };
}

export async function toggleSyncedNoteVisibility(
  slug: string,
  hidden: boolean
): Promise<{ ok: boolean; hidden: boolean; syncedTo: 'server' | 'local'; error?: string }> {
  if (RESERVED_NOTE_SLUGS.has(slug)) {
    return { ok: false, hidden: !hidden, syncedTo: 'local', error: '系统保留页不可隐藏' };
  }

  const applyLocalVisibility = () => {
    const locals = readLocalNotes().map((n) =>
      n.slug === slug
        ? { ...n, hidden, content: setFrontmatterHidden(n.content, hidden), updatedAt: new Date().toISOString() }
        : n
    );
    writeLocalNotes(locals);
    return locals;
  };

  try {
    const health = await probeSyncServer();
    if (health.online) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = getStoredSyncToken();
      if (token) headers['X-Notes-Token'] = token;
      const res = await fetch(`/api/notes/${encodeURIComponent(slug)}/visibility`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ hidden }),
      });
      if (res.ok) {
        const locals = applyLocalVisibility();
        const hiddenMap = readLocalHiddenMap();
        if (Object.prototype.hasOwnProperty.call(hiddenMap, slug)) {
          delete hiddenMap[slug];
          writeLocalHiddenMap(hiddenMap);
        }
        broadcastNotesUpdate(locals.map(({ content: _c, ...rest }) => rest), slug);
        return { ok: true, hidden, syncedTo: 'server' };
      }
      if (res.status !== 404) {
        const data = await res.json().catch(() => ({}));
        return {
          ok: false,
          hidden: !hidden,
          syncedTo: 'local',
          error: data?.error || `服务端切换失败 (HTTP ${res.status})`,
        };
      }
      // 404 means local-only unsynced draft; fall through to local toggle
    }
  } catch {
    // Offline fallback
  }

  const hiddenMap = readLocalHiddenMap();
  hiddenMap[slug] = hidden;
  writeLocalHiddenMap(hiddenMap);
  const locals = applyLocalVisibility();
  broadcastNotesUpdate(locals.map(({ content: _c, ...rest }) => rest), slug);
  return { ok: true, hidden, syncedTo: 'local' };
}

export async function deleteSyncedNote(slug: string): Promise<{ ok: boolean; error?: string }> {
  const locals = readLocalNotes().filter((n) => n.slug !== slug);
  writeLocalNotes(locals);
  const hiddenMap = readLocalHiddenMap();
  if (Object.prototype.hasOwnProperty.call(hiddenMap, slug)) {
    delete hiddenMap[slug];
    writeLocalHiddenMap(hiddenMap);
  }

  try {
    const health = await probeSyncServer();
    if (health.online) {
      const headers: Record<string, string> = {};
      const token = getStoredSyncToken();
      if (token) headers['X-Notes-Token'] = token;
      const res = await fetch(`/api/notes/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok && res.status !== 404) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }
    }
  } catch {
    // offline delete ok
  }

  broadcastNotesUpdate(locals.map(({ content: _c, ...rest }) => rest), slug);
  return { ok: true };
}

export async function writeNoteToLocalDirectory(slug: string, content: string): Promise<string> {
  const picker = (window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  if (typeof picker !== 'function') {
    throw new Error('当前浏览器不支持直接写入本地文件夹，请使用「导出 .md」下载');
  }
  const dirHandle = await picker();
  const fileName = `${slugifyNoteId(slug)}.md`;
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
  return fileName;
}
