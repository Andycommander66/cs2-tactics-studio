import { useEffect, useMemo, useRef, useState } from 'react';
import { CS_MAPS } from '../data/maps';
import { scoutRounds } from '../engine/scoutRounds';
import type { ReplayDemo } from '../types/replay';
import { ReplayPlayer } from '../vendor/cs-scout/replay';

export default function Scout({ demo, en, close }: { demo: ReplayDemo; en: boolean; close: () => void }) {
  const tracks = useMemo(() => scoutRounds(demo), [demo]);
  const [side, setSide] = useState('CT');
  const [preferredKind, setKind] = useState('Buy');
  const available = (type: string) => tracks.some(t => t.side === side && t.rtype === type);
  const kind = available(preferredKind) ? preferredKind : available('Buy') ? 'Buy' : 'Pistol';
  const [solo, setSolo] = useState('');
  const [excluded, setExcluded] = useState<number[]>([]);
  const [utility, setUtility] = useState('all');
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const clock = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const engine = useRef<ReplayPlayer | null>(null);
  const map = CS_MAPS[demo.meta.map];
  const eligible = useMemo(() => tracks.filter(t => t.side === side && t.rtype === kind), [tracks, side, kind]);
  const roster = useMemo(() => [...new Map(eligible.map(t => [t.playerKey, t])).values()], [eligible]);
  const rounds = useMemo(() => [...new Set(eligible.filter(t => !solo || solo === t.playerKey).map(t => t.round_id))], [eligible, solo]);
  const summary = useMemo(() => {
    const selected = eligible.filter(t => (!solo || solo === t.playerKey) && !excluded.includes(t.round_id));
    const kills = selected.reduce((total, t) => total + t.kills, 0);
    const deaths = selected.filter(t => t.death_t !== null).length;
    const awp = selected.filter(t => t.awp).length;
    return { kills, deaths, awp, total: selected.length };
  }, [eligible, solo, excluded]);
  const end = useMemo(() => {
    const active = demo.rounds.filter(r => rounds.includes(r.number) && !excluded.includes(r.number));
    return Math.min(115, Math.max(1, ...active.map(r => (r.endTick - r.freezeEndTick) / demo.meta.tickRate)));
  }, [demo, rounds, excluded]);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    const player = new ReplayPlayer(canvas.current!, {
      transform: map, radar: map.officialRadar, size: map.size,
      onReady: () => player.drawAt(clock.current),
    });
    engine.current = player;
    return () => { player.destroy(); engine.current = null; };
  }, [map]);
  useEffect(() => {
    const player = engine.current!;
    player.allRounds = eligible.filter(t => (!solo || solo === t.playerKey) && !excluded.includes(t.round_id));
    player.setFilter(side, kind);
    player.setGrenadeFilter(utility);
    if (clock.current > end) {
      clock.current = 0;
      setTime(0);
    }
    player.drawAt(clock.current);
  }, [eligible, side, kind, solo, excluded, utility, end]);
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now(), ui = prev, raf = 0;
    function frame(now: number) {
      clock.current = (clock.current + Math.min(100, now - prev) * speed / 1000) % end;
      prev = now;
      engine.current?.drawAt(clock.current);
      if (now - ui >= 60) { setTime(clock.current); ui = now; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, end]);

  const reset = () => { setSolo(''); setExcluded([]); };
  const ctl = 'px-2 py-1.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-default)] hover:border-amber-400';
  return (
    <dialog ref={dialog} onCancel={close} onKeyDown={e => e.stopPropagation()}
      data-testid="scout" className="m-auto whitespace-normal w-[min(960px,96vw)] max-h-[94dvh] overflow-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-panel)] text-[var(--text-primary)] backdrop:bg-black/70 p-3 text-xs">
      <header className="flex justify-between items-center mb-3">
        <strong className="text-sm">CS-Scout · {map.name} / {en ? 'Round comparison' : '多回合对照'}</strong>
        <button className={ctl} onClick={close}>{en ? 'Close' : '关闭'} ×</button>
      </header>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <canvas ref={canvas} className="w-full max-h-[65dvh] bg-black object-contain aspect-square rounded" />
          <div className="flex items-center gap-2 mt-2">
            <button className={ctl} aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? 'Ⅱ' : '▶'}</button>
            <input className="flex-1 min-w-0 accent-amber-400" type="range" aria-label="Time" value={time} max={end} step={0.05}
              onChange={e => { clock.current = Number(e.target.value); setTime(clock.current); engine.current?.drawAt(clock.current); }} />
            <span className="tabular-nums">{time.toFixed(1)}s</span>
            <select className={ctl} value={speed} aria-label="Speed" onChange={e => setSpeed(+e.target.value)}>
              {[0.5, 1, 2, 4].map(v => <option value={v} key={v}>{v}×</option>)}
            </select>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <b className="truncate" title={demo.title}>{demo.title}</b>
          <div className="flex gap-2">
            <select className={ctl} aria-label="Side" value={side} onChange={e => { setSide(e.target.value); reset(); }}>
              <option>CT</option><option>T</option>
            </select>
            <select className={ctl} aria-label="Rounds" value={kind} onChange={e => { setKind(e.target.value); reset(); }}>
              <option value="Buy" disabled={!available('Buy')}>{en ? 'Regular' : '常规局'}</option>
              <option value="Pistol" disabled={!available('Pistol')}>{en ? 'Pistol' : '手枪局'}</option>
            </select>
          </div>
          <select className={ctl} aria-label="Utility" value={utility} onChange={e => setUtility(e.target.value)}>
            <option value="all">{en ? 'All utility' : '全部道具'}</option>
            <option value="utility">{en ? 'Smoke & fire' : '仅烟火'}</option>
            <option value="none">{en ? 'No utility' : '隐藏道具'}</option>
          </select>
          <div className="flex gap-1 flex-wrap">
            {roster.map(t => <button key={t.playerKey} className={ctl} aria-pressed={solo === t.playerKey}
              style={{ opacity: !solo || solo === t.playerKey ? 1 : 0.5 }}
              onClick={() => { setSolo(solo === t.playerKey ? '' : t.playerKey); setExcluded([]); }}>
              <span style={{color:t.color}}>●</span> {t.name}
            </button>)}
          </div>
          <div className="flex gap-1 flex-wrap">
            {rounds.map(n => <button className={ctl} key={n} aria-pressed={!excluded.includes(n)}
              style={{opacity: excluded.includes(n) ? 0.4 : 1}}
              disabled={rounds.length - excluded.length === 1 && !excluded.includes(n)}
              onClick={() => setExcluded(excluded.includes(n) ? excluded.filter(v => v !== n) : [...excluded,n])}>R{n}</button>)}
          </div>
          <div className="flex justify-between gap-2 border-y border-[var(--border-default)] py-2 tabular-nums">
            <span>K / D　{summary.kills} / {summary.deaths}</span>
            <span title={en ? 'Player-rounds with AWP' : '持有过 AWP 的队员回合数占比'}>
              AWP　{summary.total ? Math.round(summary.awp * 100 / summary.total) + '%' : '—'}
            </span>
          </div>
          <button className={ctl} onClick={reset}>{en ? 'Show all players & rounds' : '恢复全部队员和回合'}</button>
          <p className="leading-relaxed text-[var(--text-secondary)]">{en
            ? 'Time starts at freeze end. Select a player to isolate them. Toggle rounds to compare openings. × marks deaths.'
            : '从冻结时间结束开始计时。点击队员单独查看，切换回合对照开局。× 为死亡位置。'}</p>
          <a href="https://github.com/EytleBB/CS-Scout" target="_blank" rel="noreferrer" className="underline">CS-Scout · EytleBB ↗</a>
        </div>
      </div>
    </dialog>
  );
}
