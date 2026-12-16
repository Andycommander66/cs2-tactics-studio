import React, { useState } from 'react';
import { mergeAttributes, Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Layers, MapPin, Play, Sparkles, Trash2 } from 'lucide-react';
import { CS_MAPS } from '../../data/maps';
import { tStudio } from '../../i18n/studioI18n';
import { useStudioStore } from '../../store/useStudioStore';
import type { MapId } from '../../types/map';

// ============================================================================
// 1. Interactive CS2 Tactical Embed Node (Editable inside Word-style canvas)
// ============================================================================

const Cs2EmbedNodeView: React.FC<NodeViewProps> = ({ node, deleteNode }) => {
  const theme = useStudioStore((s) => s.theme);
  const lang = useStudioStore((s) => s.lang);
  const [expanded, setExpanded] = useState(false);

  const attrs = node.attrs as {
    mode?: string;
    map?: string;
    strat?: string;
    demo?: string;
    src?: string;
    round?: string;
    style?: string;
    present?: string;
    t?: string;
    height?: string;
    hash?: string;
  };

  const mapMeta = attrs.map ? CS_MAPS[attrs.map as MapId] : null;
  const isReplay = attrs.mode === 'replay';

  const buildIframeUrl = () => {
    const params = new URLSearchParams();
    params.set('embed', '1');
    params.set('theme', theme);
    params.set('lang', lang);
    params.set('mode', attrs.mode || 'strat');
    if (attrs.map) params.set('map', attrs.map);
    if (attrs.strat) params.set('strat', attrs.strat);
    if (attrs.demo) params.set('demo', attrs.demo);
    if (attrs.round) params.set('round', attrs.round);
    if (attrs.style) params.set('style', attrs.style);
    if (attrs.present) params.set('present', attrs.present);
    if (attrs.t) params.set('t', attrs.t);
    if (attrs.src && !attrs.strat && !attrs.demo) params.set('src', attrs.src);
    return `${window.location.origin}${window.location.pathname}?${params.toString()}${attrs.hash || ''}`;
  };

  return (
    <NodeViewWrapper
      as="div"
      data-testid="cs2-embed-node"
      contentEditable={false}
      className="my-4 rounded-xl border overflow-hidden select-none shadow-sm transition-colors"
      style={{
        borderColor: 'var(--border-strong)',
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5 min-w-0">
          {mapMeta?.icon ? (
            <img src={mapMeta.icon} alt="" className="w-6 h-6 rounded object-contain shrink-0 bg-[#171614] p-0.5" />
          ) : isReplay ? (
            <Layers className="w-4 h-4 text-[#4DA6FF] shrink-0" />
          ) : (
            <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold flex items-center gap-1.5 truncate">
              <span>{isReplay ? tStudio(lang, 'embedReplayTitle') : tStudio(lang, 'embedStratTitle')}</span>
              {mapMeta && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                  {lang === 'en' ? mapMeta.name : `${mapMeta.name} · ${mapMeta.zhName}`}
                </span>
              )}
              {attrs.round && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono-num bg-[#4DA6FF]/15 text-[#4DA6FF]">
                  R{attrs.round}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {attrs.strat
                ? `预设战术：${attrs.strat}`
                : attrs.demo
                  ? `复盘录像：${attrs.demo}`
                  : attrs.src || '已挂载交互式 CS2 战术沙盘'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="h-7 px-2.5 rounded text-xs font-semibold flex items-center gap-1 text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Play className="w-3 h-3" />
            <span>{expanded ? tStudio(lang, 'collapseEmbed') : tStudio(lang, 'expandEmbed')}</span>
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            className="h-7 w-7 rounded border border-[var(--border-default)] hover:bg-[var(--danger-dim)] hover:text-[var(--danger)] flex items-center justify-center text-[var(--text-muted)]"
            title="从笔记中移除该战术模块"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <iframe
          src={buildIframeUrl()}
          className="w-full h-[460px] border-0 block bg-[#111110]"
          title="嵌入式 CS2 战术沙盘"
        />
      )}
    </NodeViewWrapper>
  );
};

export const Cs2EmbedExtension = Node.create({
  name: 'cs2Embed',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    const attrNames = [
      'mode',
      'map',
      'strat',
      'demo',
      'src',
      'round',
      'style',
      'present',
      't',
      'height',
      'hash',
    ];
    const attrs: Record<string, { default: string | null; parseHTML: (el: HTMLElement) => string | null }> = {};
    for (const key of attrNames) {
      attrs[key] = {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute(`data-${key}`),
      };
    }
    return attrs;
  },

  parseHTML() {
    return [{ tag: 'div.cs2-tactics-embed' }];
  },

  renderHTML({ HTMLAttributes }) {
    const out: Record<string, string> = { class: 'cs2-tactics-embed' };
    for (const [k, v] of Object.entries(HTMLAttributes)) {
      if (v !== null && v !== undefined && v !== '') {
        out[`data-${k}`] = String(v);
      }
    }
    return ['div', mergeAttributes(out)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(Cs2EmbedNodeView);
  },
});

// ============================================================================
// 2. MkDocs Admonition Callout Node (Direct Word-like Title & Body Editing)
// ============================================================================

const KIND_LABELS: Record<string, { label: string; border: string; bg: string; fg: string }> = {
  tip: { label: '战术提示', border: 'var(--accent)', bg: 'var(--accent-dim)', fg: 'var(--accent)' },
  note: { label: '说明备注', border: '#4DA6FF', bg: 'rgba(77,166,255,0.08)', fg: '#4DA6FF' },
  warning: { label: '注意事项', border: '#F0B232', bg: 'rgba(240,178,50,0.1)', fg: '#D99B1C' },
};

const AdmonitionNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, deleteNode }) => {
  const lang = useStudioStore((s) => s.lang);
  const kind = (node.attrs.kind as string) || 'tip';
  const title = (node.attrs.title as string) || '战术提示';
  const styleCfg = KIND_LABELS[kind] || KIND_LABELS.tip;

  return (
    <NodeViewWrapper
      as="div"
      data-testid="cs2-admonition-node"
      className="my-3.5 rounded-lg border overflow-hidden"
      style={{
        borderColor: styleCfg.border,
        backgroundColor: styleCfg.bg,
      }}
    >
      <div
        contentEditable={false}
        className="px-3 py-1.5 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]"
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: styleCfg.fg }} />
          <input
            value={title}
            onChange={(e) => updateAttributes({ title: e.target.value })}
            placeholder="输入提示标题..."
            className="bg-transparent text-xs font-bold outline-none flex-1 min-w-0"
            style={{ color: styleCfg.fg }}
          />
        </div>
        <div className="flex items-center gap-1">
          <select
            value={kind}
            onChange={(e) => updateAttributes({ kind: e.target.value })}
            className="h-5 px-1 rounded text-[10px] font-semibold bg-[var(--bg-panel)] border border-[var(--border-default)] text-[var(--text-secondary)] outline-none"
          >
            <option value="tip">{tStudio(lang, 'admTip')}</option>
            <option value="note">{tStudio(lang, 'admNote')}</option>
            <option value="warning">{tStudio(lang, 'admWarn')}</option>
          </select>
          <button
            type="button"
            onClick={() => deleteNode()}
            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--danger)]"
            title="删除提示框"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
      <div className="px-3.5 py-2 text-sm">
        <NodeViewContent />
      </div>
    </NodeViewWrapper>
  );
};

export const AdmonitionExtension = Node.create({
  name: 'admonition',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: 'tip',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-kind') || 'tip',
      },
      title: {
        default: '战术提示',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-title') || '战术提示',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div.cs2-md-admonition' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      {
        class: `cs2-md-admonition cs2-md-admonition--${HTMLAttributes.kind || 'tip'}`,
        'data-kind': HTMLAttributes.kind || 'tip',
        'data-title': HTMLAttributes.title || '战术提示',
      },
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AdmonitionNodeView);
  },
});
