import { describe, expect, it } from 'vitest';
import {
  buildNoteMarkdown,
  buildStratEmbedMarkdown,
  extractNoteSummary,
  isValidNoteSlug,
  parseFrontmatter,
  renderMarkdownSafe,
  slugifyNoteId,
} from '../utils/notesSync';
import { MIRAGE_A_EXEC_STRAT } from '../data/strats/mirageAExec';
import {
  countMarkdownStats,
  editorHtmlToMarkdown,
  markdownBodyToEditorHtml,
} from '../utils/markdownCodec';
import {
  parseImageDataUrl,
  removeNavEntry,
  upsertNavEntry,
  validateImageName,
  validateSlug,
  validateStratId,
} from '../../server/notes-sync-server.mjs';
import { tStudio } from '../i18n/studioI18n';

describe('Markdown Notes Studio Utilities & Security', () => {
  it('normalizes and validates note slugs safely', () => {
    expect(slugifyNoteId('Mirage A Split!')).toBe('mirage-a-split');
    expect(slugifyNoteId('index')).toBe('index-custom');
    expect(slugifyNoteId('editor')).toBe('editor-custom');
    expect(isValidNoteSlug('mirage-b-exec')).toBe(true);
    expect(isValidNoteSlug('tactics')).toBe(false);
    expect(isValidNoteSlug('../etc/passwd')).toBe(false);
  });

  it('builds and parses YAML frontmatter round-trip cleanly', () => {
    const md = buildNoteMarkdown(
      { title: 'Mirage B2 Split', map: 'de_mirage', tags: ['b-split'] },
      '# B2 执行\n\n通过 VIP 与 B2 同步包夹。\n'
    );
    const parsed = parseFrontmatter(md, 'mirage-b2');
    expect(parsed.title).toBe('Mirage B2 Split');
    expect(parsed.map).toBe('de_mirage');
    expect(parsed.tags).toContain('mirage');
    expect(parsed.tags).toContain('b-split');
    expect(extractNoteSummary(md)).toContain('通过 VIP 与 B2 同步包夹');
  });

  it('generates clean strat embed blocks and preserves embed attributes while sanitizing XSS', () => {
    const embedMd = buildStratEmbedMarkdown(MIRAGE_A_EXEC_STRAT, 'official', 7.5, false);
    expect(embedMd).toContain('data-mode="strat"');
    expect(embedMd).toContain(`data-strat="${MIRAGE_A_EXEC_STRAT.id}"`);
    expect(embedMd).toContain('data-t="7.5"');

    const malicious = `${embedMd}\n\n!!! tip "执行提示"\n    同步进点。\n\n## 一、分工说明\n\n<script>window.__xss = 1;</script>\n<img src="x" onerror="alert(1)" />`;
    const html = renderMarkdownSafe(malicious);
    expect(html).toContain('class="cs2-tactics-embed"');
    expect(html).toContain('class="cs2-md-admonition cs2-md-admonition--tip"');
    expect(html).toContain('<h2');
    expect(html).not.toContain('## 一、分工说明');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror=');
  });
});

describe('Notes Sync Server Pure Helpers', () => {
  it('rejects reserved slugs, traversal attempts, and invalid strat ids', () => {
    expect(validateSlug('mirage-exec')).toBe(true);
    expect(validateSlug('dust2-fast-b-2')).toBe(true);
    expect(validateSlug('index')).toBe(false);
    expect(validateSlug('tactics')).toBe(false);
    expect(validateSlug('editor')).toBe(false);
    expect(validateSlug('../evil')).toBe(false);
    expect(validateSlug('UpperCase')).toBe(false);

    expect(validateStratId('custom-mirage_01')).toBe(true);
    expect(validateStratId('../bad')).toBe(false);
  });

  it('inserts, updates, and removes CS2 nav entries without clobbering existing comments', () => {
    const sampleYml = [
      'nav:',
      '  - 主页: index.md # comment stays',
      '  - CS2:',
      '    - cs2/index.md',
      '    - Dust2战术: cs2/dust2.md',
      '',
      'plugins:',
      '  - search',
    ].join('\n');

    const added = upsertNavEntry(sampleYml, 'ancient-mid', 'Ancient 中路控图');
    expect(added).toContain('    - Ancient 中路控图: cs2/ancient-mid.md');
    expect(added).toContain('  - 主页: index.md # comment stays');

    const updated = upsertNavEntry(added, 'ancient-mid', 'Ancient 抢中路 2.0');
    expect(updated).toContain('    - Ancient 抢中路 2.0: cs2/ancient-mid.md');
    expect(updated).not.toContain('Ancient 中路控图');

    const removed = removeNavEntry(updated, 'ancient-mid');
    expect(removed).not.toContain('cs2/ancient-mid.md');
    expect(removed).toContain('    - Dust2战术: cs2/dust2.md');
  });
});

describe('Bidirectional Word-Style Markdown Codec', () => {
  it('converts GFM tables, task lists, admonitions, highlights, and CS2 embeds round-trip cleanly', () => {
    const sampleBody = [
      '# Mirage A 区复盘',
      '',
      '!!! tip "关键要点"',
      '    同步 ==第一颗烟== 落地后进点。',
      '',
      '## 一、号位分工',
      '',
      '- [x] 封锁跳台烟',
      '- [ ] 补发过点高闪',
      '',
      '| 号位 | 武器 | 职责 |',
      '| --- | --- | --- |',
      '| 1 号位 | AK-47 | 突破手 |',
      '',
      '<div class="cs2-tactics-embed"',
      '     data-mode="strat"',
      '     data-map="de_mirage"',
      '     data-strat="mirage-a-exec-default"',
      '     data-present="1"',
      '     data-style="official"',
      '     data-height="580px"></div>',
      '',
    ].join('\n');

    const html = markdownBodyToEditorHtml(sampleBody);
    expect(html).toContain('<h1');
    expect(html).toContain('<h2');
    expect(html).toContain('<mark>第一颗烟</mark>');
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-type="taskItem"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('data-checked="false"');
    expect(html).toContain('class="cs2-md-admonition"');
    expect(html).toContain('class="cs2-tactics-embed"');

    // Simulate Tiptap wrapping table cell contents in <p> inside <tbody>
    const tiptapHtml = html
      .replace(/<th>([\s\S]*?)<\/th>/g, '<th><p>$1</p></th>')
      .replace(/<td>([\s\S]*?)<\/td>/g, '<td><p>$1</p></td>')
      .replace(/<div class="cs2-md-admonition"([^>]*)>([\s\S]*?)<\/div>/g, '<div class="cs2-md-admonition"$1>$2</div>');

    const roundTripMd = editorHtmlToMarkdown(tiptapHtml);
    expect(roundTripMd).toContain('# Mirage A 区复盘');
    expect(roundTripMd).toContain('==第一颗烟==');
    expect(roundTripMd).toContain('- [x] 封锁跳台烟');
    expect(roundTripMd).toContain('- [ ] 补发过点高闪');
    expect(roundTripMd).toContain('| 号位 | 武器 | 职责 |');
    expect(roundTripMd).toContain('| 1 号位 | AK-47 | 突破手 |');
    expect(roundTripMd).toContain('!!! tip "关键要点"');
    expect(roundTripMd).toContain('data-strat="mirage-a-exec-default"');
  });

  it('strips dangerous scripts while computing CJK/Latin stats accurately', () => {
    const dirtyHtml = markdownBodyToEditorHtml('安全正文<script>alert(1)</script><img src=x onerror=alert(2)>');
    expect(dirtyHtml).toContain('安全正文');
    expect(dirtyHtml).not.toContain('<script');
    expect(dirtyHtml).not.toContain('onerror');

    const stats = countMarkdownStats('Mirage 爆弹执行\n第二行测试');
    expect(stats.words).toBe(10);
    expect(stats.lines).toBe(2);
  });
});

describe('Built-in Image Bed & Studio i18n Helpers', () => {
  it('validates uploaded image filenames and base64 image payloads securely', () => {
    expect(validateImageName('mirage-ct-smoke.png')).toBe(true);
    expect(validateImageName('shot_01.webp')).toBe(true);
    expect(validateImageName('../escape.png')).toBe(false);
    expect(validateImageName('script.svg')).toBe(false);
    expect(validateImageName('bad.html')).toBe(false);

    const tinyPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const parsed = parseImageDataUrl(`data:image/png;base64,${tinyPngB64}`);
    expect(parsed).not.toBeNull();
    expect(parsed?.ext).toBe('png');
    expect(parsed?.buffer.length).toBeGreaterThan(20);

    expect(parseImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(parseImageDataUrl('not-a-data-url')).toBeNull();
  });

  it('returns localized Chinese and English copy cleanly from studioI18n', () => {
    expect(tStudio('zh', 'modeReplay')).toBe('2D 复盘');
    expect(tStudio('en', 'modeReplay')).toBe('2D Replay');
    expect(tStudio('zh', 'langChip')).toBe('EN');
    expect(tStudio('en', 'langChip')).toBe('中');
  });
});
