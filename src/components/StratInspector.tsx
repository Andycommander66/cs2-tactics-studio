import { copyBoard, BoardDelete } from './BoardLibrary';
import React, { useRef, useState } from 'react';
import { Clock, Copy, ImagePlus, Plus, Repeat, RotateCcw, Trash2, X } from 'lucide-react';
import { BUILTIN_STRAT_IDS, useStudioStore } from '../store/useStudioStore';
import type { StratDocument, ThrowTechnique } from '../types/strat';
import { GrenadeGlyph } from './icons/CsIcons';

interface StratInspectorProps {
  strat: StratDocument;
  onZoomImage: (url: string, title: string) => void;
  isOverlay?: boolean;
  onClose?: () => void;
}

const THROW_LABELS: Record<ThrowTechnique, string> = {
  stand: '左键站立直投',
  jumpthrow: '跳投 (Jumpthrow)',
  run_jumpthrow: '跑动跳投',
  w_jumpthrow: 'W + 跳投',
  right_click: '右键近投',
  both_click: '左右键双按',
};

export const StratInspector: React.FC<StratInspectorProps> = ({
  strat,
  onZoomImage,
  isOverlay = false,
  onClose,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const currentTime = useStudioStore((s) => s.stratCurrentTime);
  const setStratCurrentTime = useStudioStore((s) => s.setStratCurrentTime);
  const selectedActorId = useStudioStore((s) => s.selectedActorId);
  const setSelectedActorId = useStudioStore((s) => s.setSelectedActorId);
  const selectedLineupId = useStudioStore((s) => s.selectedLineupId);
  const setSelectedLineupId = useStudioStore((s) => s.setSelectedLineupId);
  const selectedIds = useStudioStore((s) => s.selectedIds);
  const loopPhaseId = useStudioStore((s) => s.loopPhaseId);
  const setLoopPhaseId = useStudioStore((s) => s.setLoopPhaseId);
  const updateActiveStrat = useStudioStore((s) => s.updateActiveStrat);
  const [deleting, setDeleting] = useState(false);
  const en = useStudioStore(s => s.lang === 'en');
  const autoNav = useStudioStore((s) => s.autoNav);
  const setAutoNav = useStudioStore((s) => s.setAutoNav);
  const smoothPaths = useStudioStore((s) => s.smoothPaths);
  const setSmoothPaths = useStudioStore((s) => s.setSmoothPaths);
  const addStratActor = useStudioStore((s) => s.addStratActor);
  const removeStratActor = useStudioStore((s) => s.removeStratActor);
  const recalibrateStratTimings = useStudioStore((s) => s.recalibrateStratTimings);
  const duplicateSelected = useStudioStore((s) => s.duplicateSelected);
  const batchDeleteSelected = useStudioStore((s) => s.batchDeleteSelected);
  const isCustomStrat = !BUILTIN_STRAT_IDS.has(strat.id);

  const selectedActor = strat.actors.find((a) => a.id === selectedActorId);
  const selectedLineup = strat.lineups.find((l) => l.id === selectedLineupId);

  const handleImageUpload = (file: File) => {
    if (!selectedLineup) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      updateActiveStrat((prev) => ({
        ...prev,
        lineups: prev.lineups.map((l) =>
          l.id === selectedLineup.id ? { ...l, imageUrl: dataUrl } : l
        ),
      }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      data-testid="strat-inspector"
      className={`${
        isOverlay
          ? 'w-[min(280px,86vw)] absolute inset-y-0 right-0 z-40 shadow-2xl'
          : 'w-[var(--inspector-w)] shrink-0'
      } flex flex-col border-l overflow-y-auto tactical-scroll p-2.5 gap-3`}
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
      }}
    >
      {isOverlay && onClose && (
        <div className="flex items-center justify-between pb-1.5 border-b border-[var(--border-subtle)] -mx-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {strat.title}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            aria-label="Close inspector drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {deleting && <BoardDelete board={strat} close={() => setDeleting(false)} />}
      {!isCustomStrat && <div className="template-notice">
        <span>{en ? 'Template · auto-copy on edit' : '编辑范本自动生成副本'}</span>
        <button onClick={() => copyBoard(strat, en)} data-testid="save-board-copy"><Copy size={13}/>{en ? 'Save copy' : '立即复制'}</button>
      </div>}
      {/* Strat Document Meta & Smooth Splines */}
      <section className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <input
            value={strat.title}
            onChange={(e) =>
              updateActiveStrat((prev) => ({ ...prev, title: e.target.value }), false)
            }
            className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-panel)] text-xs font-bold flex-1 min-w-0 outline-none"
            placeholder="战术名称..."
          />
          {isCustomStrat && (
            <button
              data-testid="active-board-delete" onClick={() => setDeleting(true)}
              className="p-1.5 rounded border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-dim)]"
              title={en ? "Delete this board" : "删除此自定义战术"}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <label className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] cursor-pointer select-none px-0.5">
          <span>自动绕开墙体走位</span>
          <input
            data-testid="toggle-autonav"
            type="checkbox"
            checked={autoNav}
            onChange={(e) => setAutoNav(e.target.checked)}
            className="accent-[#38BDF8]"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] cursor-pointer select-none px-0.5">
          <span>走位转弯自动平滑</span>
          <input
            data-testid="toggle-smooth-paths"
            type="checkbox"
            checked={smoothPaths}
            onChange={(e) => setSmoothPaths(e.target.checked)}
            className="accent-[#F0B232]"
          />
        </label>
        <button
          data-testid="recalibrate-timings-btn"
          onClick={recalibrateStratTimings}
          className="mt-0.5 h-6 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[#38BDF8] flex items-center justify-center gap-1"
          title="按正常跑动速度自动对齐各队员到达时间"
        >
          <Clock className="w-3 h-3" /> 按真实跑速一键校准时间
        </button>
      </section>

      {/* Multi-select batch action card */}
      {selectedIds.length > 1 && (
        <section className="p-2 rounded border border-[#4DA6FF]/50 bg-[#4DA6FF]/10 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#93C5FD]">
            已框选 {selectedIds.length} 项对象
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={duplicateSelected}
              className="px-2 py-1 rounded bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] flex items-center gap-1"
              title="批量复制 (Ctrl+D)"
            >
              <Copy className="w-3 h-3" /> 复制
            </button>
            <button
              onClick={batchDeleteSelected}
              className="px-2 py-1 rounded bg-[var(--danger-dim)] text-[var(--danger)] hover:opacity-90 text-[11px] flex items-center gap-1"
              title="批量删除 (Del)"
            >
              <Trash2 className="w-3 h-3" /> 删除
            </button>
          </div>
        </section>
      )}

      {/* Tactical Phases Breakdown */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            战术阶段 ({strat.phases.length})
          </h3>
          <button
            data-testid="inspector-add-phase"
            onClick={() => {
              const lastEnd = strat.phases.length
                ? Math.max(...strat.phases.map((p) => p.end))
                : Math.round(currentTime);
              const sT = lastEnd;
              const eT = sT + 6;
              updateActiveStrat((prev) => ({
                ...prev,
                duration: Math.max(prev.duration, eT),
                phases: [
                  ...prev.phases,
                  {
                    id: `ph-${Date.now()}`,
                    title: `阶段 ${prev.phases.length + 1}`,
                    start: sT,
                    end: eT,
                    note: '编辑该阶段的站位同步与道具配合要点...',
                  },
                ],
              }));
              setStratCurrentTime(sT);
            }}
            className="px-1.5 py-0.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] text-[11px] flex items-center gap-1"
            title="在当前时间新增战术阶段"
          >
            <Plus className="w-3 h-3" /> 新增阶段
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          {strat.phases.map((ph) => {
            const active = currentTime >= ph.start && currentTime <= ph.end;
            const looping = loopPhaseId === ph.id;
            return (
              <div
                key={ph.id}
                onClick={() => setStratCurrentTime(ph.start)}
                className={`p-2 rounded border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F0B232]/12 border-[#F0B232]/60'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <input
                    value={ph.title}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      updateActiveStrat(
                        (prev) => ({
                          ...prev,
                          phases: prev.phases.map((x) =>
                            x.id === ph.id ? { ...x, title: e.target.value } : x
                          ),
                        }),
                        false
                      )
                    }
                    className="text-xs font-semibold bg-transparent outline-none flex-1 min-w-0 truncate"
                  />
                  <span className="font-mono-num text-[10px] text-[var(--text-muted)] shrink-0">
                    {ph.start}s–{ph.end}s
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setLoopPhaseId(looping ? null : ph.id);
                      setStratCurrentTime(ph.start);
                    }}
                    className={`p-0.5 rounded ${
                      looping
                        ? 'text-[#F0B232] bg-[#F0B232]/20'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                    title="循环播放该阶段"
                  >
                    <Repeat className="w-3 h-3" />
                  </button>
                  {strat.phases.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateActiveStrat((prev) => ({
                          ...prev,
                          phases: prev.phases.filter((x) => x.id !== ph.id),
                        }));
                        if (looping) setLoopPhaseId(null);
                      }}
                      className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--danger)]"
                      title="删除阶段"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={ph.note}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    updateActiveStrat(
                      (prev) => ({
                        ...prev,
                        phases: prev.phases.map((x) =>
                          x.id === ph.id ? { ...x, note: e.target.value } : x
                        ),
                      }),
                      false
                    )
                  }
                  className="mt-1 w-full text-[11px] text-[var(--text-secondary)] bg-transparent outline-none resize-none leading-snug"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Selected Lineup Inspector */}
      {selectedLineup && (
        <section className="pt-3 border-t border-[var(--border-subtle)]" data-testid="lineup-inspector">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#F0B232] flex items-center gap-1.5">
              <GrenadeGlyph type={selectedLineup.type} /> 道具瞄点卡
            </h3>
            <button
              onClick={() => {
                updateActiveStrat((prev) => ({
                  ...prev,
                  lineups: prev.lineups.filter((l) => l.id !== selectedLineup.id),
                }));
                setSelectedLineupId(null);
              }}
              className="p-1 rounded hover:bg-[var(--danger-dim)] text-[var(--danger)]"
              title="删除此道具点位"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <input
              data-testid="lineup-title-input"
              value={selectedLineup.title}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    lineups: prev.lineups.map((l) =>
                      l.id === selectedLineup.id ? { ...l, title: e.target.value } : l
                    ),
                  }),
                  false
                )
              }
              className="h-7 px-2 rounded border text-xs font-semibold bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
            />

            <select
              data-testid="lineup-throw-select"
              value={selectedLineup.throwType}
              onChange={(e) =>
                updateActiveStrat((prev) => ({
                  ...prev,
                  lineups: prev.lineups.map((l) =>
                    l.id === selectedLineup.id
                      ? { ...l, throwType: e.target.value as ThrowTechnique }
                      : l
                  ),
                }))
              }
              className="h-7 px-2 rounded border text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
            >
              {Object.entries(THROW_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>

            <textarea
              data-testid="lineup-note-input"
              rows={3}
              value={selectedLineup.note}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    lineups: prev.lineups.map((l) =>
                      l.id === selectedLineup.id ? { ...l, note: e.target.value } : l
                    ),
                  }),
                  false
                )
              }
              className="p-2 rounded border text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none resize-none leading-relaxed"
              placeholder="输入站位参照物与准星瞄点说明..."
            />

            <input
              value={selectedLineup.imageUrl?.startsWith('data:') ? '' : selectedLineup.imageUrl || ''}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    lineups: prev.lineups.map((l) =>
                      l.id === selectedLineup.id ? { ...l, imageUrl: e.target.value.trim() || undefined } : l
                    ),
                  }),
                  false
                )
              }
              placeholder="可选：粘贴瞄点图片 URL..."
              className="h-7 px-2 rounded border text-[11px] bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
            />

            {/* Aiming image preview or upload */}
            {selectedLineup.imageUrl ? (
              <div className="relative group rounded overflow-hidden border border-[var(--border-default)]">
                <img
                  src={selectedLineup.imageUrl}
                  alt={selectedLineup.title}
                  onClick={() => onZoomImage(selectedLineup.imageUrl!, selectedLineup.title)}
                  className="w-full h-28 object-cover cursor-zoom-in"
                />
              </div>
            ) : null}

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => fileRef.current?.click()}
                className="flex-1 h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs flex items-center justify-center gap-1"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {selectedLineup.imageUrl ? '更换瞄点图' : '上传本地截图'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImageUpload(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </section>
      )}

      {/* Actor Roster & Keyframes */}
      <section className="pt-3 border-t border-[var(--border-subtle)]">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            队员 ({strat.actors.length})
          </h3>
          <div className="flex items-center gap-1">
            <button
              data-testid="add-actor-t"
              disabled={strat.actors.filter(a => a.side === 'T').length >= 5}
              onClick={() => addStratActor('T')}
              className="px-1.5 py-0.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[10px] font-bold text-[#F0B232]"
              title="新增一名 T 队员"
            >
              + T
            </button>
            <button
              data-testid="add-actor-ct"
              disabled={strat.actors.filter(a => a.side === 'CT').length >= 5}
              onClick={() => addStratActor('CT')}
              className="px-1.5 py-0.5 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[10px] font-bold text-[#4DA6FF]"
              title="新增一名 CT 队员"
            >
              + CT
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {strat.actors.map((a) => {
            const active = a.id === selectedActorId;
            return (
              <button
                key={a.id}
                onClick={() => setSelectedActorId(a.id)}
                className={`px-2 py-1.5 rounded border text-left flex items-center justify-between text-xs ${
                  active
                    ? 'bg-[var(--bg-active)] border-[var(--border-strong)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <span
                    className="w-4 h-4 rounded-xs font-mono-num text-[10px] font-bold flex items-center justify-center text-[#0B0E13]"
                    style={{ backgroundColor: a.side === 'CT' ? 'var(--ct)' : 'var(--t)' }}
                  >
                    {a.slot}
                  </span>
                  <span className="font-medium truncate">{a.label}</span>
                </span>
                <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
                  {a.keyframes.length} KF
                </span>
              </button>
            );
          })}
        </div>

        {selectedActor && (
          <div className="mt-2 p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <input
                value={selectedActor.label}
                onChange={(e) =>
                  updateActiveStrat(
                    (prev) => ({
                      ...prev,
                      actors: prev.actors.map((a) =>
                        a.id === selectedActor.id ? { ...a, label: e.target.value } : a
                      ),
                    }),
                    false
                  )
                }
                className="h-6 px-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-panel)] text-xs font-semibold flex-1 min-w-0 outline-none"
              />
              <button
                onClick={() =>
                  updateActiveStrat((prev) => ({
                    ...prev,
                    actors: prev.actors.map((a) =>
                      a.id === selectedActor.id ? { ...a, side: a.side === 'CT' ? 'T' : 'CT' } : a
                    ),
                  }))
                }
                className={`h-6 px-2 rounded font-mono-num text-[10px] font-bold ${
                  selectedActor.side === 'CT'
                    ? 'bg-[var(--ct-dim)] text-[var(--ct)]'
                    : 'bg-[var(--t-dim)] text-[var(--t)]'
                }`}
                title="切换 CT / T 阵营"
              >
                {selectedActor.side}
              </button>
              <button
                onClick={() =>
                  updateActiveStrat((prev) => ({
                    ...prev,
                    actors: prev.actors.map((a) =>
                      a.id === selectedActor.id ? { ...a, slot: (a.slot % 5) + 1 } : a
                    ),
                  }))
                }
                className="h-6 px-1.5 rounded border border-[var(--border-default)] font-mono-num text-[10px]"
                title="切换 1–5 编号"
              >
                #{selectedActor.slot}
              </button>
              {strat.actors.length > 1 && (
                <button
                  onClick={() => removeStratActor(selectedActor.id)}
                  className="h-6 px-1.5 rounded border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-dim)]"
                  title="移除此队员"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            <div>
              <div className="text-[11px] font-semibold mb-1 flex items-center justify-between">
                <span>关键帧</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      updateActiveStrat((prev) => {
                        let maxDur = prev.duration;
                        const actors = prev.actors.map((a) => {
                          if (a.id !== selectedActor.id || !a.keyframes.length) return a;
                          const last = a.keyframes[a.keyframes.length - 1];
                          const nextT = Math.round((last.t + 2) * 10) / 10;
                          maxDur = Math.max(maxDur, nextT);
                          return {
                            ...a,
                            keyframes: [...a.keyframes, { ...last, t: nextT }],
                          };
                        });
                        return { ...prev, duration: maxDur, actors };
                      })
                    }
                    className="text-[10px] text-[#38BDF8] hover:underline font-medium"
                    title="在终点追加 2 秒原地架枪停留关键帧"
                  >
                    +2s 架枪
                  </button>
                  <button
                    onClick={() =>
                      updateActiveStrat((prev) => ({
                        ...prev,
                        actors: prev.actors.map((a) => {
                          if (a.id !== selectedActor.id) return a;
                          const curT = Math.round(currentTime * 10) / 10;
                          const kfs = a.keyframes.map((k) =>
                            Math.abs(k.t - curT) < 0.35 ? { ...k, yaw: undefined } : k
                          );
                          return { ...a, keyframes: kfs };
                        }),
                      }))
                    }
                    className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-0.5"
                    title="重置当前关键帧朝向为自动沿路径朝前"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> 自动朝向
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {selectedActor.keyframes.map((kf, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center rounded-xs border border-[var(--border-default)] bg-[var(--bg-panel)]"
                  >
                    <button
                      onClick={() => setStratCurrentTime(kf.t)}
                      className="px-1.5 py-0.5 font-mono-num text-[10px] hover:bg-[var(--bg-hover)]"
                    >
                      {kf.t.toFixed(1)}s
                    </button>
                    {selectedActor.keyframes.length > 1 && (
                      <button
                        onClick={() =>
                          updateActiveStrat((prev) => ({
                            ...prev,
                            actors: prev.actors.map((a) =>
                              a.id === selectedActor.id
                                ? { ...a, keyframes: a.keyframes.filter((_, i) => i !== idx) }
                                : a
                            ),
                          }))
                        }
                        className="px-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                        title="删除关键帧"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Lineups quick list */}
      <section className="pt-3 border-t border-[var(--border-subtle)]">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
          道具点位库 ({strat.lineups.length})
        </h3>
        <div className="flex flex-col gap-1">
          {strat.lineups.map((l) => (
            <button
              key={l.id}
              onClick={() => setSelectedLineupId(l.id)}
              className={`px-2 py-1.5 rounded border text-left flex items-center gap-2 text-xs ${
                selectedLineupId === l.id
                  ? 'bg-[#F0B232]/15 border-[#F0B232]/60 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <GrenadeGlyph type={l.type} className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{l.title}</span>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
};
