import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Clapperboard, FileUp, LayoutGrid, MapPin, Swords, Users, Waypoints, X } from 'lucide-react';
import { CS_MAPS, MAP_LIST } from '../data/maps';
import { STATIC_DEMO_CATALOG } from '../data/demoCatalog';
import { worldToRadar } from '../engine/CoordMapper';
import { boardId, deploymentActors, type Deployment } from '../engine/boardSetup';
import { makeReview } from '../engine/roundReview';
import { trainingActors } from '../engine/reviewTracks';
import { useStudioStore } from '../store/useStudioStore';
import type { MapId } from '../types/map';
import type { ReplayDemo, TeamSide } from '../types/replay';
import { fetchDemoAsset, parseDemWithWorker, readGzipJson, validateReplay, validateStratDocument } from '../utils/demoLoader';
import '../styles/board-builder.css';

type Start = 'manual' | 'demo';
interface Props {
  initial: Start;
  onClose: () => void;
}

export default function BoardBuilder({ initial, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const en = useStudioStore(s => s.lang === 'en');
  const demos = useStudioStore(s => s.demos);
  const activeDemo = useStudioStore(s => s.demos.find(d => d.id === s.activeDemoId));
  const selectedRound = useStudioStore(s => s.selectedRoundIdx);
  const [tab, setTab] = useState<Start>(initial);
  const [map, setMap] = useState(() => useStudioStore.getState().mapId);
  const [side, setSide] = useState<TeamSide>(() => {
    const s = useStudioStore.getState();
    return s.mode === 'strat' ? s.strats.find(d => d.id === s.activeStratId)?.side ?? 'T' : 'CT';
  });
  const [setup, setSetup] = useState<Deployment>('spawn');
  const [title, setTitle] = useState('');
  const [loaded, setLoaded] = useState<ReplayDemo>();
  const [loadedFileName, setLoadedFileName] = useState<string>();
  const [index, setIndex] = useState<number>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const demo = loaded ?? activeDemo;
  const roundIdx = index ?? selectedRound;
  const round = demo?.rounds[roundIdx];
  const manual = tab === 'manual';
  const meta = CS_MAPS[!manual && demo ? demo.meta.map : map];
  const tr = (zh: string, english: string) => en ? english : zh;
  const result = useMemo(() => {
    if (manual || !demo || !round || busy || error) return {};
    try {
      return { doc: makeReview(demo, round, { id: 'preview', en, side, anonymize: anonymous }) };
    } catch (e) { return { error: String(e) }; }
  }, [manual, demo, round, busy, error, side, en, anonymous]);
  const doc = result.doc;
  const moments = doc?.review?.moments ?? [];
  const first = moments.find(m => m.kind === 'kill' || m.kind === 'contact');
  const previewTime = Math.max(0, (first?.at ?? 0) - 0.25);
  const actors = manual ? deploymentActors(map, side, setup) : doc ? trainingActors(doc, previewTime, 'both') : [];
  const defaultTitle = manual ? meta.name + ' · ' + side + tr(' 新战术', ' strategy') : doc?.title;
  const disabled = !!busy || (!manual && !doc);

  useEffect(() => {
    const dialog = ref.current!;
    useStudioStore.getState().setIsPlaying(false);
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function read(source: File | string) {
    setError('');
    setBusy(tr('正在读取回合…', 'Reading rounds…'));
    try {
      let data: ReplayDemo;
      if (typeof source === 'string') {
        const existing = demos.find(d => d.id === source);
        if (existing) data = existing;
        else {
          const item = STATIC_DEMO_CATALOG.find(d => d.id === source)!;
          data = { ...await fetchDemoAsset(item.url), id: item.id, title: item.title };
        }
      } else {
        if (source.size > 600 * 1024 * 1024) throw new Error(tr('文件超过 600 MB，请先使用离线转换工具。', 'File exceeds 600 MB. Convert it offline first.'));
        const name = source.name.toLowerCase();
        if (name.endsWith('.dem')) {
          data = await parseDemWithWorker(source, source.name, (percent, stage) => setBusy(percent + '% · ' + stage));
        } else if (name.endsWith('.gz')) data = await readGzipJson<ReplayDemo>(await source.arrayBuffer());
        else data = JSON.parse(await source.text());
      }
      setLoaded(validateReplay(data));
      setLoadedFileName(typeof source === 'string' ? undefined : source.name);
      setIndex(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  }

  async function example() {
    setBusy(tr('正在打开讲解样板…','Opening example…'));
    try {
      const res = await fetch('./lessons/dust2-lesson.strat.json');
      if (!res.ok) throw Error('HTTP ' + res.status);
      const lesson = validateStratDocument(await res.json());
      if (!ref.current?.open) return;
      useStudioStore.getState().addOrActivateStrat({ ...lesson, id: boardId('lesson') }, false);
      onClose();
    } catch (e) { setError(String(e)); setBusy(''); }
  }

  function create() {
    if (disabled) return;
    const s = useStudioStore.getState();
    if (manual) s.createNewStrat(map, { title: title.trim() || defaultTitle, side, deployment: setup });
    else if (doc && demo) {
      if (loaded) {
        if (loadedFileName) s.importCustomDemo(loaded, loadedFileName);
        else s.addOrActivateDemo(loaded);
      }
      if (loaded || selectedRound !== roundIdx) s.selectRound(roundIdx);
      s.addOrActivateStrat({ ...doc, id: boardId('review-' + doc.map), title: title.trim() || doc.title });
    }
    onClose();
  }

  const choices = [
    ['spawn', MapPin, tr('本方出生点', 'Team spawn'), side + ' · 5'],
    ['both', Swords, tr('双方出生点', 'Both spawns'), '5 vs 5'],
    ['empty', LayoutGrid, tr('空白画布', 'Blank board'), tr('0 人', '0 players')],
    ['formation', Users, tr('预设阵型', 'Formation'), side + ' · 5'],
  ] as const;

  return (
    <dialog className="board-builder" aria-labelledby="builder-title" ref={ref} onCancel={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <form onSubmit={e => { e.preventDefault(); create(); }}>
        <header>
          <h2 id="builder-title">{tr('新建战术板', 'New board')}</h2>
          <button type="button" onClick={onClose} aria-label={tr('关闭', 'Close')}><X size={18}/></button>
        </header>
        <div className="builder-tabs">
          <button type="button" aria-pressed={manual} onClick={() => setTab('manual')}><Waypoints size={16}/>{tr('手动布置', 'Manual')}</button>
          <button type="button" aria-pressed={!manual} onClick={() => setTab('demo')}><Clapperboard size={16}/>{tr('Demo 制板', 'From demo')}</button>
        </div>
        <div className="builder-grid">
          <div className="builder-options">
            {manual ? <label>{tr('地图', 'Map')}
              <select data-testid="new-board-map" value={map} onChange={e => setMap(e.target.value as MapId)}>
                {MAP_LIST.map(m => <option value={m.id} key={m.id}>{m.name}{en ? '' : ' · ' + m.zhName}</option>)}
              </select>
            </label> : <>
              <label>{tr('复盘来源', 'Match source')}
                <select disabled={!!busy} value={demo?.id ?? ''} onChange={e => void read(e.target.value)}>
                  {!demo && <option disabled value="">{tr('选择录像', 'Choose demo')}</option>}
                  {loaded && !demos.some(d => d.id === loaded.id) && <option value={loaded.id}>{loaded.title}</option>}
                  {demos.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                  {STATIC_DEMO_CATALOG.filter(c => !demos.some(d => d.id === c.id) && loaded?.id !== c.id)
                    .map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
              <div className="builder-source">
                <select disabled={!round || !!busy} aria-label={tr('回合', 'Round')} value={roundIdx} onChange={e => setIndex(+e.target.value)}>
                  {demo?.rounds.map((r, i) => <option key={i} value={i}>R{r.number} · {r.score[0]} – {r.score[1]} · {r.winner} {tr('胜', 'win')}</option>)}
                </select>
                <button type="button" disabled={!!busy} onClick={() => fileRef.current?.click()}><FileUp size={14}/>{tr('本地导入', 'Import file')}</button>
                <input hidden ref={fileRef} type="file" accept=".dem,.json,.gz" onChange={e => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void read(file);
                }}/>
              </div>
              {doc?.review?.simulation && <p>{tr('当前为内置模拟回合。要分析实战，请选择实战复盘或导入录像。', 'Simulation selected. Choose a match or import your demo for evidence.')}</p>}
              {busy && <p role="status">{busy}</p>}
              {(error || result.error) && <p role="alert">{error || result.error} <button type="button" onClick={() => setError('')}>{tr('返回', 'Back')}</button></p>}
            </>}
            <fieldset>
              <legend>{manual ? tr('主视角', 'Team') : tr('讲解视角', 'Teaching side')}</legend>
              <div className="builder-sides">
                {(['CT','T'] as const).map(team =>
                  <button type="button" key={team} data-team={team} onClick={() => setSide(team)} aria-pressed={side === team}>
                    <i/>{team} · {team === 'CT' ? tr('防守', 'Defense') : tr('进攻', 'Attack')}
                  </button>)}
              </div>
            </fieldset>
            {manual ? <fieldset>
              <legend>{tr('开局站位', 'Starting positions')}</legend>
              <div className="builder-choices">{choices.map(([key, Icon, label, count]) =>
                <button key={key} type="button" data-testid={'setup-' + key} onClick={() => setSetup(key)} aria-pressed={setup === key}>
                  <Icon size={16}/><span>{label}<small>{count}</small></span>
                </button>)}
              </div>
            </fieldset> : <>
              <label className="builder-private"><input type="checkbox" checked={anonymous} onChange={e => setAnonymous(e.target.checked)}/>
                {tr('用阵营与编号代替选手名', 'Use slot labels instead of names')}</label>
              <p>{tr('支持 .dem 与 .cstec.json(.gz)，只在本机解析。生成后可逐条写解读，或截取局面另开推演。', 'Parse .dem or .cstec.json(.gz) locally. Annotate the round or branch into a practice board.')}</p>
            </>}
            <label>{tr('战术名称', 'Board title')}
              <input type="text" maxLength={100} value={title} placeholder={defaultTitle} onChange={e => setTitle(e.target.value)} />
            </label>
          </div>
          <div className="builder-preview">
            <div className="builder-map">
              <img alt={meta.name} src={meta.officialRadar}/>
              <svg viewBox="0 0 1024 1024" aria-hidden="true">
                {actors.map(a => {
                  const key = a.keyframes[0];
                  const [x,y] = worldToRadar(key.x, key.y, meta);
                  return <circle key={a.id} cx={x} cy={y} r="12" strokeWidth="4" stroke="#101419" fill={a.side === 'CT' ? '#62bdff' : '#ffc64c'} />;
                })}
              </svg>
            </div>
            <div className="builder-caption">
              <strong>{meta.name}</strong>
              <div className="builder-counts">{(['CT','T'] as const).map(team =>
                <span key={team} data-team={team}>{team} {actors.filter(a => a.side === team).length}</span>)}</div>
            </div>
            <p>{manual ? setup === 'empty' ? tr('画布不带队员、路线或阶段，可随时添加双方队员。', 'No players, routes or phases. Add either team later.')
              : setup === 'formation' ? tr('从地图常用阵型开始，保留自由编排。', 'Start with a familiar formation.')
              : tr('使用本图的一组出生位。每局的实际出生位置会变化。', 'One set of spawns. Actual starts vary by round.')
              : doc && (tr('预览 ', 'Preview ') + previewTime.toFixed(1) + 's · ' + moments.filter(m => m.kind === 'kill').length + tr(' 次击杀 · ', ' kills · ') +
                moments.filter(m => m.trade).length + tr(' 次补枪 · ', ' trades · ') + moments.filter(m => m.kind === 'utility').length + tr(' 颗道具', ' throws'))}</p>
          </div>
        </div>
        <footer>
          {!manual && <button type="button" className="builder-example" disabled={!!busy} onClick={example}>
            {tr('看 Dust II 讲解样板', 'Dust II example · 中文')}
          </button>}
          <button type="button" onClick={onClose}>{tr('取消', 'Cancel')}</button>
          <button type="submit" data-testid="create-board" disabled={disabled}>
            {manual ? tr('进入编排', 'Create board') : tr('生成讲解板', 'Create review')}<ArrowRight size={15}/>
          </button>
        </footer>
      </form>
    </dialog>
  );
}
