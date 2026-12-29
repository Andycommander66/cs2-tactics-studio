import { memo, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Crosshair, GitBranch, MessagesSquare, Pause, PencilLine, Play, Plus, Swords, X } from 'lucide-react';
import { boardActors, isLegacyRound, trainingActors, visibleAt } from '../engine/reviewTracks';
import { useStudioStore } from '../store/useStudioStore';
import type { StratDocument, ReviewMoment, RoundReview } from '../types/strat';
import '../styles/review.css';

const at = (sec: number) => sec.toFixed(2) + 's';
const store = useStudioStore.getState;

function returnToBoard(id: string, time: number) {
  if (!store().strats.some(s => s.id === id)) return;
  store().selectStrat(id);
  store().setStratCurrentTime(time);
}

export function BoardActions({ doc, time }: { doc: StratDocument; time: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const en = useStudioStore(s => s.lang === 'en');
  const tr = (zh: string, english: string) => en ? english : zh;
  const side = useStudioStore(s => s.reviewSide);
  const open = useStudioStore(s => s.rightPanelOpen);
  const cancel = useRef<AbortController | null>(null);
  useEffect(() => () => cancel.current?.abort(), []);
  const review = doc.review;
  const origin = doc.practice?.sourceId ?? review?.pairIds?.[doc.side === 'CT' ? 0 : 1] ?? '';
  const back = origin && store().strats.some(d => d.id === origin);
  const goBack = back && <button type="button" data-testid="back-to-source" onClick={() => returnToBoard(origin, doc.practice?.at ?? time)}>
    <ArrowLeft size={13}/>{doc.practice ? tr('回到复盘', 'Review') : tr('原板', 'Original')}
  </button>;

  async function compare() {
    cancel.current?.abort();
    const controller = new AbortController();
    cancel.current = controller;
    setBusy(true);
    setError('');
    try {
      const paired = await import('../engine/pairedReview').then(m => m.loadPair(doc, en, controller.signal));
      const s = store();
      if (controller.signal.aborted || s.activeStratId !== doc.id || s.mode !== 'strat') return;
      const t = s.stratCurrentTime;
      s.addOrActivateStrat(paired, false);
      s.setStratCurrentTime(t);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (!review) {
    return <div className="review-controls">
      {isLegacyRound(doc) ?
        <button type="button" className="review-action" data-testid="pair-round" disabled={busy} onClick={compare}>
          <Swords size={15}/>{busy ? tr('核对回合…', 'Loading…') : tr('双方复盘', 'Both teams')}
        </button> : goBack}
      {!doc.actors.length && (['CT','T'] as const).map(team =>
        <button type="button" key={team} onClick={() => store().addStratActor(team)}><Plus size={13}/>{team}</button>)}
      {error && <span role="alert">{error}</span>}
      {doc.practice && <span className="practice-clock">R{doc.practice.round} · {at(doc.practice.at)}</span>}
    </div>;
  }

  const actors = boardActors(doc);
  const alive = actors.filter(a => visibleAt(a, time));
  const count = (team: string) => alive.filter(a => a.side === team).length;
  const canFork = side === 'both' ? alive.length > 0 : count(side) > 0;
  function branch() {
    const actors = trainingActors(doc, time, side);
    if (!review || !actors.length) return;
    const moment = [...review.moments].reverse().find(m => m.at <= time);
    const perspective = side === 'both' ? doc.side : side;
    store().createNewStrat(doc.map, {
      side: perspective, actors, title: doc.title + ' · ' + at(time) + tr(' 推演', ' practice'),
      practice: { sourceId: doc.id, round: review.round, at: time, prompt: moment?.call || moment?.prompt },
    });
  }

  return <div className="review-controls">
    {goBack}
    <div className="review-switch" role="group" aria-label={tr('画布阵营', 'Map teams')}>
      {(['both','CT','T'] as const).map(team =>
        <button type="button" data-team={team} key={team} aria-pressed={side === team}
          onClick={() => useStudioStore.setState({ reviewSide: team })}>
          {team === 'both' ? tr('双方','Both') : team + ' ' + count(team)}
        </button>)}
    </div>
    <button type="button" aria-expanded={open} data-testid="review-toggle" onClick={() => store().setRightPanelOpen(!open)}>
      <MessagesSquare size={14}/>{tr('讲解', 'Guide')}
    </button>
    <button type="button" className="review-action" data-testid="branch-review" onClick={branch} disabled={!canFork}
      title={tr('只复制当前可见的存活队员，另建可编辑战术板', 'Start a new board with only the visible, live players')}>
      <GitBranch size={14}/>{tr('从此刻推演', 'Practice here')}
    </button>
  </div>;
}

const Roster = memo(function Roster({ doc, time, en }: { doc: StratDocument; time: number; en: boolean }) {
  const review = doc.review!;
  return <div className="review-roster">
    {[doc.actors, review.opponents].map(group => group.length > 0 &&
      <div key={group[0].side} data-team={group[0].side}>
        <b>{group[0].side}</b>
        {group.map(a => {
          const ended = !visibleAt(a,time);
          const rec = a.recording;
          const down = ended && rec?.until !== undefined && time >= rec.until && rec.reason !== 'track-end';
          const role = review.roles?.[a.id];
          const state = !ended ? '' : down ? (en ? 'Down' : '阵亡') : (en ? 'No track' : '无轨迹');
          return <span data-alive={!ended} key={a.id} title={[a.label,state,role].filter(Boolean).join(' · ')}>
            {ended && (down ? '× ' : '○ ')}{a.label}
          </span>;
        })}
      </div>)}
  </div>;
});

interface Props { doc: StratDocument; time: number; seek: (t: number) => void }
type Filter = 'all' | 'combat' | 'utility' | 'notes';
function accepts(m: ReviewMoment, filter: Filter) {
  switch (filter) {
    case 'combat': return ['kill','contact','plant','defuse','explosion','legacy'].includes(m.kind);
    case 'utility': return m.kind === 'utility';
    case 'notes': return !!(m.reading || m.call);
    default: return true;
  }
}

function WriteNote({ review, moment, en, close }: {
  review: RoundReview; moment: ReviewMoment; en: boolean; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const tr = (zh: string, english: string) => en ? english : zh;
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="review-write" ref={ref} onCancel={close} aria-labelledby="write-title">
    <form onSubmit={e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      const reading = String(fields.get('reading')).trim();
      const call = String(fields.get('call')).trim();
      if (store().strats.find(d => d.id === store().activeStratId)?.review === review) {
        store().updateActiveStrat(d => ({ ...d, review: {
          ...review, moments: review.moments.map(m => m.id === moment.id ? { ...m, reading, call } : m),
        } }));
      }
      close();
    }}>
      <h2 id="write-title">{at(moment.at)} · {moment.title}</h2>
      <p>{moment.fact}</p>
      <label>{tr('战术解读 · 推测', 'Interpretation · hypothesis')}
        <textarea name="reading" rows={4} maxLength={600} defaultValue={moment.reading}
          placeholder={tr('观察到什么？这一步可能想解决什么问题？','What happened, and what problem might this solve?')}/>
      </label>
      <label>{tr('训练口令 · 建议', 'Practice call · suggestion')}
        <textarea name="call" rows={3} maxLength={400} defaultValue={moment.call}
          placeholder={tr('触发条件、谁补位、被隔断时如何调整…','Trigger, next player, fallback if isolated…')}/>
      </label>
      <footer>
        <button type="button" onClick={close}>{tr('取消','Cancel')}</button>
        <button type="submit" className="review-action">{tr('保存讲解','Save notes')}</button>
      </footer>
    </form>
  </dialog>;
}

export function ReviewDesk({ doc, time, seek }: Props) {
  const en = useStudioStore(s => s.lang === 'en');
  const tr = (zh: string, english: string) => en ? english : zh;
  const playing = useStudioStore(s => s.isPlaying);
  const [filter, setFilter] = useState<Filter>('all');
  const [edit, setEdit] = useState<ReviewMoment>();
  const [pinned, setPinned] = useState('');
  const [preview, setPreview] = useState<ReviewMoment>();
  const review = doc.review!;
  const filtered = review.moments.filter(m => accepts(m, filter));
  const list = filtered.length ? filtered : review.moments;
  const liveIndex = list.reduce((idx,m,i) => m.at <= time ? i : idx, 0);
  const target = list.findIndex(m => m.id === (preview?.id ?? pinned));
  const index = target >= 0 && (preview || (!playing && list[target].at === time)) ? target : liveIndex;
  const moment = list[index];
  function jump(m: ReviewMoment) {
    if (!m) return;
    store().setIsPlaying(false);
    store().setLoopPhaseId(null);
    setPinned(m.id);
    setPreview(undefined);
    seek(m.at);
  }
  useEffect(() => {
    if (!preview) return;
    const end = Math.min(doc.duration, preview.at + (preview.trade?.delay ?? 0) + 2);
    if (!playing || time >= end || time < preview.at - 3.2) {
      if (time >= end) {
        store().setIsPlaying(false);
        seek(end);
      }
      setPreview(undefined);
    }
  }, [time, playing, preview, doc.duration, seek]);

  if (!moment) return null;
  return <aside className="review-desk tactical-scroll" aria-label={tr('回合讲解','Round guide')}>
    <header>
      <strong>R{review.round} · {doc.side} {tr('视角', 'view')}</strong>
      <button type="button" aria-label={tr('收起讲解','Close guide')} onClick={() => store().setRightPanelOpen(false)}><X size={16}/></button>
    </header>
    {review.source === 'legacy-pair' && !review.tickRate && <p role="status">{tr('仅轨迹对照 · 缺少可核验的阵亡事件','Tracks only · No verified kills')}</p>}
    <Roster doc={doc} time={time} en={en} />
    <div className="review-filters">{(['all','combat','utility','notes'] as const).map(f => {
      const count = review.moments.filter(m => accepts(m,f)).length;
      if (!count) return null;
      return <button type="button" key={f} aria-pressed={filter === f && !!filtered.length || !filtered.length && f === 'all'}
        onClick={() => {
          const first = review.moments.find(m => accepts(m,f) && m.at >= time) ?? review.moments.find(m => accepts(m,f));
          setFilter(f);
          if (f !== 'all' && first) jump(first);
          else { setPinned(''); setPreview(undefined); }
        }}>{ {all:tr('全部','All'),combat:tr('交火','Fights'),utility:tr('道具','Utility'),notes:tr('点评','Notes')}[f]} {count}</button>;
    })}</div>
    <div className="review-steer">
      <button type="button" aria-label={tr('上个节点','Previous moment')} disabled={!index} onClick={() => jump(list[index-1])}><ChevronLeft size={16}/></button>
      <select value={moment.id} aria-label={tr('关键节点','Moments')} onChange={e => jump(list[e.target.selectedIndex])}>
        {list.map(m => <option key={m.id} value={m.id}>{at(m.at)} · {m.title}{m.reading || m.call ? ' ✎' : ''}</option>)}
      </select>
      <button type="button" aria-label={tr('下个节点','Next moment')} disabled={index >= list.length-1} onClick={() => jump(list[index+1])}><ChevronRight size={16}/></button>
    </div>
    <div className="review-jump">
      <button type="button" onClick={() => jump(moment)}><Crosshair size={13}/>{tr('定位','Seek')}</button>
      <button type="button" onClick={() => {
        if (preview) { store().setIsPlaying(false); setPreview(undefined); return; }
        store().setLoopPhaseId(null);
        store().setStratLoop(false);
        seek(Math.max(0, moment.at - 3));
        setPreview(moment);
        store().setIsPlaying(true);
      }}>{preview ? <Pause size={13}/> : <Play size={13}/>}{preview ? tr('暂停','Pause') : tr('回看前后','Replay')}</button>
      <button type="button" onClick={() => { store().setIsPlaying(false); setEdit(moment); }}>
        <PencilLine size={13}/>{tr('写讲解','Annotate')}
      </button>
    </div>
    <article>
      <div><h3>{review.simulation ? tr('模拟记录','Simulation') : moment.kind === 'legacy' ? tr('旧板记录','Original note') : tr('录像记录','Recorded')} · {at(moment.at)}</h3><p data-testid="review-fact">{moment.fact}</p></div>
      <div><h3 data-team={review.opponents[0]?.side}>{tr('对手站位','Opponent positions')} · {review.opponents[0]?.side}</h3><p>{moment.opponent}</p></div>
      {moment.context && <div><h3>{tr('局面变化','What changed')}</h3><p>{moment.context}</p></div>}
      {!moment.reading && moment.hypothesis && <div><h3>{tr('可能原因 · 自动推测','Possible reason · heuristic')}</h3><p>{moment.hypothesis}</p></div>}
      {moment.reading && <div><h3>{tr('作者解读 · 推测','Author interpretation')}</h3><p>{moment.reading}</p></div>}
      <div className="review-tip"><h3>{moment.call ? tr('训练口令 · 建议','Practice call') : tr('复盘提示','Watch for')}</h3><p>{moment.call || moment.prompt}</p></div>
      {review.roles && <details><summary>{tr('分工建议','Suggested roles')}</summary>
        {doc.actors.map(a => review.roles?.[a.id] && <p key={a.id}>{a.label} · {review.roles[a.id]}</p>)}
      </details>}
      <details>
        <summary>{tr('来源与判断边界','Source and limitations')}</summary>
        <p>{review.sourceName}{review.freezeTick !== undefined && ' · tick ' + review.freezeTick}</p>
        {review.sourceUrl && /^https:\/\/(huggingface\.co|github\.com)\//.test(review.sourceUrl) &&
          <a className="underline" href={review.sourceUrl} target="_blank" rel="noopener noreferrer">{tr('录像来源', 'Demo source')} ↗</a>}
        {review.caveats.map(note => <p key={note}>{note}</p>)}
      </details>
    </article>
    {edit && <WriteNote review={review} moment={edit} en={en} close={() => setEdit(undefined)}/>}
  </aside>;
}
