import React, { useState } from 'react';
import { BookOpen, Check, Copy, Download, X } from 'lucide-react';
import { BUILTIN_STRAT_IDS, useStudioStore } from '../store/useStudioStore';
import { encodeStratToHash, exportDemoAsGzip } from '../utils/demoLoader';
import { buildReplayEmbedMarkdown, buildStratEmbedMarkdown } from '../utils/embedSnippet';
import { downloadBlob } from '../engine/Recorder';

export const ShortcutsModal: React.FC = () => {
  const open = useStudioStore((s) => s.shortcutsOpen);
  const setOpen = useStudioStore((s) => s.setShortcutsOpen);
  const lang = useStudioStore((s) => s.lang);
  if (!open) return null;

  const isEn = lang === 'en';
  const rows: [string, string][] = isEn
    ? [
        ['Space', 'Play / Pause (Hold Space + drag canvas to pan)'],
        ['← / →', 'Seek -3s / +3s (Shift + Arrows: nudge 0.2s–0.25s)'],
        ['[ / ]', 'Replay mode: previous / next round'],
        ['Tab', 'Replay mode: toggle player KDA & economy scoreboard'],
        ['G', 'Map ruler: drag to measure distance & run time'],
        ['0 / R', 'Reset camera zoom & center (0 follows player #10 in Replay)'],
        ['Wheel / Mid Drag', 'Zoom around cursor / pan canvas'],
        ['1–4 (Strat)', 'Select & drag-throw Smoke / Molotov / Flash / HE'],
        ['V / W / U / P / A / T / E', 'Select / Waypoint / Lineup / Pen / Arrow / Text / Eraser'],
        ['Esc / Del', 'Exit drawing or ruler / batch delete selected items'],
        ['Ctrl+Z / Ctrl+Shift+Z', 'Strat board: Undo / Redo'],
        ['Ctrl+D', 'Strat board: Duplicate selected items'],
        ['Ctrl+C / Ctrl+X / Ctrl+V', 'Timeline: Copy / Cut / Paste clips at playhead'],
        ['Ctrl+B / S / B', 'Timeline: Split at playhead / Toggle Razor blade'],
        ['Shift+Del', 'Timeline: Ripple delete selected clips'],
        ['Alt+Drag (Canvas / Timeline)', 'Auto-key route / Duplicate clip across tracks'],
        ['~ (Backquote)', 'Maximize / restore active canvas panel'],
        ['M (or Replay V)', 'Toggle Official Radar / Tactical Vector style'],
        ['L / C / F / H', 'Multi-level view / Callouts lang / FOV cones / Heatmap'],
        ['Ctrl / ⌘ K', 'Find tools and open the tour'],
        ['Ctrl / ⌘ S', 'Save the current note'],
        ['?', 'Toggle keyboard shortcuts dialog'],
      ]
    : [
        ['Space', '播放 / 暂停（按住 Space + 拖拽画布可平移）'],
        ['← / →', '快退 / 快进 3 秒（Shift + 方向键：微调 0.2s–0.25s）'],
        ['[ / ]', '复盘模式：切换上一回合 / 下一回合'],
        ['Tab', '复盘模式：打开 / 关闭选手 KDA 与经济数据榜'],
        ['G', '地图测距尺：拖拽查看两点距离与跑动耗时'],
        ['0 / R', '重置视角居中并适应屏幕（复盘模式 0 跟踪第10位）'],
        ['滚轮 / 中键拖拽', '以鼠标为中心缩放 / 平移画布'],
        ['1–4 (战术编排)', '切换并拖拽投掷 烟雾 / 燃烧瓶 / 闪光 / 手雷'],
        ['V / W / U / P / A / T / E', '选择框选 / 走位点 / 瞄点卡 / 画笔 / 箭头 / 文字 / 橡皮'],
        ['Esc / Del', '退出当前绘制或测距尺 / 批量删除所选对象'],
        ['Ctrl+Z / Ctrl+Shift+Z', '战术板：撤销 / 重做'],
        ['Ctrl+D', '战术板：复制所选对象'],
        ['Ctrl+C / Ctrl+X / Ctrl+V', '时间轴：复制 / 剪切 / 跨轨粘贴至播放头'],
        ['Ctrl+B / S / B', '时间轴：播放头处分割走位 / 切换剃刀工具'],
        ['Shift+Del', '时间轴：波纹删除并自动收拢空隙'],
        ['Alt+拖拽 (画布 / 时间轴)', '画布临时录走位 / 时间轴复制道具或动作块'],
        ['~ (反引号)', '临时最大化 / 还原沙盘画布'],
        ['M (或复盘 V)', '切换 实景雷达 / 极简平面地图'],
        ['L / C / F / H', '多层视图 / 报点语言 / 视野锥 / 三模式热力图'],
        ['Ctrl / ⌘ K', '查找工具或打开新手教程'],
        ['Ctrl / ⌘ S', '保存当前笔记'],
        ['?', '打开 / 关闭快捷键面板'],
      ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto tactical-scroll rounded border p-3.5 sm:p-4 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--border-subtle)]">
          <h2 className="text-sm font-bold tracking-wide">
            {isEn ? 'Keyboard Shortcuts' : '快捷键速查表'}
          </h2>
          <button
            onClick={() => setOpen(false)}
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {rows.map(([k, desc]) => (
            <div key={k} className="flex items-center justify-between gap-3 py-1 text-xs">
              <kbd className="px-2 py-0.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono-num text-[11px] font-semibold shrink-0">
                {k}
              </kbd>
              <span className="text-[var(--text-secondary)] text-right">{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ExportModal: React.FC = () => {
  const open = useStudioStore((s) => s.exportModalOpen);
  const setOpen = useStudioStore((s) => s.setExportModalOpen);
  const mode = useStudioStore((s) => s.mode);
  const demos = useStudioStore((s) => s.demos);
  const activeDemoId = useStudioStore((s) => s.activeDemoId);
  const selectedRoundIdx = useStudioStore((s) => s.selectedRoundIdx);
  const strats = useStudioStore((s) => s.strats);
  const activeStratId = useStudioStore((s) => s.activeStratId);
  const stratCurrentTime = useStudioStore((s) => s.stratCurrentTime);
  const mapStyle = useStudioStore((s) => s.mapStyle);
  const setMode = useStudioStore((s) => s.setMode);
  const setPendingNoteInsert = useStudioStore((s) => s.setPendingNoteInsert);
  const setLeftPanelOpen = useStudioStore((s) => s.setLeftPanelOpen);
  const lang = useStudioStore((s) => s.lang);
  const isEn = lang === 'en';

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const activeDemo = demos.find((d) => d.id === activeDemoId);
  const activeStrat = strats.find((s) => s.id === activeStratId);
  const roundNum = activeDemo?.rounds[selectedRoundIdx]?.number || 1;

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const shareUrl =
    mode === 'strat' && activeStrat
      ? `${window.location.origin}${window.location.pathname}?mode=strat&style=${mapStyle}${encodeStratToHash(activeStrat)}`
      : `${window.location.origin}${window.location.pathname}?mode=replay&demo=${activeDemoId}&round=${roundNum}&style=${mapStyle}`;

  const mkdocsSnippet =
    mode === 'strat' && activeStrat
      ? `<div class="cs2-tactics-embed"
     data-mode="strat"
     data-src="/assets/strats/${activeStrat.id}.strat.json"
     data-style="${mapStyle}"
     data-t="${stratCurrentTime.toFixed(1)}"
     data-height="660px"></div>`
      : `<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="/assets/demos/${activeDemo?.id || 'match'}.cstec.json.gz"
     data-round="${roundNum}"
     data-style="${mapStyle}"
     data-height="660px"></div>`;

  const mkdocsPresentSnippet =
    mode === 'strat' && activeStrat
      ? `<div class="cs2-tactics-embed"
     data-mode="strat"
     data-present="1"
     data-src="/assets/strats/${activeStrat.id}.strat.json"
     data-style="${mapStyle}"
     data-height="620px"></div>`
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] overflow-y-auto tactical-scroll rounded border p-3.5 sm:p-4 shadow-2xl flex flex-col gap-3"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
          <h2 className="text-sm font-bold">
            {isEn ? 'Export / Share Link / MkDocs Embed' : '导出数据 / 分享链接 / MkDocs 嵌入'}
          </h2>
          <button
            onClick={() => setOpen(false)}
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Download JSON / GZ */}
        <div className="flex flex-wrap gap-2">
          {mode === 'strat' && activeStrat && (
            <button
              onClick={() => {
                const blob = new Blob([JSON.stringify(activeStrat)], {
                  type: 'application/json',
                });
                downloadBlob(blob, `${activeStrat.id}.strat.json`);
              }}
              className="h-8 px-3 rounded bg-[#F0B232] text-[#0B0E13] text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> {isEn ? 'Export Strat (.strat.json)' : '导出战术 (.strat.json)'}
            </button>
          )}
          {mode === 'replay' && activeDemo && (
            <button
              onClick={async () => {
                const blob = await exportDemoAsGzip(activeDemo);
                downloadBlob(blob, `${activeDemo.id}.cstec.json.gz`);
              }}
              className="h-8 px-3 rounded bg-[#3B82F6] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> {isEn ? 'Export Replay (.cstec.json.gz)' : '导出轻量复盘 (.cstec.json.gz)'}
            </button>
          )}
          <button
            onClick={() => {
              if (mode === 'strat' && activeStrat) {
                setPendingNoteInsert({
                  markdown: buildStratEmbedMarkdown(
                    activeStrat,
                    mapStyle,
                    stratCurrentTime,
                    !BUILTIN_STRAT_IDS.has(activeStrat.id)
                  ),
                  titleHint: activeStrat.title,
                  map: activeStrat.map,
                });
              } else if (mode === 'replay' && activeDemo) {
                setPendingNoteInsert({
                  markdown: buildReplayEmbedMarkdown(activeDemo, roundNum, mapStyle),
                  titleHint: `${activeDemo.title} R${roundNum}`,
                  map: activeDemo.meta.map,
                });
              }
              setOpen(false);
              setLeftPanelOpen(true);
              setMode('notes');
            }}
            className="h-8 px-3 rounded border border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1.5 hover:opacity-90"
          >
            <BookOpen className="w-3.5 h-3.5" /> {isEn ? 'Insert Into Notes Studio' : '写入内置战术笔记'}
          </button>
        </div>

        {/* Direct Share Link */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {isEn ? 'Direct Share Link' : '直达分享链接'}
            </span>
            <button
              onClick={() => copyText('url', shareUrl)}
              className="text-xs flex items-center gap-1 text-[#4DA6FF] hover:underline"
            >
              {copiedKey === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'url' ? (isEn ? 'Copied' : '已复制') : (isEn ? 'Copy Link' : '复制链接')}
            </button>
          </div>
          <input
            readOnly
            value={shareUrl}
            className="w-full h-8 px-2 rounded border font-mono-num text-[11px] bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--text-secondary)] outline-none"
          />
        </div>

        {/* MkDocs 9.6.8 Article Embed Snippet */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {isEn
                ? 'MkDocs Article Embed HTML (Paste directly into any Markdown playbook)'
                : 'MkDocs 文章嵌入代码（直接粘贴到 Markdown 攻略页）'}
            </span>
            <button
              onClick={() => copyText('mkdocs', mkdocsSnippet)}
              className="text-xs flex items-center gap-1 text-[#F0B232] hover:underline"
            >
              {copiedKey === 'mkdocs' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'mkdocs' ? (isEn ? 'Copied' : '已复制') : (isEn ? 'Copy HTML' : '复制 HTML')}
            </button>
          </div>
          <pre className="p-2.5 rounded border font-mono-num text-[11px] bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--text-primary)] overflow-x-auto">
            {mkdocsSnippet}
          </pre>
        </div>

        {mkdocsPresentSnippet && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-[#30A46C]">
                {isEn
                  ? 'MkDocs Read-Only Presentation Embed (Hides editor controls · Ideal for guides)'
                  : 'MkDocs 只读演示嵌入代码（自动隐藏编辑控件 · 适合战术攻略展示）'}
              </span>
              <button
                onClick={() => copyText('mkdocs-present', mkdocsPresentSnippet)}
                className="text-xs flex items-center gap-1 text-[#30A46C] hover:underline"
              >
                {copiedKey === 'mkdocs-present' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'mkdocs-present'
                  ? isEn ? 'Copied' : '已复制'
                  : isEn ? 'Copy Present HTML' : '复制演示代码'}
              </button>
            </div>
            <pre className="p-2.5 rounded border font-mono-num text-[11px] bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--text-primary)] overflow-x-auto">
              {mkdocsPresentSnippet}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
