import { marked } from 'marked';
import DOMPurify from 'dompurify';
import TurndownService from 'turndown';
import { strikethrough } from '@joplin/turndown-plugin-gfm';

const ALLOWED_HTML_ATTRS = [
  'class',
  'data-type',
  'data-checked',
  'data-kind',
  'data-title',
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
  'type',
  'checked',
  'colspan',
  'rowspan',
  'target',
  'rel',
];

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function preprocessAdmonitions(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = lines[i].match(/^!!!\s+(tip|note|info|warning|danger)\s*(?:"([^"]*)")?\s*$/i);
    if (m) {
      const kind = m[1].toLowerCase();
      const title = m[2] || (kind === 'tip' ? '提示' : kind === 'warning' ? '注意' : '说明');
      const inner: string[] = [];
      i++;
      while (i < lines.length && (/^\s{2,}/.test(lines[i]) || lines[i].trim() === '')) {
        inner.push(lines[i].replace(/^\s{1,4}/, ''));
        i++;
      }
      const innerHtml = (marked.parse(inner.join('\n').trim(), { gfm: true }) as string).trim();
      out.push(
        `<div class="cs2-md-admonition" data-kind="${escapeAttr(kind)}" data-title="${escapeAttr(title)}">${innerHtml || '<p></p>'}</div>`,
        ''
      );
      continue;
    }
    out.push(lines[i]);
    i++;
  }
  return out.join('\n');
}

function preprocessHighlightMarks(md: string): string {
  return md.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
}

/**
 * Converts marked's GFM task list HTML (`<li><input type="checkbox"...>...</li>`)
 * into Tiptap's TaskList / TaskItem HTML structure so checkboxes are interactive in WYSIWYG.
 */
function normalizeTaskListsHtml(html: string): string {
  return html.replace(/<ul>([\s\S]*?)<\/ul>/gi, (full, inner: string) => {
    if (!/<input\b[^>]*type=["']checkbox["']/i.test(inner)) return full;
    const normalizedItems = inner.replace(
      /<li>([\s\S]*?)<\/li>/gi,
      (_liFull, liInner: string) => {
        const cbMatch = liInner.match(
          /^\s*(?:<p>)?\s*<input\b([^>]*type=["']checkbox["'][^>]*)>\s*([\s\S]*)$/i
        );
        if (!cbMatch) return `<li>${liInner}</li>`;
        const attrs = cbMatch[1];
        const checked = /\bchecked\b/i.test(attrs);
        let rest = cbMatch[2].trim();
        if (!/^<p>/i.test(rest)) {
          rest = rest.replace(/<\/p>$/i, '');
          rest = `<p>${rest}</p>`;
        }
        return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label><input type="checkbox"${checked ? ' checked="checked"' : ''} /><span></span></label><div>${rest}</div></li>`;
      }
    );
    return `<ul data-type="taskList">${normalizedItems}</ul>`;
  });
}

function fallbackNodeSanitize(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export function sanitizeHtmlSafe(rawHtml: string): string {
  if (typeof window !== 'undefined' && DOMPurify && DOMPurify.isSupported) {
    return DOMPurify.sanitize(rawHtml, {
      ADD_TAGS: ['mark', 'u', 'input', 'label'],
      ADD_ATTR: ALLOWED_HTML_ATTRS,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
    });
  }
  return fallbackNodeSanitize(rawHtml);
}

export function markdownBodyToEditorHtml(bodyMd: string): string {
  const step1 = preprocessAdmonitions(bodyMd || '');
  const step2 = preprocessHighlightMarks(step1);
  const rawHtml = marked.parse(step2, { gfm: true, breaks: false }) as string;
  const withTasks = normalizeTaskListsHtml(rawHtml);
  return sanitizeHtmlSafe(withTasks);
}

// ============================================================================
// Editor HTML -> Clean MkDocs GFM Markdown Serializer (Turndown)
// ============================================================================

function getDirectAttr(el: Element, name: string): string | null {
  return el.getAttribute(name);
}

function serializeCs2EmbedElement(el: Element): string {
  const attrOrder = [
    'data-mode',
    'data-map',
    'data-strat',
    'data-demo',
    'data-src',
    'data-round',
    'data-present',
    'data-style',
    'data-t',
    'data-hash',
    'data-height',
  ];
  const attrLines: string[] = [];
  for (const attr of attrOrder) {
    const val = getDirectAttr(el, attr);
    if (val !== null && val !== '') {
      attrLines.push(`     ${attr}="${val}"`);
    }
  }
  if (!attrLines.length) {
    attrLines.push('     data-mode="strat"', '     data-height="580px"');
  }
  return `\n<div class="cs2-tactics-embed"\n${attrLines.join('\n')}></div>\n\n`;
}

function createMarkdownTurndown(): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
    blankReplacement: (_content, node) => {
      const el = node as Element;
      if (
        el?.nodeName === 'DIV' &&
        typeof el.getAttribute === 'function' &&
        (el.getAttribute('class') || '').includes('cs2-tactics-embed')
      ) {
        return serializeCs2EmbedElement(el);
      }
      return (node as { isBlock?: boolean }).isBlock ? '\n\n' : '';
    },
  });

  td.use(strikethrough);

  // Preserve underline cleanly
  td.addRule('underline', {
    filter: ['u'],
    replacement: (content) => `<u>${content}</u>`,
  });

  // Preserve highlight <mark> -> ==text==
  td.addRule('highlightMark', {
    filter: ['mark'],
    replacement: (content) => `==${content}==`,
  });

  // Ignore ProseMirror helper colgroup or task checkbox label chrome
  td.addRule('ignoreTaskChrome', {
    filter: (node) =>
      node.nodeName === 'COLGROUP' ||
      (node.nodeName === 'LABEL' &&
        Boolean(node.parentElement?.getAttribute('data-type') === 'taskItem')),
    replacement: () => '',
  });

  // Tiptap TaskList -> GFM - [ ] / - [x]
  td.addRule('tiptapTaskItem', {
    filter: (node) =>
      node.nodeName === 'LI' && node.getAttribute('data-type') === 'taskItem',
    replacement: (content, node) => {
      const el = node as Element;
      const checked = el.getAttribute('data-checked') === 'true';
      const cleaned = content
        .replace(/^\s*\n+/, '')
        .replace(/\n+\s*$/, '')
        .replace(/\n/gm, '\n  ');
      return `- [${checked ? 'x' : ' '}] ${cleaned || ''}\n`;
    },
  });

  td.addRule('tiptapTaskList', {
    filter: (node) =>
      node.nodeName === 'UL' && node.getAttribute('data-type') === 'taskList',
    replacement: (content) => `\n${content.replace(/\n+$/, '')}\n\n`,
  });

  // Tiptap-friendly GFM Table serializer (handles <tbody><tr><th><p>...</p></th></tr> cleanly)
  td.addRule('tiptapTable', {
    filter: ['table'],
    replacement: (_content, node) => {
      const tableEl = node as Element;
      const rows = Array.from(tableEl.querySelectorAll('tr'));
      if (!rows.length) return '';

      const matrix = rows.map((tr) =>
        Array.from(tr.children)
          .filter((c) => c.nodeName === 'TH' || c.nodeName === 'TD')
          .map((cell) => {
            const innerMd = td
              .turndown(cell.innerHTML)
              .replace(/\n+/g, ' ')
              .replace(/\|/g, '\\|')
              .trim();
            return innerMd;
          })
      );

      const colCount = Math.max(...matrix.map((r) => r.length), 1);
      const padRow = (r: string[]) => {
        const padded = r.slice(0, colCount);
        while (padded.length < colCount) padded.push('');
        return `| ${padded.join(' | ')} |`;
      };

      const header = padRow(matrix[0] || []);
      const divider = `| ${Array(colCount).fill('---').join(' | ')} |`;
      const bodyRows = matrix.slice(1).map(padRow);
      return `\n${[header, divider, ...bodyRows].join('\n')}\n\n`;
    },
  });

  // CS2 Interactive Embed Block -> <div class="cs2-tactics-embed" ...></div>
  td.addRule('cs2EmbedBlock', {
    filter: (node) =>
      node.nodeName === 'DIV' &&
      (node.getAttribute('class') || '').includes('cs2-tactics-embed'),
    replacement: (_content, node) => serializeCs2EmbedElement(node as Element),
  });

  // MkDocs Admonition -> !!! tip "Title"\n    body
  td.addRule('mkdocsAdmonition', {
    filter: (node) =>
      node.nodeName === 'DIV' &&
      (node.getAttribute('class') || '').includes('cs2-md-admonition'),
    replacement: (_content, node) => {
      const el = node as Element;
      const kind = el.getAttribute('data-kind') || 'tip';
      const titleEl = Array.from(el.children).find((c) =>
        (c.getAttribute('class') || '').includes('cs2-md-admonition-title')
      );
      const bodyEl = Array.from(el.children).find((c) =>
        (c.getAttribute('class') || '').includes('cs2-md-admonition-body')
      );
      const title = (el.getAttribute('data-title') || titleEl?.textContent || '提示').replace(/"/g, '\\"').trim();
      const rawBodyHtml = bodyEl ? bodyEl.innerHTML : el.innerHTML;
      const bodyMd = td.turndown(rawBodyHtml).trim() || '在此填写细节说明。';
      const indented = bodyMd
        .split('\n')
        .map((line) => (line ? `    ${line}` : ''))
        .join('\n');
      return `\n!!! ${kind} "${title}"\n${indented}\n\n`;
    },
  });

  // Unwrap Tiptap paragraph inside <li> / <th> / <td> so Turndown doesn't emit extra blank lines
  td.addRule('paragraphInContainer', {
    filter: (node) =>
      node.nodeName === 'P' &&
      Boolean(
        node.parentElement &&
          (node.parentElement.nodeName === 'LI' ||
            node.parentElement.nodeName === 'TH' ||
            node.parentElement.nodeName === 'TD' ||
            node.parentElement.parentElement?.getAttribute('data-type') === 'taskItem')
      ),
    replacement: (content) => content,
  });

  return td;
}

export function editorHtmlToMarkdown(html: string): string {
  const td = createMarkdownTurndown();
  return td
    .turndown(html || '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countMarkdownStats(text: string): { words: number; chars: number; lines: number } {
  const normalized = (text || '').replace(/\r\n/g, '\n');
  const trimmed = normalized.trim();
  const cjkMatches = normalized.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || [];
  const latinMatches = normalized
    .replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ')
    .match(/[A-Za-z0-9_.-]+/g) || [];
  return {
    words: cjkMatches.length + latinMatches.length,
    chars: normalized.replace(/\s+/g, '').length,
    lines: trimmed ? normalized.split('\n').length : 0,
  };
}
