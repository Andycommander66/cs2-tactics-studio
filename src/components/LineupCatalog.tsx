import { RotateCcw, Search, ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { MapId } from '../types/map';
import type { GrenadeType } from '../types/replay';
import type { StratLineup, ThrowTechnique } from '../types/strat';
import { useStudioStore } from '../store/useStudioStore';

type Entry = {
  id: string; from: string; to: string; side: string; movement: string; technique: string;
  pos?: string; xy?: [number, number, number, number];
};

const types: Record<string, [GrenadeType, string]> = {
  smokes: ['smoke', '烟雾弹'], flashbangs: ['flash', '闪光弹'],
  molotovs: ['molotov', '燃烧弹'], grenades: ['he', '手雷'],
};
const labels: Record<string, string> = {
  stationary: '站立', walking: '静步', running: '跑动', crouching: '蹲姿', crouch_walking: '蹲走',
  jumpthrow: '跳投', left_click: '左键', jumpthrow_both: '双键跳投', mouse_both: '双键',
  jumpthrow_right: '右键跳投', jumpthrow_left_w: 'W 跳投', right_click: '右键', jumpthrow_both_w: 'W 双键跳投',
};
const origin = 'https://www.cs2tricks.com/nades/';
const ctl = 'px-2 py-1 border border-[var(--border-default)] bg-[var(--bg-panel)] rounded text-[var(--text-primary)] min-w-0';
let request: Promise<Entry[]> | undefined;
function loadCatalog() {
  return request ??= fetch('./lineups.json').then(r => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }).catch(error => { request = undefined; throw error; });
}

function toLineup(row: Entry, note: string): StratLineup {
  const [, kind, slug] = row.id.split('/');
  const [x, y, u, v] = row.xy!;
  const z = row.pos ? Number(row.pos.split(' ')[3].split(';')[0]) : 0;
  const technique: Record<string, ThrowTechnique> = {
    right_click: 'right_click', mouse_both: 'both_click', jumpthrow_left_w: 'w_jumpthrow',
    jumpthrow_both_w: 'w_jumpthrow', left_click: 'stand',
  };
  return {
    id: 'tricks-' + slug, type: types[kind][0], title: row.from + ' → ' + row.to,
    throwType: technique[row.technique] || (row.movement === 'running' ? 'run_jumpthrow' : 'jumpthrow'),
    from: [x, y, z], to: [u, v, z], note: note + ' · 2D ≈ · ' + origin + row.id,
  };
}

export function LineupCatalog({ mapId, close, readOnly }: { mapId: MapId; close: () => void; readOnly?: boolean }) {
  const en = useStudioStore(s => s.lang === 'en');
  const insert = useStudioStore(s => s.insertProLineup);
  const [data, setData] = useState<Entry[]>([]);
  const [failed, setFailed] = useState(false);
  const [map, setMap] = useState(mapId.slice(3));
  const [kind, setKind] = useState('');
  const [side, setSide] = useState('');
  const [insertable, setInsertable] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(16);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    if (failed) return;
    let active = true;
    loadCatalog().then(rows => { if (active) setData(rows); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [failed]);
  const maps = useMemo(() => Array.from(new Set(data.map(r => r.id.split('/')[0]))), [data]);
  const results = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/);
    return data.filter(r => {
      const [m, k] = r.id.split('/');
      if (insertable && (!r.xy || 'de_' + m !== mapId)) return false;
      if ((map && m !== map) || (kind && k !== kind) || (side && r.side && side !== r.side)) return false;
      const text = [r.from, r.to, r.id, r.technique, r.movement, labels[r.technique],
        labels[r.movement], types[k][1]].join(' ').toLowerCase();
      return terms.every(t => text.includes(t));
    });
  }, [data, query, map, kind, side, insertable, mapId]);
  if (failed) return <button className={ctl} onClick={() => setFailed(false)}>{en ? 'Retry' : '加载失败，重试'}</button>;
  if (!data.length) return <p>CS2Tricks …</p>;
  return (
    <section data-testid="tricks" className="text-xs flex flex-col gap-2" onChange={() => setLimit(16)}>
      <div className="flex justify-between font-semibold"><span>CS2Tricks × NadeKing</span><span>{results.length} / {data.length}</span></div>
      <div className="flex gap-2 items-center">
        <Search size={15} aria-hidden="true" />
        <input style={{flex: 1}} type="search" className={ctl} value={query} onChange={e => setQuery(e.target.value)}
        placeholder={en ? 'From, target, technique…' : '搜索站位、落点或投法…'} />
        <button className={ctl} aria-label={en ? 'Reset filters' : '重置筛选'} onClick={() => {
          setQuery(''); setSide(''); setMap(mapId.slice(3)); setKind(''); setInsertable(false); setLimit(16);
        }}><RotateCcw size={14} /></button>
      </div>
      <div className="grid grid-cols-[1.3fr_1.1fr_1fr] gap-1">
        <select className={ctl} aria-label="Map" value={map} onChange={e => { setMap(e.target.value); setInsertable(false); }}>
          <option value="">{en ? 'All maps' : '全部地图'}</option>
          {maps.map(m => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}
        </select>
        <select className={ctl} aria-label="Type" value={kind} onChange={e => setKind(e.target.value)}>
          <option value="">{en ? 'Type' : '道具'}</option>
          {Object.entries(types).map(([k, [id, name]]) => <option key={k} value={k}>{en ? id : name}</option>)}
        </select>
        <select className={ctl} aria-label="Side" value={side} onChange={e => setSide(e.target.value)}>
          <option value="">{en ? 'Side' : '阵营'}</option><option>CT</option><option>T</option>
        </select>
      </div>
      <label className="flex items-center gap-1.5 cursor-pointer">
        <input type="checkbox" checked={insertable} onChange={e => {
          setInsertable(e.target.checked);
          if (e.target.checked) setMap(mapId.slice(3));
        }} />
        {readOnly ? (en ? 'Mapped routes on this map' : '仅看当前地图有坐标的路线') : (en ? 'Only routes for this board' : '仅看可插入当前战术板的路线')}
      </label>
      <p className="text-[11px] text-[var(--text-secondary)]">{readOnly ? (en ? 'Open an editable board to add routes.' : '切到战术板编排模式即可插入路线。') : en
        ? 'Insert on the matching map. Routes are approximate. Check aim and timing at source.'
        : '当前地图可插入有坐标的路线。轨迹为二维示意，瞄点与时机请核对原教学。'}</p>
      {results.slice(0, limit).map(row => {
        const [m, k] = row.id.split('/');
        const note = [m, row.side || 'CT/T', en ? types[k][0] : types[k][1], en ? row.movement : labels[row.movement],
          en ? row.technique : labels[row.technique]].filter(Boolean).join(' · ');
        return (
          <article key={row.id} data-kind={k} className="p-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <strong>{row.from} → {row.to}</strong>
            <p className="my-1 text-[11px] text-[var(--text-secondary)]">{note.replaceAll('_', ' ')}</p>
            <div className="flex items-center gap-1 flex-wrap text-[11px]">
              {!readOnly && row.xy && 'de_' + m === mapId && <button className={ctl} onClick={() => {
                insert(toLineup(row, note), true); close();
              }}>{en ? '+ Route' : '+ 插入路线'}</button>}
              {row.pos && <button className={ctl} onClick={async () => {
                try { await navigator.clipboard.writeText(row.pos!); setCopied(row.id); }
                catch { window.prompt('setpos', row.pos); }
              }}>{copied === row.id ? '✓' : 'setpos'}</button>}
              <a className="ml-auto text-[var(--text-primary)] underline" href={origin + row.id} target="_blank" rel="noreferrer">
                {en ? 'Guide' : '教学'} <ExternalLink size={11} className="inline" />
              </a>
            </div>
          </article>
        );
      })}
      {!results.length && <p>{en ? 'No matches' : '无匹配道具，请调整筛选条件'}</p>}
      {results.length > limit && <button className={ctl} onClick={() => setLimit(limit + 16)}>{en ? 'More' : '加载更多'}</button>}
    </section>
  );
}
