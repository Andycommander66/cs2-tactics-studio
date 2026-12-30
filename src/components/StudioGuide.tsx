import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, Clapperboard, GraduationCap, Waypoints, X } from 'lucide-react';
import { useStudioStore, type StudioMode } from '../store/useStudioStore';
import { StudioDialog } from './StudioDialog';

const progressKey = 'cs2_studio_guide_v1';

function progress(): string[] {
  try {
    const items = JSON.parse(localStorage.getItem(progressKey) || '[]');
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}

interface Step {
  target: string;
  title: string;
  description: string;
  play?: boolean;
}

export function StudioGuide({ close, change }: { close: () => void; change: (key: StudioMode) => void }) {
  const en = useStudioStore(s => s.lang === 'en');
  const playing = useStudioStore(s => s.isPlaying);
  const setPlaying = useStudioStore(s => s.setIsPlaying);
  const [lesson, setLesson] = useState<StudioMode>();
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(progress);
  const tr = (zh: string, english: string) => en ? english : zh;
  const lessons = [
    { key: 'replay', icon: Clapperboard, label: tr('看懂第一回合','Watch your first round'), sub: tr('选录像、播放、看图层、做讲解板','Pick a demo, play, view layers and create a review') },
    { key: 'strat', icon: Waypoints, label: tr('画出第一张战术板','Plan your first tactic'), sub: tr('选阵营、布置队员、编排路线和管理副本','Set up a side, plan routes and manage copies') },
    { key: 'notes', icon: BookOpen, label: tr('写一篇战术笔记','Write a playbook'), sub: tr('新建笔记、插入战术、保存和管理','Start a note, embed a board, save and manage it') },
  ] as const;
  const tours: Record<StudioMode, Step[]> = {
    replay: [
      { target: '.work-picker', title: tr('先用示例录像','Start with a sample'),
        description: tr('这里能切换对局。第一次不用准备文件，直接用当前示例。想看自己的比赛，点旁边的「导入」打开 .dem。','Select a match here. Try the included demo first, or use Import to open your own .dem.') },
      { target: 'replay-play-btn', title: tr('先看一次交火','Watch the action'), play: true,
        description: tr('点下方「试播」观察地图。以后可用空格暂停，拖动底部时间轴回到交火前。','Try playback below. Use Space to pause and drag the timeline back to the start of a fight.') },
      { target: 'layers-btn', title: tr('只留想看的信息','Focus the map'),
        description: tr('打开图层，按需显示队员视野、走位、烟火和热力图。看不懂地名时，可以切换成双语报点。','Use layers for sight lines, trails, utility and heatmaps. Turn on bilingual callouts to learn positions.') },
      { target: 'make-review', title: tr('把这个回合做成讲解板','Build a round review'),
        description: tr('选择一个回合，点这里检查双方交火、减员和投掷记录。想试试另一条路线，可以从关键时刻创建练习副本。','Pick a round to inspect duels, deaths and utility from both sides. Create a practice copy at a key moment to try a new route.') },
    ],
    strat: [
      { target: 'new-strat-btn', title: tr('从出生点或空白开始','Start at spawn or from scratch'),
        description: tr('新建时选择地图和 CT 或 T，可以放置己方五人、双方十人或留空。有录像时，切到「Demo 制板」。','Choose a map and side, then place five or ten players, or start empty. You can also use a demo.') },
      { target: 'left-toggle', title: tr('先选队员，再画路线','Select a player, then a route'),
        description: tr('在编排模式打开左侧工具，先点地图上的队员，再选「走位」或按 W。点击地图依次加路线点。Ctrl+Z 可撤销。','In Edit mode, open tools, select a player on the map and choose Route or press W. Click destinations. Undo with Ctrl+Z.') },
      { target: 'strat-play-btn', title: tr('检查配合时机','Check the timing'), play: true,
        description: tr('播放战术观察到位时间。编排模式下可以拖动下方的关键帧，调整队员和道具的先后顺序。','Play the board to check arrivals. In Edit mode, drag keyframes below to change movement and utility timing.') },
      { target: 'board-library', title: tr('保留自己的版本','Keep your own version'),
        description: tr('编辑范本会自动创建副本。在「管理」里查找、改名或删除本机战术板。换设备前用导出保存 JSON。','Editing a template creates a copy. Manage lets you find, rename and delete local boards. Export JSON before changing devices.') },
    ],
    notes: [
      { target: 'left-toggle', title: tr('先打开笔记库','Open your library'),
        description: tr('在侧栏点「新建」，选择空白、爆弹、防守或复盘模板。大纲可以跳到当前笔记的不同章节。','Choose New for a blank note or an execute, defense or review template. The outline jumps between headings.') },
      { target: 'note-title-input', title: tr('起个好找的名字','Name your note'),
        description: tr('用地图、阵营和打法命名，例如「Dust2 · CT 双人抢 A 大」。选好地图，之后就能在笔记库筛选。','Use map, side and plan, such as “Dust2 · CT Long control”. Choose a map to filter by it later.') },
      { target: 'insert-active-strat-btn', title: tr('把演示放进正文','Embed a demonstration'),
        description: tr('光标放到正文里，插入当前战术板或复盘回合。切换顶部工作区会保留草稿，可以先去调整战术再回来。','Place the cursor in the note and insert a board or round. Your draft stays open when you switch workspaces.') },
      { target: 'notes-save-btn', title: tr('保存并确认可见性','Save and check visibility'),
        description: tr('保存前用眼睛按钮检查是否公开。Ctrl+S 保存，笔记设置里可以看同步状态和导出文件。笔记库每一行都有删除按钮。','Check the eye icon before saving with Ctrl+S. Settings shows sync status and export. Delete notes from their library rows.') },
    ],
  };
  const step = lesson && tours[lesson][index];
  const final = lesson && index === tours[lesson].length - 1;

  useEffect(() => {
    if (!lesson) return;
    const dialog = ref.current!;
    dialog.showModal();
    return () => { setPlaying(false); dialog.close(); };
  }, [lesson, setPlaying]);

  useLayoutEffect(() => {
    if (!step) return;
    const selector = step.target.startsWith('.') ? step.target : '[data-testid="' + step.target + '"]';
    let revealed: HTMLElement | null = null;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(selector) ??
        (lesson === 'strat' ? document.querySelector<HTMLElement>('[data-testid=new-strat-btn]') : null);
      const ring = marker.current;
      if (!ref.current || !ring) return;
      if (el && revealed !== el) {
        revealed = el;
        el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
      }
      const box = el?.getBoundingClientRect();
      if (box && box.width && box.right > 0 && box.left < innerWidth && box.bottom > 0 && box.top < innerHeight) {
        const above = box.top > innerHeight - box.bottom;
        const edge = above ? innerHeight - box.top : box.bottom;
        const x = Math.max(1, box.left - 3);
        ring.hidden = false;
        Object.assign(ring.style, { left: x + 'px', top: box.y - 3 + 'px', width: Math.min(innerWidth - 1, box.right + 3) - x + 'px', height: box.height + 6 + 'px' });
        ref.current.dataset.above = String(above);
        ref.current.style.setProperty('--guide-offset', Math.ceil(edge + 18) + 'px');
      } else ring.hidden = true;
    };
    measure();
    const watch = new MutationObserver(measure);
    watch.observe(document.getElementById('root')!, { subtree: true, childList: true });
    const resize = () => { revealed = null; measure(); };
    window.addEventListener('resize', resize);
    return () => { watch.disconnect(); window.removeEventListener('resize', resize); };
  }, [lesson, step?.target]);

  const finish = () => {
    if (!lesson) return;
    const updated = [...new Set([...done, lesson])];
    setDone(updated);
    try { localStorage.setItem(progressKey, JSON.stringify(updated)); } catch { /* optional progress */ }
    setLesson(undefined);
  };
  if (!lesson || !step) return <StudioDialog title={tr('新手教程','Quick tour')} close={close} variant="work-guide-menu">
    <div className="dialog-copy">
      <p>{tr('选一个任务，跟着界面上的提示走一遍。教程不会修改你的内容。','Choose a task. The tour uses real controls without changing your work.')}</p>
      {lessons.map(l => <button key={l.key} data-testid={'tour-' + l.key} onClick={() => {
        change(l.key);
        setIndex(0);
        setLesson(l.key);
      }}><l.icon/><span><strong>{l.label}</strong><small>{l.sub}</small></span>
        {done.includes(l.key) ? <Check aria-label={tr('已完成','Done')}/> : <ArrowRight/>}</button>)}
      <p>{tr('也可以随时用 Ctrl K 查找功能。','Use Ctrl K to find tools at any time.')}</p>
    </div>
  </StudioDialog>;

  return <dialog className="guide-stage" ref={ref} aria-label={tr('新手教程','Quick tour')} onCancel={close}>
    <div className="guide-marker" ref={marker} aria-hidden="true"/>
    <div className="guide-card" aria-live="polite">
      <div className="dialog-heading"><GraduationCap size={19}/>{lessons.find(l => l.key === lesson)?.label} · {index + 1} / {tours[lesson].length}
        <button onClick={close} aria-label={tr('退出教程','Exit tour')}><X size={18}/></button>
      </div>
      <h2>{step.title}</h2><p>{step.description}</p>
      <div className="dialog-actions">
        <button onClick={() => { setPlaying(false); if (index) setIndex(index - 1); else setLesson(undefined); }}>
          {index ? tr('上一步','Back') : tr('目录','Topics')}</button>
        {step.play && <button data-testid="guide-try" onClick={() => setPlaying(!playing)}>{playing ? tr('暂停','Pause') : tr('试播','Play')}</button>}
        <button className="btn-primary" data-testid="guide-next" onClick={() => {
          setPlaying(false);
          if (final) finish(); else setIndex(index + 1);
        }}>{final ? tr('完成','Finish') : tr('下一步','Next')}<ArrowRight size={15}/></button>
      </div>
    </div>
  </dialog>;
}
