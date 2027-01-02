import { copyBoard, BoardDelete } from './BoardLibrary';
import React, { useRef, useState } from 'react';
import { Clock, Copy, Crosshair, ImagePlus, Plus, Repeat, RotateCcw, Trash2, X } from 'lucide-react';
import { BUILTIN_STRAT_IDS, useStudioStore } from '../store/useStudioStore';
import type { GrenadeType } from '../types/replay';
import type { StratDocument, ThrowTechnique, WaypointAction } from '../types/strat';
import {
  LOADOUT_PRESETS,
  PRIMARY_WEAPON_OPTIONS,
  SECONDARY_WEAPON_OPTIONS,
  canAddUtilityToList,
} from '../engine/stratChoreography';
import { Cs2Icon, GrenadeGlyph, resolveCs2WeaponIconKey } from './icons/CsIcons';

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
  const selectedWaypointIdx = useStudioStore((s) => s.selectedWaypointIdx);
  const setSelectedWaypointIdx = useStudioStore((s) => s.setSelectedWaypointIdx);
  const selectedUtilityId = useStudioStore((s) => s.selectedUtilityId);
  const setSelectedUtilityId = useStudioStore((s) => s.setSelectedUtilityId);
  const selectedLineupId = useStudioStore((s) => s.selectedLineupId);
  const setSelectedLineupId = useStudioStore((s) => s.setSelectedLineupId);
  const selectedDrawingId = useStudioStore((s) => s.selectedDrawingId);
  const selectedIds = useStudioStore((s) => s.selectedIds);
  const setStratTool = useStudioStore((s) => s.setStratTool);
  const syncUtilityToLineup = useStudioStore((s) => s.syncUtilityToLineup);
  const convertLineupToUtility = useStudioStore((s) => s.convertLineupToUtility);
  const deleteSelectedWaypoint = useStudioStore((s) => s.deleteSelectedWaypoint);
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
  const assignUtilityThrower = useStudioStore((s) => s.assignUtilityThrower);
  const routeThrowerToUtility = useStudioStore((s) => s.routeThrowerToUtility);
  const setActorWaypointHold = useStudioStore((s) => s.setActorWaypointHold);
  const retimeActorWaypoint = useStudioStore((s) => s.retimeActorWaypoint);
  const toggleActorWaypointWalk = useStudioStore((s) => s.toggleActorWaypointWalk);
  const updateActorLoadout = useStudioStore((s) => s.updateActorLoadout);
  const applyActorLoadoutPreset = useStudioStore((s) => s.applyActorLoadoutPreset);
  const isCustomStrat = !BUILTIN_STRAT_IDS.has(strat.id);

  const utilFileRef = useRef<HTMLInputElement>(null);
  const selectedActor = strat.actors.find((a) => a.id === selectedActorId);
  const selectedUtility = strat.utilities.find((u) => u.id === selectedUtilityId);
  const selectedLineup = strat.lineups.find((l) => l.id === selectedLineupId);
  const selectedDrawing = strat.drawings.find((d) => d.id === selectedDrawingId);
  const activeWpIdx =
    selectedActor &&
    selectedWaypointIdx !== null &&
    selectedWaypointIdx >= 0 &&
    selectedWaypointIdx < selectedActor.keyframes.length
      ? selectedWaypointIdx
      : null;
  const activeWp = selectedActor && activeWpIdx !== null ? selectedActor.keyframes[activeWpIdx] : null;

  const handleUtilityImageUpload = (file: File) => {
    if (!selectedUtility) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      updateActiveStrat((prev) => ({
        ...prev,
        utilities: prev.utilities.map((u) =>
          u.id === selectedUtility.id ? { ...u, imageUrl: dataUrl } : u
        ),
      }));
    };
    reader.readAsDataURL(file);
  };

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
          : 'w-full h-full min-w-0 flex-1'
      } flex flex-col overflow-y-auto tactical-scroll p-2.5 gap-3`}
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-default)',
        containerType: 'inline-size',
        containerName: 'inspector',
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

      {/* Selected Utility & Aim-Point Inspector */}
      {selectedUtility && (
        <section className="pt-3 border-t border-[var(--border-subtle)]" data-testid="utility-inspector">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--work-ink)' }}>
              <GrenadeGlyph type={selectedUtility.type} /> 投掷道具与瞄点
            </h3>
            <button
              data-testid="utility-delete-btn"
              onClick={() => {
                updateActiveStrat((prev) => ({
                  ...prev,
                  utilities: prev.utilities.filter((u) => u.id !== selectedUtility.id),
                }));
                setSelectedUtilityId(null);
              }}
              className="p-1 rounded hover:bg-[var(--danger-dim)] text-[var(--danger)]"
              title="删除此动画道具"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <input
              data-testid="utility-title-input"
              value={selectedUtility.label}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    utilities: prev.utilities.map((u) =>
                      u.id === selectedUtility.id ? { ...u, label: e.target.value } : u
                    ),
                  }),
                  false
                )
              }
              className="h-7 px-2 rounded border text-xs font-semibold bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
              placeholder="道具名称..."
            />

            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={selectedUtility.type}
                onChange={(e) =>
                  updateActiveStrat((prev) => ({
                    ...prev,
                    utilities: prev.utilities.map((u) =>
                      u.id === selectedUtility.id ? { ...u, type: e.target.value as GrenadeType } : u
                    ),
                  }))
                }
                className="h-7 px-1.5 rounded border text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
              >
                <option value="smoke">烟雾弹 (Smoke)</option>
                <option value="molotov">燃烧瓶 (Molotov)</option>
                <option value="flash">闪光弹 (Flash)</option>
                <option value="he">高爆手雷 (HE)</option>
              </select>
              <select
                data-testid="utility-thrower-select"
                value={selectedUtility.actorId}
                onChange={(e) => assignUtilityThrower(selectedUtility.id, e.target.value, false)}
                className="h-7 px-1.5 rounded border text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
              >
                <option value="">独立道具 (不绑定队员)</option>
                {strat.actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.side}#{a.slot} {a.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              data-testid="inspector-autoroute-thrower-btn"
              disabled={!selectedUtility.actorId}
              onClick={() => routeThrowerToUtility(selectedUtility.id)}
              className="h-7 px-2 rounded border text-[11px] font-semibold disabled:opacity-40 hover:brightness-95"
              style={{
                borderColor: 'var(--ae-hold)',
                backgroundColor: 'var(--ae-hold-dim)',
                color: 'var(--ae-hold)',
              }}
              title="自动为该队员添加跑至投掷站位、瞄准落点并驻留投掷的关键帧"
            >
              让该队员自动跑位至此投掷点并对齐时机
            </button>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span>出手时机 (s)</span>
                <button
                  type="button"
                  onClick={() => {
                    const t = Math.round(currentTime * 10) / 10;
                    updateActiveStrat((prev) => ({
                      ...prev,
                      utilities: prev.utilities.map((u) =>
                        u.id === selectedUtility.id ? { ...u, tThrow: t } : u
                      ),
                    }));
                  }}
                  style={{ color: 'var(--ct)' }}
                  className="hover:underline font-medium"
                >
                  设为当前帧 ({currentTime.toFixed(1)}s)
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextT = Math.max(0, Math.round((selectedUtility.tThrow - 0.5) * 10) / 10);
                    updateActiveStrat((prev) => ({
                      ...prev,
                      utilities: prev.utilities.map((u) =>
                        u.id === selectedUtility.id ? { ...u, tThrow: nextT } : u
                      ),
                    }));
                    setStratCurrentTime(nextT);
                  }}
                  className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] font-mono-num"
                >
                  -0.5s
                </button>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={strat.duration}
                  value={selectedUtility.tThrow}
                  onChange={(e) => {
                    const nextT = Math.max(0, Math.min(strat.duration, Number(e.target.value) || 0));
                    updateActiveStrat((prev) => ({
                      ...prev,
                      utilities: prev.utilities.map((u) =>
                        u.id === selectedUtility.id ? { ...u, tThrow: nextT } : u
                      ),
                    }));
                  }}
                  className="h-7 px-2 flex-1 min-w-0 rounded border font-mono-num text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none text-center"
                />
                <button
                  type="button"
                  onClick={() => {
                    const nextT = Math.min(strat.duration, Math.round((selectedUtility.tThrow + 0.5) * 10) / 10);
                    updateActiveStrat((prev) => ({
                      ...prev,
                      utilities: prev.utilities.map((u) =>
                        u.id === selectedUtility.id ? { ...u, tThrow: nextT } : u
                      ),
                    }));
                    setStratCurrentTime(nextT);
                  }}
                  className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] font-mono-num"
                >
                  +0.5s
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <label className="flex flex-col gap-0.5 text-[var(--text-muted)]">
                飞行耗时 (s)
                <input
                  type="number"
                  step={0.1}
                  min={0.2}
                  max={8}
                  value={selectedUtility.flightSec}
                  onChange={(e) =>
                    updateActiveStrat((prev) => ({
                      ...prev,
                      utilities: prev.utilities.map((u) =>
                        u.id === selectedUtility.id
                          ? { ...u, flightSec: Math.max(0.2, Number(e.target.value) || 0.2) }
                          : u
                      ),
                    }))
                  }
                  className="h-6 px-1.5 rounded border font-mono-num text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--text-primary)] outline-none"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[var(--text-muted)]">
                持续时间 (s)
                <input
                  type="number"
                  step={0.5}
                  min={0.3}
                  max={30}
                  value={selectedUtility.durationSec}
                  onChange={(e) =>
                    updateActiveStrat((prev) => ({
                      ...prev,
                      utilities: prev.utilities.map((u) =>
                        u.id === selectedUtility.id
                          ? { ...u, durationSec: Math.max(0.3, Number(e.target.value) || 0.3) }
                          : u
                      ),
                    }))
                  }
                  className="h-6 px-1.5 rounded border font-mono-num text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] text-[var(--text-primary)] outline-none"
                />
              </label>
            </div>

            <select
              data-testid="utility-throw-select"
              value={selectedUtility.throwType || 'jumpthrow'}
              onChange={(e) =>
                updateActiveStrat((prev) => ({
                  ...prev,
                  utilities: prev.utilities.map((u) =>
                    u.id === selectedUtility.id
                      ? { ...u, throwType: e.target.value as ThrowTechnique }
                      : u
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
              data-testid="utility-note-input"
              rows={3}
              value={selectedUtility.note || ''}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    utilities: prev.utilities.map((u) =>
                      u.id === selectedUtility.id ? { ...u, note: e.target.value } : u
                    ),
                  }),
                  false
                )
              }
              className="p-2 rounded border text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none resize-none leading-relaxed"
              placeholder="输入站位参照物与准星瞄点说明..."
            />

            <input
              value={selectedUtility.imageUrl?.startsWith('data:') ? '' : selectedUtility.imageUrl || ''}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    utilities: prev.utilities.map((u) =>
                      u.id === selectedUtility.id
                        ? { ...u, imageUrl: e.target.value.trim() || undefined }
                        : u
                    ),
                  }),
                  false
                )
              }
              placeholder="可选：粘贴瞄点图片 URL..."
              className="h-7 px-2 rounded border text-[11px] bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
            />

            {selectedUtility.imageUrl ? (
              <div className="relative rounded overflow-hidden border border-[var(--border-default)]">
                <img
                  src={selectedUtility.imageUrl}
                  alt={selectedUtility.label}
                  onClick={() => onZoomImage(selectedUtility.imageUrl!, selectedUtility.label)}
                  className="w-full h-28 object-cover cursor-zoom-in"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateActiveStrat((prev) => ({
                      ...prev,
                      utilities: prev.utilities.map((u) =>
                        u.id === selectedUtility.id ? { ...u, imageUrl: undefined } : u
                      ),
                    }))
                  }
                  className="absolute top-1 right-1 p-1 rounded bg-black/70 text-white hover:bg-black"
                  title="移除瞄点截图"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : null}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => utilFileRef.current?.click()}
                className="flex-1 h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs flex items-center justify-center gap-1"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {selectedUtility.imageUrl ? '更换瞄点图' : '上传瞄点图'}
              </button>
              <input
                ref={utilFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUtilityImageUpload(f);
                  e.target.value = '';
                }}
              />
            </div>

            <button
              type="button"
              data-testid="sync-utility-to-lineup"
              onClick={() => syncUtilityToLineup(selectedUtility.id)}
              style={{
                backgroundColor: 'var(--work-soft)',
                borderColor: 'var(--work-ring)',
                color: 'var(--work-ink)',
              }}
              className="h-7 px-2 rounded border text-[11px] font-semibold flex items-center justify-center gap-1 hover:brightness-95"
            >
              <Crosshair className="w-3.5 h-3.5" /> 同步至永久瞄点点位库
            </button>
          </div>
        </section>
      )}

      {/* Selected Drawing Inspector */}
      {selectedDrawing && (
        <section className="pt-3 border-t border-[var(--border-subtle)]" data-testid="drawing-inspector">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              标注 ({selectedDrawing.kind})
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={duplicateSelected}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                title="复制标注"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={batchDeleteSelected}
                className="p-1 rounded hover:bg-[var(--danger-dim)] text-[var(--danger)]"
                title="删除标注"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-1.5 mb-2">
            {['#F0B232', '#4DA6FF', '#E5484D', '#30A46C', '#E2E8F0'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() =>
                  updateActiveStrat((prev) => ({
                    ...prev,
                    drawings: prev.drawings.map((d) =>
                      d.id === selectedDrawing.id ? { ...d, color: c } : d
                    ),
                  }))
                }
                className={`w-5 h-5 rounded-full border-2 ${
                  selectedDrawing.color === c ? 'border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
                title={c}
              />
            ))}
          </div>
          {selectedDrawing.kind === 'text' && (
            <input
              value={selectedDrawing.text}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    drawings: prev.drawings.map((d) =>
                      d.id === selectedDrawing.id && d.kind === 'text'
                        ? { ...d, text: e.target.value }
                        : d
                    ),
                  }),
                  false
                )
              }
              className="w-full h-7 px-2 rounded border text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
              placeholder="文字内容..."
            />
          )}
          {selectedDrawing.kind === 'zone' && (
            <input
              value={selectedDrawing.label || ''}
              onChange={(e) =>
                updateActiveStrat(
                  (prev) => ({
                    ...prev,
                    drawings: prev.drawings.map((d) =>
                      d.id === selectedDrawing.id && d.kind === 'zone'
                        ? { ...d, label: e.target.value || undefined }
                        : d
                    ),
                  }),
                  false
                )
              }
              className="w-full h-7 px-2 rounded border text-xs bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
              placeholder="可选：区域名称..."
            />
          )}
        </section>
      )}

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
              <button
                type="button"
                data-testid="convert-lineup-to-utility"
                onClick={() => convertLineupToUtility(selectedLineup.id)}
                style={{
                  backgroundColor: 'var(--ct-dim)',
                  borderColor: 'color-mix(in srgb, var(--ct) 45%, transparent)',
                  color: 'var(--ct)',
                }}
                className="h-7 px-2 rounded border text-[11px] font-semibold hover:brightness-95"
                title="在当前时间轴位置生成可播放的动画投掷道具"
              >
                + 动画投掷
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
                <span className="flex items-center gap-1.5 truncate min-w-0">
                  <span
                    className="w-4 h-4 rounded-xs font-mono-num text-[10px] font-bold flex items-center justify-center text-[#0B0E13] shrink-0"
                    style={{ backgroundColor: a.side === 'CT' ? 'var(--ct)' : 'var(--t)' }}
                  >
                    {a.slot}
                  </span>
                  <span className="font-medium truncate">{a.label}</span>
                  {(a.loadout?.primary || a.loadout?.secondary) && (
                    <Cs2Icon
                      name={resolveCs2WeaponIconKey(a.loadout?.primary || a.loadout?.secondary)}
                      className="h-2.5 text-[var(--text-muted)]"
                    />
                  )}
                  {a.loadout?.hasC4 && (
                    <span className="px-1 rounded-xs bg-[#EF4444]/20 text-[#F87171] font-mono-num text-[9px] font-bold shrink-0">
                      C4
                    </span>
                  )}
                  {a.loadout?.hasKit && (
                    <span className="px-1 rounded-xs bg-[#38BDF8]/20 text-[#38BDF8] text-[9px] font-bold shrink-0">
                      钳
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {a.loadout?.utilities?.map((g, gi) => (
                    <span
                      key={gi}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          g === 'smoke'
                            ? '#CBD5E1'
                            : g === 'flash'
                              ? '#FACC15'
                              : g === 'he'
                                ? '#F87171'
                                : g === 'decoy'
                                  ? '#A78BFA'
                                  : '#FB923C',
                      }}
                    />
                  ))}
                  <span className="font-mono-num text-[10px] text-[var(--text-muted)] ml-0.5">
                    {a.keyframes.length} KF
                  </span>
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

            {/* Weapon & Utility Loadout Card */}
            <div
              data-testid="actor-loadout-card"
              className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span className="font-bold uppercase tracking-wider">配装与携带道具</span>
                <span className="font-mono-num">
                  {(selectedActor.loadout?.utilities || []).length}/4
                </span>
              </div>
              <div className="inspector-presets grid grid-cols-2 gap-1">
                {LOADOUT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`loadout-preset-${preset.id}`}
                    onClick={() => applyActorLoadoutPreset(selectedActor.id, preset.id)}
                    className="h-6 px-1.5 rounded-xs border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text-secondary)] whitespace-nowrap truncate"
                  >
                    {en ? preset.enLabel : preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                <select
                  data-testid="loadout-primary-select"
                  value={selectedActor.loadout?.primary || ''}
                  onChange={(e) =>
                    updateActorLoadout(selectedActor.id, {
                      primary: e.target.value || undefined,
                    })
                  }
                  className="h-7 px-1.5 w-full min-w-0 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[11px] truncate outline-none"
                >
                  {PRIMARY_WEAPON_OPTIONS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
                <select
                  data-testid="loadout-secondary-select"
                  value={selectedActor.loadout?.secondary || ''}
                  onChange={(e) =>
                    updateActorLoadout(selectedActor.id, {
                      secondary: e.target.value || undefined,
                    })
                  }
                  className="h-7 px-1.5 w-full min-w-0 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[11px] truncate outline-none"
                >
                  {SECONDARY_WEAPON_OPTIONS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['none', 'kevlar', 'helmet'] as const).map((arm) => {
                  const active = (selectedActor.loadout?.armor || 'none') === arm;
                  const lbl = arm === 'none' ? '无甲' : arm === 'kevlar' ? '半甲' : '全甲';
                  return (
                    <button
                      key={arm}
                      type="button"
                      onClick={() => updateActorLoadout(selectedActor.id, { armor: arm })}
                      className="h-6 px-1 rounded-xs border text-[11px] whitespace-nowrap flex items-center justify-center"
                      style={
                        active
                          ? {
                              borderColor: 'var(--ae-hold)',
                              backgroundColor: 'var(--ae-hold-dim)',
                              color: 'var(--ae-hold)',
                              fontWeight: 600,
                            }
                          : {
                              borderColor: 'var(--border-default)',
                              color: 'var(--text-muted)',
                            }
                      }
                    >
                      {lbl}
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="loadout-special-toggle"
                  onClick={() =>
                    updateActorLoadout(
                      selectedActor.id,
                      selectedActor.side === 'T'
                        ? { hasC4: !selectedActor.loadout?.hasC4 }
                        : { hasKit: !selectedActor.loadout?.hasKit }
                    )
                  }
                  title={selectedActor.side === 'T' ? '携带 C4 炸弹' : '携带拆弹器'}
                  className={`h-6 px-1 rounded-xs border text-[11px] font-bold whitespace-nowrap flex items-center justify-center ${
                    selectedActor.side === 'T'
                      ? selectedActor.loadout?.hasC4
                        ? 'border-[#EF4444] bg-[#EF4444]/20 text-[#F87171]'
                        : 'border-[var(--border-default)] text-[var(--text-muted)]'
                      : selectedActor.loadout?.hasKit
                        ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#38BDF8]'
                        : 'border-[var(--border-default)] text-[var(--text-muted)]'
                  }`}
                >
                  {selectedActor.side === 'T' ? 'C4' : '拆弹'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {(selectedActor.loadout?.utilities || []).map((g, gi) => (
                  <button
                    key={`${g}-${gi}`}
                    type="button"
                    onClick={() =>
                      updateActorLoadout(selectedActor.id, {
                        utilities: (selectedActor.loadout?.utilities || []).filter((_, i) => i !== gi),
                      })
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[10px] hover:border-[var(--danger)]"
                    title="点击移除该道具"
                  >
                    <GrenadeGlyph type={g} className="w-3 h-3" />
                    <span className="text-[var(--text-muted)]">×</span>
                  </button>
                ))}
                {(
                  [
                    ['smoke', '烟'],
                    ['flash', '闪'],
                    [selectedActor.side === 'CT' ? 'incendiary' : 'molotov', '火'],
                    ['he', '雷'],
                  ] as [GrenadeType, string][]
                ).map(([gType, gLbl]) => {
                  const allowed = canAddUtilityToList(
                    selectedActor.loadout?.utilities || [],
                    gType
                  );
                  return (
                    <button
                      key={gType}
                      type="button"
                      data-testid={`loadout-add-${gType === 'incendiary' || gType === 'molotov' ? 'fire' : gType}`}
                      disabled={!allowed}
                      onClick={() =>
                        updateActorLoadout(selectedActor.id, {
                          utilities: [...(selectedActor.loadout?.utilities || []), gType],
                        })
                      }
                      className="px-1.5 py-0.5 rounded-xs border border-dashed border-[var(--border-strong)] text-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
                    >
                      +{gLbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <span className="whitespace-nowrap">走位点 ({selectedActor.keyframes.length})</span>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setStratTool('waypoint')}
                    style={{ color: 'var(--work-ink)' }}
                    className="px-1.5 py-0.5 rounded-xs bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[10.5px] hover:bg-[var(--bg-hover)] font-medium whitespace-nowrap"
                    title="切换到走位工具后点击地图追加路线点"
                  >
                    +地图加点
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const idx =
                        activeWpIdx !== null
                          ? activeWpIdx
                          : Math.max(0, selectedActor.keyframes.length - 1);
                      const curHold = selectedActor.keyframes[idx]?.holdSec || 0;
                      setActorWaypointHold(selectedActor.id, idx, curHold + 2, true, 'hold');
                    }}
                    style={{ color: 'var(--ct)' }}
                    className="px-1.5 py-0.5 rounded-xs bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[10.5px] hover:bg-[var(--bg-hover)] font-medium whitespace-nowrap"
                    title="在所选走位点（默认终点）追加 2 秒原地架枪驻留时间"
                  >
                    +2s架枪
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveStrat((prev) => ({
                        ...prev,
                        actors: prev.actors.map((a) => {
                          if (a.id !== selectedActor.id) return a;
                          const targetIdx = activeWpIdx;
                          const curT = Math.round(currentTime * 10) / 10;
                          const kfs = a.keyframes.map((k, i) =>
                            targetIdx !== null
                              ? i === targetIdx
                                ? { ...k, yaw: undefined }
                                : k
                              : Math.abs(k.t - curT) < 0.35
                                ? { ...k, yaw: undefined }
                                : k
                          );
                          return { ...a, keyframes: kfs };
                        }),
                      }))
                    }
                    className="px-1.5 py-0.5 rounded-xs bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-0.5 whitespace-nowrap"
                    title="重置所选走位点朝向为自动沿路径朝前"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> 自动朝向
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {selectedActor.keyframes.map((kf, idx) => {
                  const isWpSel = activeWpIdx === idx;
                  return (
                    <div
                      key={idx}
                      className={`inline-flex items-center rounded-xs border ${
                        isWpSel
                          ? 'border-[#F0B232] bg-[#F0B232]/20'
                          : 'border-[var(--border-default)] bg-[var(--bg-panel)]'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`waypoint-chip-${idx}`}
                        aria-pressed={isWpSel}
                        onClick={() => {
                          setSelectedWaypointIdx(idx);
                          setStratCurrentTime(kf.t);
                        }}
                        className="px-1.5 py-0.5 font-mono-num text-[10px] hover:bg-[var(--bg-hover)]"
                      >
                        #{idx + 1} {kf.t.toFixed(1)}s
                        {(kf.holdSec || 0) > 0 && (
                          <span className="ml-1 font-semibold" style={{ color: 'var(--ae-hold)' }}>
                            (+{kf.holdSec!.toFixed(1)}架)
                          </span>
                        )}
                        {kf.walk && (
                          <span className="ml-0.5 font-semibold" style={{ color: 'var(--ae-walk)' }}>
                            静
                          </span>
                        )}
                      </button>
                      {selectedActor.keyframes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            updateActiveStrat((prev) => ({
                              ...prev,
                              actors: prev.actors.map((a) =>
                                a.id === selectedActor.id
                                  ? { ...a, keyframes: a.keyframes.filter((_, i) => i !== idx) }
                                  : a
                              ),
                            }));
                            if (isWpSel) setSelectedWaypointIdx(null);
                          }}
                          className="px-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                          title="删除走位点"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeWp && activeWpIdx !== null && (
                <div
                  data-testid="waypoint-detail-card"
                  className="mt-2 p-2 rounded border border-[#F0B232]/50 bg-[var(--bg-panel)] flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold" style={{ color: 'var(--work-ink)' }}>
                      走位点 #{activeWpIdx + 1} 详情
                    </span>
                    <button
                      type="button"
                      disabled={selectedActor.keyframes.length <= 1}
                      onClick={deleteSelectedWaypoint}
                      className="text-[10px] text-[var(--danger)] disabled:opacity-35 hover:underline flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" /> 删除此点
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const nextT = Math.max(0, Math.round((activeWp.t - 0.5) * 10) / 10);
                        retimeActorWaypoint(selectedActor.id, activeWpIdx, nextT, true);
                        setStratCurrentTime(nextT);
                      }}
                      className="h-6 px-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono-num text-[10px]"
                    >
                      -0.5s
                    </button>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={strat.duration}
                      value={activeWp.t}
                      onChange={(e) => {
                        const nextT = Math.max(0, Number(e.target.value) || 0);
                        retimeActorWaypoint(selectedActor.id, activeWpIdx, nextT, true);
                        setStratCurrentTime(nextT);
                      }}
                      className="h-6 px-1 flex-1 min-w-0 rounded border font-mono-num text-[11px] text-center bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextT = Math.round((activeWp.t + 0.5) * 10) / 10;
                        retimeActorWaypoint(selectedActor.id, activeWpIdx, nextT, true);
                        setStratCurrentTime(nextT);
                      }}
                      className="h-6 px-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono-num text-[10px]"
                    >
                      +0.5s
                    </button>
                  </div>
                  <div className="flex flex-col gap-1 pt-1 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                      <span>驻留 / 架枪时长 (s)</span>
                      <span className="font-mono-num font-semibold" style={{ color: 'var(--ae-hold)' }}>
                        {(activeWp.holdSec || 0).toFixed(1)}s
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {[0, 1.5, 3, 5].map((val) => (
                        <button
                          key={val}
                          type="button"
                          data-testid={`wp-hold-preset-${val}`}
                          onClick={() =>
                            setActorWaypointHold(
                              selectedActor.id,
                              activeWpIdx,
                              val,
                              true,
                              activeWp.action || 'hold'
                            )
                          }
                          className="h-5 rounded-xs border font-mono-num text-[10px]"
                          style={
                            Math.abs((activeWp.holdSec || 0) - val) < 0.05
                              ? {
                                  borderColor: 'var(--ae-hold)',
                                  backgroundColor: 'var(--ae-hold-dim)',
                                  color: 'var(--ae-hold)',
                                  fontWeight: 700,
                                }
                              : {
                                  borderColor: 'var(--border-default)',
                                  color: 'var(--text-muted)',
                                }
                          }
                        >
                          {val}s
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setActorWaypointHold(
                            selectedActor.id,
                            activeWpIdx,
                            Math.max(0, (activeWp.holdSec || 0) - 0.5),
                            true
                          )
                        }
                        className="h-6 px-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono-num text-[10px]"
                      >
                        -0.5
                      </button>
                      <input
                        data-testid="wp-hold-input"
                        type="number"
                        step={0.5}
                        min={0}
                        max={60}
                        value={activeWp.holdSec || 0}
                        onChange={(e) =>
                          setActorWaypointHold(
                            selectedActor.id,
                            activeWpIdx,
                            Math.max(0, Number(e.target.value) || 0),
                            true
                          )
                        }
                        className="h-6 px-1 flex-1 min-w-0 rounded border font-mono-num text-[11px] text-center bg-[var(--bg-elevated)] border-[var(--border-default)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setActorWaypointHold(
                            selectedActor.id,
                            activeWpIdx,
                            (activeWp.holdSec || 0) + 0.5,
                            true
                          )
                        }
                        className="h-6 px-1.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono-num text-[10px]"
                      >
                        +0.5
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <select
                        value={activeWp.action || 'hold'}
                        onChange={(e) =>
                          setActorWaypointHold(
                            selectedActor.id,
                            activeWpIdx,
                            activeWp.holdSec || 1.5,
                            true,
                            e.target.value as WaypointAction
                          )
                        }
                        className="h-6 px-1 flex-1 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[10px] outline-none"
                      >
                        <option value="hold">动作：架枪</option>
                        <option value="throw">动作：投掷</option>
                        <option value="peek">动作：拉枪</option>
                        <option value="plant">动作：下包</option>
                      </select>
                      <button
                        type="button"
                        data-testid="wp-walk-toggle"
                        onClick={() => toggleActorWaypointWalk(selectedActor.id, activeWpIdx)}
                        className="h-6 px-2 rounded border text-[10px] font-medium"
                        style={
                          activeWp.walk
                            ? {
                                borderColor: 'var(--ae-walk)',
                                backgroundColor: 'var(--ae-walk-dim)',
                                color: 'var(--ae-walk)',
                                fontWeight: 600,
                              }
                            : {
                                borderColor: 'var(--border-default)',
                                color: 'var(--text-muted)',
                              }
                        }
                      >
                        {activeWp.walk ? '静步中' : '静步进点'}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                    <span>朝向角度 ({activeWp.yaw === undefined ? '自动沿路线' : `${Math.round(activeWp.yaw)}°`})</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveStrat((prev) => ({
                          ...prev,
                          actors: prev.actors.map((a) =>
                            a.id === selectedActor.id
                              ? {
                                  ...a,
                                  keyframes: a.keyframes.map((k, i) =>
                                    i === activeWpIdx ? { ...k, yaw: undefined } : k
                                  ),
                                }
                              : a
                          ),
                        }))
                      }
                      className="text-[#38BDF8] hover:underline"
                    >
                      自动
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {([
                      ['↑', 90],
                      ['→', 0],
                      ['↓', -90],
                      ['←', 180],
                    ] as const).map(([arrow, deg]) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() =>
                          updateActiveStrat((prev) => ({
                            ...prev,
                            actors: prev.actors.map((a) =>
                              a.id === selectedActor.id
                                ? {
                                    ...a,
                                    keyframes: a.keyframes.map((k, i) =>
                                      i === activeWpIdx ? { ...k, yaw: deg } : k
                                    ),
                                  }
                                : a
                            ),
                          }))
                        }
                        className="h-6 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[11px]"
                        title={`设为 ${deg}°`}
                      >
                        {arrow} {deg}°
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Animated Utilities list */}
      <section className="pt-3 border-t border-[var(--border-subtle)]">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
          战术投掷道具 ({strat.utilities.length})
        </h3>
        {!strat.utilities.length ? (
          <p className="text-[11px] text-[var(--text-muted)]">
            使用左侧烟/火/闪/雷工具在地图拖拽即可添加，点击道具可补充瞄点说明与截图。
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {strat.utilities
              .slice()
              .sort((a, b) => a.tThrow - b.tThrow)
              .map((u) => (
                <div
                  key={u.id}
                  className={`px-2 py-1 rounded border flex items-center gap-1.5 text-xs ${
                    selectedUtilityId === u.id
                      ? 'bg-[#F0B232]/15 border-[#F0B232]/60 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`inspector-util-${u.id}`}
                    onClick={() => {
                      setSelectedUtilityId(u.id);
                      setStratCurrentTime(u.tThrow);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5"
                  >
                    <GrenadeGlyph type={u.type} className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono-num text-[10px] text-[var(--text-muted)] shrink-0">
                      {u.tThrow.toFixed(1)}s
                    </span>
                    {(() => {
                      const th = strat.actors.find((a) => a.id === u.actorId);
                      return th ? (
                        <span
                          className="px-1 rounded-xs font-mono-num text-[9px] font-bold text-[#0B0E13] shrink-0"
                          style={{ backgroundColor: th.side === 'CT' ? 'var(--ct)' : 'var(--t)' }}
                          title={`投掷队员: ${th.label}`}
                        >
                          #{th.slot}
                        </span>
                      ) : (
                        <span className="px-1 rounded-xs border border-[var(--border-default)] text-[9px] text-[var(--text-muted)] shrink-0">
                          独立
                        </span>
                      );
                    })()}
                    <span className="truncate">{u.label}</span>
                    {(u.note || u.imageUrl) && (
                      <span className="text-[10px] font-semibold shrink-0" style={{ color: 'var(--work-ink)' }} title="已附瞄点说明">
                        瞄点
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateActiveStrat((prev) => ({
                        ...prev,
                        utilities: prev.utilities.filter((item) => item.id !== u.id),
                      }));
                      if (selectedUtilityId === u.id) setSelectedUtilityId(null);
                    }}
                    className="p-0.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
                    title="删除道具"
                  >
                    ×
                  </button>
                </div>
              ))}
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
