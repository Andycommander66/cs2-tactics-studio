import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extensions';
import ImageExtension from '@tiptap/extension-image';
import Highlight from '@tiptap/extension-highlight';
import {
  CircleAlert,
  Bold,
  BookOpen,
  Check,
  CheckSquare,
  Code,
  Code2,
  Columns2,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FolderSync,
  Highlighter,
  Image as ImageIcon,
  Italic,
  KeyRound,
  Layers,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Minus,
  Pencil,
  Quote,
  Redo2,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { CS_MAPS, MAP_LIST } from '../data/maps';
import { tStudio } from '../i18n/studioI18n';
import { BUILTIN_STRAT_IDS, useStudioStore } from '../store/useStudioStore';
import type { NoteMapFilter, TacticalNoteDoc } from '../types/notes';
import {
  buildNoteMarkdown,
  buildNoteTemplate,
  buildReplayEmbedMarkdown,
  buildStratEmbedMarkdown,
  deleteSyncedNote,
  detectMapFromText,
  getStoredSyncToken,
  loadAllNotes,
  parseFrontmatter,
  probeSyncServer,
  RESERVED_NOTE_SLUGS,
  saveAndSyncNote,
  updateNoteMarkdown,
  setFrontmatterHidden,
  setStoredSyncToken,
  slugifyNoteId,
  toggleSyncedNoteVisibility,
  writeNoteToLocalDirectory,
} from '../utils/notesSync';
import {
  countMarkdownStats,
  editorHtmlToMarkdown,
  markdownBodyToEditorHtml,
} from '../utils/markdownCodec';
import {
  deleteFromBuiltinImageBed,
  getBuiltinMapGallery,
  listBuiltinImages,
  uploadToBuiltinImageBed,
  type ImageBedItem,
} from '../utils/imageBed';
import { AdmonitionExtension, Cs2EmbedExtension } from './notes/tiptapExtensions';
import { downloadBlob } from '../engine/Recorder';
import { useViewport } from '../hooks/useViewport';

interface OutlineHeading {
  id: string;
  level: number;
  text: string;
  pos: number;
}

export const NotesStudio: React.FC = () => {
  const lang = useStudioStore((s) => s.lang);
  const leftPanelOpen = useStudioStore((s) => s.leftPanelOpen);
  const setLeftPanelOpen = useStudioStore((s) => s.setLeftPanelOpen);
  const { isPhone, isCompact, isTabletOrSmaller } = useViewport();
  const demos = useStudioStore((s) => s.demos);
  const activeDemoId = useStudioStore((s) => s.activeDemoId);
  const selectedRoundIdx = useStudioStore((s) => s.selectedRoundIdx);
  const strats = useStudioStore((s) => s.strats);
  const activeStratId = useStudioStore((s) => s.activeStratId);
  const stratCurrentTime = useStudioStore((s) => s.stratCurrentTime);
  const mapStyle = useStudioStore((s) => s.mapStyle);
  const initialNoteSlug = useStudioStore((s) => s.initialNoteSlug);
  const setInitialNoteSlug = useStudioStore((s) => s.setInitialNoteSlug);
  const initialNoteView = useStudioStore((s) => s.initialNoteView);
  const pendingNoteInsert = useStudioStore((s) => s.pendingNoteInsert);
  const setPendingNoteInsert = useStudioStore((s) => s.setPendingNoteInsert);

  const activeDemo = demos.find((d) => d.id === activeDemoId);
  const activeRound = activeDemo?.rounds[selectedRoundIdx];
  const activeStrat = strats.find((s) => s.id === activeStratId);

  const [notes, setNotes] = useState<TacticalNoteDoc[]>([]);
  const [serverOnline, setServerOnline] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [syncToken, setSyncToken] = useState(() => getStoredSyncToken());

  const [activeSlug, setActiveSlug] = useState<string>('mirage');
  const [title, setTitle] = useState<string>('Mirage 战术笔记');
  const [slugInput, setSlugInput] = useState<string>('mirage-note');
  const [mapFilter, setMapFilter] = useState<NoteMapFilter>('de_mirage');
  const [noteHidden, setNoteHidden] = useState<boolean>(false);
  const [markdown, setMarkdown] = useState<string>('');
  const [dirty, setDirty] = useState(false);

  const [sidebarTab, setSidebarTab] = useState<'outline' | 'library'>('outline');
  const [listSearch, setListSearch] = useState('');
  const [listMapFilter, setListMapFilter] = useState<string>('all');
  const [listVisibilityFilter, setListVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'wysiwyg' | 'source' | 'split'>(
    initialNoteView || 'wysiwyg'
  );
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [outline, setOutline] = useState<OutlineHeading[]>([]);
  const [activeHeadingPos, setActiveHeadingPos] = useState<number | null>(null);
  const [inTable, setInTable] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');

  // Link dialog + Built-In Image Bed Modal
  const [linkModal, setLinkModal] = useState<{ url: string } | null>(null);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageModalTab, setImageModalTab] = useState<'bed' | 'url'>('bed');
  const [imageBedItems, setImageBedItems] = useState<ImageBedItem[]>([]);
  const [imageUploading, setImageUploading] = useState(false);
  const [extImgUrl, setExtImgUrl] = useState('');
  const [extImgAlt, setExtImgAlt] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const paperScrollRef = useRef<HTMLDivElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const suppressEditorPushRef = useRef(false);
  const savingRef = useRef(false);
  const loadSequence = useRef(0);
  const draft = useRef({ markdown, dirty, activeSlug, title, slugInput, mapFilter, noteHidden });
  draft.current = { markdown, dirty, activeSlug, title, slugInput, mapFilter, noteHidden };
  const titleRef = useRef(title);
  const mapFilterRef = useRef(mapFilter);
  const noteHiddenRef = useRef(noteHidden);
  const markdownRef = useRef(markdown);
  const langRef = useRef(lang);
  titleRef.current = title;
  mapFilterRef.current = mapFilter;
  noteHiddenRef.current = noteHidden;
  markdownRef.current = markdown;
  langRef.current = lang;

  const rebuildOutline = useCallback((ed: ReturnType<typeof useEditor>) => {
    if (!ed) return;
    const headings: OutlineHeading[] = [];
    ed.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        const level = Number(node.attrs.level || 1);
        const text = node.textContent.trim() || `H${level}`;
        headings.push({ id: `${pos}-${level}`, level, text, pos });
      }
    });
    setOutline(headings);
    setInTable(ed.isActive('table'));

    const selPos = ed.state.selection.from;
    let currentPos: number | null = null;
    for (const h of headings) {
      if (h.pos <= selPos) currentPos = h.pos;
    }
    setActiveHeadingPos(currentPos);
  }, []);

  const refreshImageGallery = useCallback(async () => {
    const res = await listBuiltinImages();
    setImageBedItems(res.items);
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        link: {
          openOnClick: false,
          HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
        },
      }),
      TableKit.configure({
        table: { resizable: false },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Highlight.configure({ multicolor: false }),
      ImageExtension.configure({ inline: false, allowBase64: true }),
      Placeholder.configure({
        placeholder: '输入正文内容… 输入 # / ## 创建标题，- [ ] 创建待办，或直接 Ctrl+V 粘贴截图',
      }),
      Cs2EmbedExtension,
      AdmonitionExtension,
    ],
    content: '<p></p>',
    editorProps: {
      attributes: {
        'data-testid': 'notes-wysiwyg-editor',
        class: 'cs2-tiptap-editor outline-none',
      },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files || []).filter((f) =>
          f.type.startsWith('image/')
        );
        if (!files.length) return false;
        event.preventDefault();
        void (async () => {
          setImageUploading(true);
          try {
            const uploaded = await uploadToBuiltinImageBed(files[0]);
            const { schema } = view.state;
            if (schema.nodes.image) {
              const node = schema.nodes.image.create({
                src: uploaded.url,
                alt: uploaded.name,
              });
              view.dispatch(view.state.tr.replaceSelectionWith(node));
            }
            await refreshImageGallery();
            setStatusMsg({
              kind: 'ok',
              text:
                langRef.current === 'en'
                  ? `Screenshot uploaded to built-in image bed: ${uploaded.name}`
                  : `截图已自动上传至内置图床：${uploaded.name}`,
            });
          } catch (err) {
            setStatusMsg({ kind: 'err', text: (err as Error).message });
          } finally {
            setImageUploading(false);
          }
        })();
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      rebuildOutline(ed);
      const bodyMd = editorHtmlToMarkdown(ed.getHTML());
      const fullMd = updateNoteMarkdown(markdownRef.current, {
        title: titleRef.current, map: mapFilterRef.current, hidden: noteHiddenRef.current,
      }, bodyMd);
      suppressEditorPushRef.current = true;
      setMarkdown(fullMd);
      setDirty(true);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      rebuildOutline(ed);
    },
  });

  const pushMarkdownToEditor = useCallback(
    (fullMd: string) => {
      if (!editor) return;
      const { body } = parseFrontmatter(fullMd);
      const html = markdownBodyToEditorHtml(body);
      editor.commands.setContent(html || '<p></p>', { emitUpdate: false });
      rebuildOutline(editor);
    },
    [editor, rebuildOutline]
  );

  useEffect(() => {
    if (!editor) return;
    if (suppressEditorPushRef.current) {
      suppressEditorPushRef.current = false;
      return;
    }
    if (markdown) {
      pushMarkdownToEditor(markdown);
    }
  }, [editor, markdown, pushMarkdownToEditor]);

  const selectNoteDoc = useCallback((doc: TacticalNoteDoc) => {
    const parsed = parseFrontmatter(doc.content, doc.slug);
    setActiveSlug(doc.slug);
    setSlugInput(doc.slug);
    setTitle(parsed.title || doc.title);
    setMapFilter(doc.map || parsed.map);
    setNoteHidden(Boolean(doc.hidden ?? parsed.hidden));
    suppressEditorPushRef.current = false;
    setMarkdown(doc.content);
    setDirty(false);
  }, []);

  const refreshNotesList = useCallback(
    async (preferSlug?: string) => {
      const sequence = ++loadSequence.current;
      const [health, loaded] = await Promise.all([probeSyncServer(), loadAllNotes()]);
      if (sequence !== loadSequence.current) return;
      setServerOnline(health.online || loaded.serverOnline);
      setAuthRequired(health.authRequired);
      setNotes(loaded.notes);

      const targetSlug = preferSlug || initialNoteSlug;
      if (targetSlug && !draft.current.dirty) {
        const hit = loaded.notes.find((n) => n.slug === targetSlug);
        if (hit) {
          selectNoteDoc(hit);
          if (initialNoteSlug) setInitialNoteSlug(null);
          return;
        }
      }
      if (!draft.current.dirty && loaded.notes.length > 0 && !draft.current.markdown) {
        selectNoteDoc(loaded.notes[0]);
      }
    },
    [initialNoteSlug, selectNoteDoc, setInitialNoteSlug]
  );

  useEffect(() => {
    void refreshNotesList();
    return () => { loadSequence.current++; };
  }, [refreshNotesList]);

  useEffect(() => {
    const nextView = initialNoteView || 'wysiwyg';
    setViewMode(isPhone && nextView === 'split' ? 'wysiwyg' : nextView);
  }, [initialNoteView, isPhone]);

  useEffect(() => {
    if (isPhone && viewMode === 'split') setViewMode('wysiwyg');
  }, [isPhone, viewMode]);

  const insertImageIntoEditor = useCallback(
    (url: string, alt = '战术示意图') => {
      const cleanUrl = url.trim();
      if (!cleanUrl) return;
      if (viewMode !== 'source' && editor) {
        editor.chain().focus().setImage({ src: cleanUrl, alt: alt || '战术示意图' }).run();
      } else {
        const el = textareaRef.current;
        const mdImg = `\n![${alt || '战术示意图'}](${cleanUrl})\n`;
        if (el) {
          const start = el.selectionStart ?? el.value.length;
          const nextVal = `${el.value.slice(0, start)}${mdImg}${el.value.slice(el.selectionEnd ?? start)}`;
          suppressEditorPushRef.current = false;
          setMarkdown(nextVal);
          setDirty(true);
        }
      }
      setImageModalOpen(false);
    },
    [editor, viewMode]
  );

  const handleUploadImageFiles = useCallback(
    async (files: FileList | File[]) => {
      const file = files[0];
      if (!file) return;
      setImageUploading(true);
      try {
        const item = await uploadToBuiltinImageBed(file);
        await refreshImageGallery();
        insertImageIntoEditor(item.url, item.name);
        setStatusMsg({
          kind: 'ok',
          text:
            lang === 'en'
              ? `Uploaded & inserted: ${item.name}`
              : `已上传内置图床并插入：${item.name}`,
        });
      } catch (err) {
        setStatusMsg({ kind: 'err', text: (err as Error).message });
      } finally {
        setImageUploading(false);
      }
    },
    [insertImageIntoEditor, lang, refreshImageGallery]
  );

  const insertMarkdownSnippet = useCallback(
    (snippet: string) => {
      if (viewMode !== 'source' && editor) {
        const html = markdownBodyToEditorHtml(snippet);
        editor.chain().focus().insertContent(html).run();
        return;
      }
      const el = textareaRef.current;
      if (!el) {
        suppressEditorPushRef.current = false;
        setMarkdown((prev) => `${prev.trimEnd()}\n\n${snippet}`);
        setDirty(true);
        return;
      }
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const before = el.value.slice(0, start);
      const after = el.value.slice(end);
      const nextVal = `${before}${before && !before.endsWith('\n') ? '\n' : ''}${snippet}${after}`;
      suppressEditorPushRef.current = false;
      setMarkdown(nextVal);
      setDirty(true);
      requestAnimationFrame(() => {
        el.focus();
        const pos = Math.min(nextVal.length, start + snippet.length + 1);
        el.setSelectionRange(pos, pos);
      });
    },
    [editor, viewMode]
  );

  useEffect(() => {
    if (!pendingNoteInsert) return;
    const insertMd = pendingNoteInsert.markdown;
    const targetMap = pendingNoteInsert.map || 'de_mirage';
    const nextSlug = slugifyNoteId(pendingNoteInsert.titleHint || targetMap.replace('de_', ''));

    if (!markdown.trim()) {
      const fullContent = buildNoteMarkdown(
        { title: pendingNoteInsert.titleHint || '新战术笔记', map: targetMap },
        insertMd
      );
      setTitle(pendingNoteInsert.titleHint || '新战术笔记');
      setMapFilter(targetMap);
      setActiveSlug(nextSlug);
      setSlugInput(nextSlug);
      suppressEditorPushRef.current = false;
      setMarkdown(fullContent);
    } else {
      insertMarkdownSnippet(insertMd);
    }
    setDirty(true);
    setStatusMsg({
      kind: 'ok',
      text: lang === 'en' ? 'Inserted module into note' : '已插入当前战术模块到文档',
    });
    setPendingNoteInsert(null);
  }, [pendingNoteInsert, markdown, insertMarkdownSnippet, lang, setPendingNoteInsert]);

  const handleCreateNewNote = useCallback(
    (kind: 'blank' | 'exec' | 'defense' | 'review') => {
      const suffix = Date.now().toString(36).slice(-4);
      const mapShort = mapFilter === 'general' ? 'cs2' : mapFilter.replace(/^de_/, '');
      const nextSlug = slugifyNoteId(`${mapShort}-${kind}-${suffix}`);
      const kindNames =
        lang === 'en'
          ? { blank: 'Note', exec: 'Exec Playbook', defense: 'Defense Setup', review: 'Match Review' }
          : { blank: '战术笔记', exec: '爆弹执行', defense: '防守体系', review: '实战复盘' };
      const mapLabel = mapFilter === 'general' ? 'CS2' : CS_MAPS[mapFilter].name;
      const nextTitle = `${mapLabel} ${kindNames[kind]}`;
      const body = buildNoteTemplate(kind, mapFilter);
      const fullContent = buildNoteMarkdown({ title: nextTitle, map: mapFilter }, body);

      setActiveSlug(nextSlug);
      setSlugInput(nextSlug);
      setTitle(nextTitle);
      setNoteHidden(false);
      suppressEditorPushRef.current = false;
      setMarkdown(fullContent);
      setDirty(true);
      setNewMenuOpen(false);
      setStatusMsg({
        kind: 'ok',
        text: lang === 'en' ? 'New draft created' : '已新建笔记，可直接像 Word 一样编辑',
      });
    },
    [lang, mapFilter]
  );

  const handleSave = useCallback(async () => {
    if (savingRef.current) return;
    const cleanSlug = slugifyNoteId(slugInput || title);
    const finalTitle = title.trim() || cleanSlug;
    const snapshot = draft.current;
    const currentMd = updateNoteMarkdown(markdown,
      { title: finalTitle, map: mapFilter, hidden: noteHidden },
      parseFrontmatter(markdown).body
    );
    savingRef.current = true;
    setSaving(true);
    const doc: TacticalNoteDoc = {
      slug: cleanSlug,
      title: finalTitle,
      map: mapFilter === 'general' ? detectMapFromText(`${cleanSlug} ${finalTitle}`) : mapFilter,
      summary: '',
      tags: ['cs2', ...(mapFilter !== 'general' ? [mapFilter.replace(/^de_/, '')] : [])],
      updatedAt: new Date().toISOString(),
      source: serverOnline ? 'server' : 'local',
      hidden: noteHidden,
      url: `cs2/${cleanSlug}/`,
      content: currentMd,
    };

    const customStrat =
      activeStrat && !BUILTIN_STRAT_IDS.has(activeStrat.id) && currentMd.includes('/' + activeStrat.id + '.strat.json') ? activeStrat : null;
    const res = await saveAndSyncNote(doc, { customStrat }).catch((error: Error) => ({
      ok: false, syncedTo: 'local', error: error.message,
    }));
    savingRef.current = false;
    setSaving(false);

    if (!res.ok) {
      setStatusMsg({ kind: 'err', text: res.error || 'Sync failed' });
      return;
    }

    const latest = draft.current;
    const unchanged = (Object.keys(snapshot) as (keyof typeof snapshot)[])
      .every(key => latest[key] === snapshot[key]);
    if (unchanged) {
      suppressEditorPushRef.current = markdown !== currentMd;
      setMarkdown(currentMd);
      setActiveSlug(cleanSlug);
      setSlugInput(cleanSlug);
      setDirty(false);
    }
    await refreshNotesList();
    if (!unchanged) {
      setStatusMsg({ kind: 'ok', text: lang === 'en' ? 'Previous revision saved' : '已保存提交时的版本' });
      return;
    }
    setStatusMsg({
      kind: 'ok',
      text: noteHidden
        ? res.syncedTo === 'server'
          ? lang === 'en'
            ? `Saved as hidden (/cs2/${cleanSlug}/ hidden from public site)`
            : `已保存为隐藏状态（仅工作台可见，不对公开站点展示）`
          : lang === 'en'
            ? 'Saved as hidden draft in local sync'
            : '已保存为隐藏状态（本地同步，不对公开战术库展示）'
        : res.syncedTo === 'server'
          ? lang === 'en'
            ? `Saved & rebuilt (/cs2/${cleanSlug}/)`
            : `已实时写入站点目录并更新导航（/cs2/${cleanSlug}/）`
          : lang === 'en'
            ? 'Saved & synced to Navigation and Hub'
            : '已保存并实时同步至导航菜单与战术中心',
    });
  }, [activeStrat, editor, lang, mapFilter, markdown, noteHidden, refreshNotesList, serverOnline, slugInput, title, viewMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave]);

  const handleDeleteNote = useCallback(
    async (slug: string) => {
      if (RESERVED_NOTE_SLUGS.has(slug)) return;
      const res = await deleteSyncedNote(slug);
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: res.error || 'Delete failed' });
        return;
      }
      setStatusMsg({ kind: 'ok', text: `${lang === 'en' ? 'Removed' : '已移除'} ${slug}` });
      await refreshNotesList();
    },
    [lang, refreshNotesList]
  );

  const handleToggleNoteHidden = useCallback(
    async (slug: string, nextHidden: boolean) => {
      if (RESERVED_NOTE_SLUGS.has(slug) || togglingSlug) return;
      setTogglingSlug(slug);
      const res = await toggleSyncedNoteVisibility(slug, nextHidden);
      setTogglingSlug(null);
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: res.error || 'Toggle visibility failed' });
        return;
      }
      setNotes((prev) =>
        prev.map((n) =>
          n.slug === slug
            ? { ...n, hidden: nextHidden, content: setFrontmatterHidden(n.content, nextHidden) }
            : n
        )
      );
      if (slug === activeSlug) {
        setNoteHidden(nextHidden);
        suppressEditorPushRef.current = true;
        setMarkdown((prev) => setFrontmatterHidden(prev, nextHidden));
      }
      setStatusMsg({
        kind: 'ok',
        text: tStudio(lang, nextHidden ? 'noteHiddenSuccess' : 'noteUnhiddenSuccess'),
      });
      await refreshNotesList();
    },
    [activeSlug, lang, refreshNotesList, togglingSlug]
  );

  const handleToggleActiveHidden = useCallback(() => {
    const nextHidden = !noteHidden;
    const savedExists = notes.some((n) => n.slug === activeSlug && slugInput === activeSlug);
    if (savedExists && !dirty) {
      void handleToggleNoteHidden(activeSlug, nextHidden);
      return;
    }
    setNoteHidden(nextHidden);
    suppressEditorPushRef.current = true;
    setMarkdown((prev) => setFrontmatterHidden(prev, nextHidden));
    setDirty(true);
    setStatusMsg({
      kind: 'ok',
      text: tStudio(lang, nextHidden ? 'noteDraftHiddenHint' : 'noteDraftVisibleHint'),
    });
  }, [activeSlug, dirty, handleToggleNoteHidden, lang, noteHidden, notes, slugInput]);

  const jumpToHeading = useCallback(
    (pos: number) => {
      if (!editor) return;
      editor.chain().focus().setTextSelection(pos + 1).run();
      try {
        const domAt = editor.view.domAtPos(pos + 1);
        const target =
          domAt.node instanceof HTMLElement ? domAt.node : domAt.node.parentElement;
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch {
        // ignore selection range edge case
      }
    },
    [editor]
  );

  const findNextInDoc = useCallback(
    (backward = false) => {
      const q = findQuery.trim();
      if (!q || typeof window === 'undefined') return;
      const winFind = (window as unknown as {
        find?: (str: string, cs?: boolean, bw?: boolean, wrap?: boolean) => boolean;
      }).find;
      if (typeof winFind === 'function') {
        winFind(q, false, backward, true);
      }
    },
    [findQuery]
  );

  const visibilityCounts = useMemo(() => {
    const hidden = notes.filter((n) => Boolean(n.hidden)).length;
    return {
      all: notes.length,
      visible: notes.length - hidden,
      hidden,
    };
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return notes.filter((n) => {
      if (listVisibilityFilter === 'visible' && n.hidden) return false;
      if (listVisibilityFilter === 'hidden' && !n.hidden) return false;
      if (listMapFilter !== 'all' && n.map !== listMapFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.slug.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q)
      );
    });
  }, [listMapFilter, listSearch, listVisibilityFilter, notes]);

  const stats = useMemo(() => {
    const { body } = parseFrontmatter(markdown);
    return countMarkdownStats(body);
  }, [markdown]);

  const currentHeadingLevel = editor
    ? editor.isActive('heading', { level: 1 })
      ? '1'
      : editor.isActive('heading', { level: 2 })
        ? '2'
        : editor.isActive('heading', { level: 3 })
          ? '3'
          : editor.isActive('heading', { level: 4 })
            ? '4'
            : '0'
    : '0';

  const builtinMapsGallery = useMemo(() => getBuiltinMapGallery(), []);

  return (
    <div
      data-testid="notes-studio"
      className="flex-1 min-h-0 flex overflow-hidden relative"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Mobile/Tablet Backdrop when Sidebar Drawer Open */}
      {leftPanelOpen && isTabletOrSmaller && (
        <div
          className="absolute inset-0 z-30 bg-black/45"
          onClick={() => setLeftPanelOpen(false)}
        />
      )}

      {/* Left Sidebar: Word-Style Outline & Notes Library Tabs (Drawer on <1024px) */}
      {leftPanelOpen && (
        <aside
          data-testid="notes-library-sidebar"
          className={`${
            isTabletOrSmaller
              ? 'w-[min(280px,84vw)] absolute inset-y-0 left-0 z-40 shadow-2xl'
              : 'w-64 shrink-0'
          } border-r flex flex-col min-h-0`}
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-default)',
          }}
        >
          <div className="p-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-1.5 relative">
            <div
              className="flex items-center p-0.5 rounded border flex-1 min-w-0"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                data-testid="sidebar-tab-outline"
                onClick={() => setSidebarTab('outline')}
                className={`flex-1 h-7 px-2 rounded-xs text-[11px] font-semibold whitespace-nowrap flex items-center justify-center gap-1 transition-colors ${
                  sidebarTab === 'outline'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ListTree className="w-3.5 h-3.5 shrink-0" />
                <span>{tStudio(lang, 'tabOutline')}</span>
              </button>
              <button
                data-testid="sidebar-tab-library"
                onClick={() => setSidebarTab('library')}
                className={`flex-1 h-7 px-2 rounded-xs text-[11px] font-semibold whitespace-nowrap flex items-center justify-center gap-1 transition-colors ${
                  sidebarTab === 'library'
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{tStudio(lang, 'tabNotes')}</span>
              </button>
            </div>

            <button
              data-testid="new-note-btn"
              onClick={() => setNewMenuOpen((v) => !v)}
              className="h-7 px-2 rounded text-[11px] font-semibold whitespace-nowrap flex items-center gap-1 text-white shrink-0"
              style={{ backgroundColor: 'var(--accent)' }}
              title={tStudio(lang, 'newNoteBtn')}
            >
              <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
              <span>{tStudio(lang, 'newNoteBtn')}</span>
            </button>

            {isTabletOrSmaller && (
              <button
                type="button"
                onClick={() => setLeftPanelOpen(false)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] shrink-0"
                aria-label="Close notes sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {newMenuOpen && (
              <div
                className="absolute right-2 top-10 w-44 rounded border p-1 shadow-xl z-30 flex flex-col gap-0.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {(
                  [
                    ['exec', tStudio(lang, 'tplExec')],
                    ['defense', tStudio(lang, 'tplDefense')],
                    ['review', tStudio(lang, 'tplReview')],
                    ['blank', tStudio(lang, 'tplBlank')],
                  ] as const
                ).map(([kind, label]) => (
                  <button
                    key={kind}
                    data-testid={`new-note-tpl-${kind}`}
                    onClick={() => handleCreateNewNote(kind)}
                    className="text-left px-2.5 py-1.5 rounded text-xs hover:bg-[var(--bg-hover)]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {sidebarTab === 'outline' ? (
            <div
              data-testid="notes-outline-panel"
              className="flex-1 min-h-0 overflow-y-auto p-2 flex flex-col gap-0.5 tactical-scroll"
            >
              {outline.length === 0 ? (
                <div className="p-4 text-center text-xs text-[var(--text-muted)] leading-relaxed">
                  {tStudio(lang, 'outlineEmpty')}
                </div>
              ) : (
                outline.map((h) => (
                  <button
                    key={h.id}
                    data-testid="outline-item"
                    onClick={() => {
                      jumpToHeading(h.pos);
                      if (isCompact) setLeftPanelOpen(false);
                    }}
                    className={`w-full text-left py-1.5 pr-2 rounded text-xs truncate transition-colors ${
                      activeHeadingPos === h.pos
                        ? 'bg-[var(--accent-dim)] text-[var(--accent)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                    style={{ paddingLeft: `${8 + (h.level - 1) * 12}px` }}
                    title={h.text}
                  >
                    {h.text}
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="p-2 border-b border-[var(--border-subtle)] flex flex-col gap-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    placeholder={tStudio(lang, 'searchNotes')}
                    className="w-full h-7 pl-7 pr-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs outline-none"
                  />
                </div>
                <select
                  value={listMapFilter}
                  onChange={(e) => setListMapFilter(e.target.value)}
                  className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[11px] outline-none"
                >
                  <option value="all">{tStudio(lang, 'allMaps')}</option>
                  {MAP_LIST.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'en' ? m.name : `${m.name} · ${m.zhName}`}
                    </option>
                  ))}
                  <option value="general">{tStudio(lang, 'generalTactic')}</option>
                </select>
                <div
                  className="flex items-center p-0.5 rounded border gap-0.5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {(
                    [
                      ['all', `${tStudio(lang, 'filterAll')} (${visibilityCounts.all})`],
                      ['visible', `${tStudio(lang, 'filterVisible')} (${visibilityCounts.visible})`],
                      ['hidden', `${tStudio(lang, 'filterHidden')} (${visibilityCounts.hidden})`],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      data-testid={`notes-filter-${val}`}
                      onClick={() => setListVisibilityFilter(val)}
                      className={`flex-1 h-6 px-1 rounded-xs text-[10px] font-semibold whitespace-nowrap transition-colors ${
                        listVisibilityFilter === val
                          ? val === 'hidden'
                            ? 'bg-[var(--t-dim)] text-[var(--warning)]'
                            : 'bg-[var(--accent)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-1.5 flex flex-col gap-1 tactical-scroll">
                {filteredNotes.map((n) => {
                  const isSelected = n.slug === activeSlug;
                  const mapInfo = n.map !== 'general' ? CS_MAPS[n.map] : null;
                  const isHidden = Boolean(n.hidden);
                  return (
                    <div
                      key={n.slug}
                      data-testid={`note-item-${n.slug}`}
                      onClick={() => {
                        selectNoteDoc(n);
                        if (isCompact) setLeftPanelOpen(false);
                      }}
                      className={`group p-2 rounded border cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                          : isHidden
                            ? 'border-dashed border-[var(--t-border)] bg-[var(--t-dim)] hover:opacity-100'
                            : 'border-transparent hover:bg-[var(--bg-hover)]'
                      } ${isHidden ? 'opacity-80' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {mapInfo?.icon && (
                            <img
                              src={mapInfo.icon}
                              alt=""
                              className={`w-4 h-4 rounded-xs shrink-0 ${isHidden ? 'grayscale opacity-70' : ''}`}
                            />
                          )}
                          <span className="text-xs font-semibold truncate">{n.title}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`note-toggle-hidden-${n.slug}`}
                            disabled={togglingSlug === n.slug}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleNoteHidden(n.slug, !isHidden);
                            }}
                            className={`p-0.5 rounded transition-opacity ${
                              isHidden
                                ? 'opacity-100 text-[var(--warning)] hover:bg-[var(--t-dim)]'
                                : isTabletOrSmaller
                                  ? 'opacity-80 text-[var(--text-secondary)] hover:text-[var(--warning)]'
                                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100 text-[var(--text-secondary)] hover:text-[var(--warning)]'
                            } disabled:opacity-40`}
                            title={tStudio(lang, isHidden ? 'unhideNoteTip' : 'hideNoteTip')}
                            aria-label={tStudio(lang, isHidden ? 'unhideNoteTip' : 'hideNoteTip')}
                          >
                            {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          {!['dust2', 'mirage', 'nuke', 'inferno', 'ancient', 'anubis', 'train', 'overpass', 'vertigo'].includes(n.slug) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteNote(n.slug);
                              }}
                              className={`${
                                isTabletOrSmaller ? 'opacity-80' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                              } p-0.5 rounded text-[var(--text-secondary)] hover:text-[var(--danger)]`}
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)]">
                        <span className="truncate">{n.slug}.md</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {isHidden && (
                            <span
                              data-testid={`note-hidden-badge-${n.slug}`}
                              className="px-1 rounded border border-[var(--t-border)] bg-[var(--t-dim)] text-[var(--warning)] font-semibold"
                            >
                              {tStudio(lang, 'badgeHidden')}
                            </span>
                          )}
                          <span className="px-1 rounded bg-[var(--bg-elevated)]">
                            {n.source === 'server'
                              ? tStudio(lang, 'badgeServer')
                              : n.source === 'local'
                                ? tStudio(lang, 'badgeLocal')
                                : tStudio(lang, 'badgeBuiltin')}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredNotes.length === 0 && (
                  <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                    {tStudio(lang, 'noMatchedNotes')}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Main Word-Style Document Workbench */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Top Document Metadata & Sync Bar */}
        <div
          className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-default)',
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
            <input
              data-testid="note-title-input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
              }}
              placeholder={tStudio(lang, 'noteTitlePh')}
              className="h-7 px-2.5 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-bold min-w-[140px] flex-1 max-w-[230px] outline-none"
            />
            <select
              data-testid="note-map-select"
              value={mapFilter}
              onChange={(e) => {
                setMapFilter(e.target.value as NoteMapFilter);
                setDirty(true);
              }}
              className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs outline-none"
            >
              {MAP_LIST.map((m) => (
                <option key={m.id} value={m.id}>
                  {lang === 'en' ? m.name : `${m.name} · ${m.zhName}`}
                </option>
              ))}
              <option value="general">{tStudio(lang, 'generalTactic')}</option>
            </select>
            <input
              data-testid="note-slug-input"
              value={slugInput}
              onChange={(e) => {
                setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
                setDirty(true);
              }}
              placeholder={tStudio(lang, 'noteSlugPh')}
              className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] font-mono-num text-[11px] w-32 outline-none"
            />

            <div className="relative flex items-center gap-1">
              <span
                className={`h-7 px-2 rounded-full border text-[11px] font-medium flex items-center gap-1.5 ${
                  serverOnline
                    ? 'border-[#30A46C]/40 bg-[#30A46C]/10 text-[#30A46C]'
                    : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    serverOnline ? 'bg-[#30A46C]' : 'bg-[var(--accent)]'
                  }`}
                />
                {serverOnline ? tStudio(lang, 'syncServer') : tStudio(lang, 'syncLocal')}
              </span>
              {authRequired && (
                <button
                  onClick={() => setTokenOpen((v) => !v)}
                  className="h-7 w-7 rounded border border-[var(--border-default)] flex items-center justify-center hover:bg-[var(--bg-hover)]"
                  title="Sync Token"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              )}
              {tokenOpen && (
                <div
                  className="absolute left-0 top-8 z-30 p-2 rounded border shadow-xl flex items-center gap-1.5"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-strong)' }}
                >
                  <input
                    type="password"
                    value={syncToken}
                    onChange={(e) => setSyncToken(e.target.value)}
                    placeholder="Token..."
                    className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-panel)] text-xs w-36 outline-none"
                  />
                  <button
                    onClick={() => {
                      setStoredSyncToken(syncToken);
                      setTokenOpen(false);
                      setStatusMsg({ kind: 'ok', text: lang === 'en' ? 'Token updated' : '同步口令已更新' });
                    }}
                    className="h-7 px-2 rounded text-xs font-semibold text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    OK
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className="flex items-center p-0.5 rounded border"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {(
                (
                  [
                    ['wysiwyg', tStudio(lang, 'viewWysiwyg'), <Pencil key="w" className="w-3 h-3" />],
                    ['source', tStudio(lang, 'viewSource'), <Code key="s" className="w-3 h-3" />],
                    ['split', tStudio(lang, 'viewSplit'), <Columns2 key="sp" className="w-3 h-3" />],
                  ] as const
                ).filter(([m]) => !(isPhone && m === 'split'))
              ).map(([m, label, icon]) => (
                <button
                  key={m}
                  data-testid={`notes-view-${m}`}
                  onClick={() => setViewMode(m)}
                  className={`h-6 px-2 rounded-xs text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                    viewMode === m
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {icon}
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="note-active-hidden-toggle"
              onClick={handleToggleActiveHidden}
              disabled={togglingSlug === activeSlug}
              className={`h-7 px-2.5 rounded border text-xs font-medium flex items-center gap-1 transition-colors disabled:opacity-50 ${
                noteHidden
                  ? 'border-[var(--t-border)] bg-[var(--t-dim)] text-[var(--warning)] hover:opacity-90'
                  : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
              title={tStudio(lang, noteHidden ? 'unhideNoteTip' : 'hideNoteTip')}
            >
              {noteHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">
                {tStudio(lang, noteHidden ? 'noteHidden' : 'noteVisible')}
              </span>
            </button>

            <button
              data-testid="notes-save-btn"
              onClick={handleSave}
              disabled={saving}
              className="h-7 px-3 rounded text-xs font-semibold flex items-center gap-1.5 text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)' }}
              title="Ctrl+S"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {saving ? (lang === 'en' ? 'Saving…' : '正在保存…') : tStudio(lang, 'saveSync')}
                {dirty && !saving && <span className="ml-1" title={lang === 'en' ? 'Unsaved changes' : '有未保存修改'}>●</span>}
              </span>
            </button>

            <button
              onClick={() => {
                const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
                downloadBlob(blob, `${slugifyNoteId(slugInput || title)}.md`);
              }}
              className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs font-medium flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{tStudio(lang, 'exportMd')}</span>
            </button>

            {typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function' && (
              <button
                onClick={async () => {
                  try {
                    const name = await writeNoteToLocalDirectory(slugInput || title, markdown);
                    setStatusMsg({ kind: 'ok', text: `${name}` });
                  } catch (err) {
                    setStatusMsg({ kind: 'err', text: (err as Error).message });
                  }
                }}
                className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs font-medium hidden 2xl:flex items-center gap-1"
              >
                <FolderSync className="w-3.5 h-3.5" />
                <span>{tStudio(lang, 'writeDir')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Word-Style Centered Icon Formatting Toolbar */}
        <div
          className="px-2 sm:px-3 py-1.5 border-b flex flex-nowrap sm:flex-wrap overflow-x-auto tactical-scroll items-center justify-start sm:justify-center gap-1 text-xs relative"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <select
            aria-label="Heading"
            value={currentHeadingLevel}
            onChange={(e) => {
              if (!editor) return;
              const lv = Number(e.target.value);
              if (lv === 0) editor.chain().focus().setParagraph().run();
              else editor.chain().focus().toggleHeading({ level: lv as 1 | 2 | 3 | 4 }).run();
            }}
            className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-panel)] text-xs font-semibold outline-none mr-0.5 shrink-0"
          >
            <option value="0">{tStudio(lang, 'paragraph')}</option>
            <option value="1">{tStudio(lang, 'h1')}</option>
            <option value="2">{tStudio(lang, 'h2')}</option>
            <option value="3">{tStudio(lang, 'h3')}</option>
            <option value="4">{tStudio(lang, 'h4')}</option>
          </select>

          <span className="w-px h-4 bg-[var(--border-default)] mx-0.5 shrink-0" />

          {[
            { key: 'bold', active: editor?.isActive('bold'), icon: <Bold className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleBold().run() },
            { key: 'italic', active: editor?.isActive('italic'), icon: <Italic className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleItalic().run() },
            { key: 'underline', active: editor?.isActive('underline'), icon: <UnderlineIcon className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleUnderline().run() },
            { key: 'strike', active: editor?.isActive('strike'), icon: <Strikethrough className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleStrike().run() },
            { key: 'highlight', active: editor?.isActive('highlight'), icon: <Highlighter className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleHighlight().run() },
            { key: 'code', active: editor?.isActive('code'), icon: <Code className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleCode().run() },
          ].map((btn) => (
            <button
              key={btn.key}
              type="button"
              data-testid={`fmt-${btn.key}`}
              onClick={btn.run}
              className={`h-7 w-7 rounded shrink-0 flex items-center justify-center transition-colors ${
                btn.active
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {btn.icon}
            </button>
          ))}

          <span className="w-px h-4 bg-[var(--border-default)] mx-0.5 shrink-0" />

          {[
            { key: 'bullet', active: editor?.isActive('bulletList'), icon: <List className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleBulletList().run() },
            { key: 'ordered', active: editor?.isActive('orderedList'), icon: <ListOrdered className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleOrderedList().run() },
            { key: 'task', active: editor?.isActive('taskList'), icon: <CheckSquare className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleTaskList().run() },
            { key: 'quote', active: editor?.isActive('blockquote'), icon: <Quote className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleBlockquote().run() },
            { key: 'codeblock', active: editor?.isActive('codeBlock'), icon: <Code2 className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().toggleCodeBlock().run() },
            { key: 'table', active: inTable, icon: <TableIcon className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().insertTable({ rows: 4, cols: 4, withHeaderRow: true }).run() },
            { key: 'hr', active: false, icon: <Minus className="w-3.5 h-3.5" />, run: () => editor?.chain().focus().setHorizontalRule().run() },
            { key: 'link', active: editor?.isActive('link'), icon: <Link2 className="w-3.5 h-3.5" />, run: () => setLinkModal({ url: '' }) },
            {
              key: 'image',
              active: imageModalOpen,
              icon: <ImageIcon className="w-3.5 h-3.5" />,
              run: () => {
                void refreshImageGallery();
                setImageModalOpen(true);
              },
            },
          ].map((btn) => (
            <button
              key={btn.key}
              type="button"
              data-testid={`fmt-${btn.key}`}
              onClick={btn.run}
              className={`h-7 w-7 rounded shrink-0 flex items-center justify-center transition-colors ${
                btn.active
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {btn.icon}
            </button>
          ))}

          <span className="w-px h-4 bg-[var(--border-default)] mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={() => editor?.chain().focus().undo().run()}
            className="h-7 w-7 rounded shrink-0 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().redo().run()}
            className="h-7 w-7 rounded shrink-0 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFindOpen((v) => !v)}
            className={`h-7 w-7 rounded shrink-0 flex items-center justify-center ${
              findOpen
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-[var(--border-default)] mx-0.5 shrink-0" />

          <button
            type="button"
            data-testid="insert-admonition-btn"
            onClick={() => {
              if (viewMode !== 'source' && editor) {
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: 'admonition',
                    attrs: { kind: 'tip', title: lang === 'en' ? 'Tactical Tip' : '关键细节' },
                    content: [
                      {
                        type: 'paragraph',
                        content: [
                          {
                            type: 'text',
                            text:
                              lang === 'en'
                                ? 'Add lineup position, timing, or trade note here.'
                                : '在此补充道具站位、时机或补枪要领。',
                          },
                        ],
                      },
                    ],
                  })
                  .run();
              } else {
                insertMarkdownSnippet('!!! tip "关键细节"\n    在此补充道具站位、时机或补枪要领。\n');
              }
            }}
            className="h-7 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>{tStudio(lang, 'admonitionBtn')}</span>
          </button>

          <button
            type="button"
            data-testid="insert-active-strat-btn"
            onClick={() => {
              if (!activeStrat) return;
              const snippet = buildStratEmbedMarkdown(
                activeStrat,
                mapStyle,
                stratCurrentTime,
                !BUILTIN_STRAT_IDS.has(activeStrat.id)
              );
              insertMarkdownSnippet(snippet);
            }}
            className="h-7 px-2.5 rounded border border-[var(--accent)]/40 bg-[var(--accent-dim)] text-[var(--accent)] font-semibold flex items-center gap-1 hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3 h-3" />
            <span>{tStudio(lang, 'insertStratBtn')}</span>
          </button>

          <button
            type="button"
            data-testid="insert-active-replay-btn"
            onClick={() => {
              if (!activeDemo || !activeRound) return;
              insertMarkdownSnippet(buildReplayEmbedMarkdown(activeDemo, activeRound.number, mapStyle));
            }}
            className="h-7 px-2.5 rounded border border-[#4DA6FF]/40 bg-[#4DA6FF]/10 text-[#4DA6FF] font-semibold flex items-center gap-1 hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Layers className="w-3 h-3" />
            <span>{tStudio(lang, 'insertReplayBtn')}</span>
          </button>

          {/* Inline Link Input */}
          {linkModal && (
            <div
              className="absolute top-10 z-40 p-2 rounded-lg border shadow-2xl flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <input
                autoFocus
                value={linkModal.url}
                onChange={(e) => setLinkModal({ url: e.target.value })}
                placeholder="https://..."
                className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs w-56 outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const u = linkModal.url.trim();
                  if (u && editor) {
                    editor.chain().focus().extendMarkRange('link').setLink({ href: u }).run();
                  }
                  setLinkModal(null);
                }}
                className="h-7 px-2.5 rounded text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {tStudio(lang, 'insertBtn')}
              </button>
              <button
                type="button"
                onClick={() => setLinkModal(null)}
                className="h-7 w-7 rounded flex items-center justify-center hover:bg-[var(--bg-hover)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Contextual Word Table Toolbar */}
        {inTable && viewMode !== 'source' && editor && (
          <div
            data-testid="table-context-bar"
            className="px-3 py-1 border-b flex flex-wrap items-center justify-center gap-1.5 text-[11px]"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <span className="text-[var(--text-muted)] font-semibold mr-1">{tStudio(lang, 'tableOps')}</span>
            <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="h-6 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)]">{tStudio(lang, 'addRow')}</button>
            <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="h-6 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)]">{tStudio(lang, 'addCol')}</button>
            <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="h-6 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)]">{tStudio(lang, 'delRow')}</button>
            <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="h-6 px-2 rounded border border-[var(--border-default)] hover:bg-[var(--bg-hover)]">{tStudio(lang, 'delCol')}</button>
            <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="h-6 px-2 rounded border border-[var(--danger)]/40 text-[var(--danger)] hover:bg-[var(--danger-dim)]">{tStudio(lang, 'delTable')}</button>
          </div>
        )}

        {/* Hidden Note Notice Banner */}
        {noteHidden && (
          <div
            data-testid="note-hidden-banner"
            className="px-3 py-1.5 border-b border-[var(--t-border)] bg-[var(--t-dim)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--warning)]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate font-medium">{tStudio(lang, 'hiddenBannerText')}</span>
            </div>
            <button
              type="button"
              data-testid="note-banner-unhide-btn"
              onClick={handleToggleActiveHidden}
              disabled={togglingSlug === activeSlug}
              className="h-6 px-2.5 rounded border border-[var(--t-border)] bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)] text-[11px] font-semibold flex items-center gap-1 shrink-0 disabled:opacity-50"
            >
              <Eye className="w-3 h-3" />
              <span>{tStudio(lang, 'unhideNow')}</span>
            </button>
          </div>
        )}

        {/* Document Workspace Body */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {findOpen && (
            <div
              className="absolute top-3 right-5 z-30 p-1.5 rounded-lg border shadow-xl flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Search className="w-3.5 h-3.5 ml-1 text-[var(--text-muted)]" />
              <input
                autoFocus
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') findNextInDoc(e.shiftKey);
                  if (e.key === 'Escape') setFindOpen(false);
                }}
                placeholder="Find..."
                className="h-7 px-2 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs w-40 outline-none"
              />
              <button type="button" onClick={() => findNextInDoc(true)} className="h-7 px-2 rounded hover:bg-[var(--bg-hover)] text-xs">↑</button>
              <button type="button" onClick={() => findNextInDoc(false)} className="h-7 px-2 rounded hover:bg-[var(--bg-hover)] text-xs">↓</button>
              <button type="button" onClick={() => setFindOpen(false)} className="h-7 w-7 rounded flex items-center justify-center hover:bg-[var(--bg-hover)]">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {(viewMode === 'source' || viewMode === 'split') && (
            <div
              className={`${
                viewMode === 'split' ? 'w-[44%] border-r border-[var(--border-default)]' : 'w-full'
              } min-h-0 flex flex-col`}
            >
              <textarea
                ref={textareaRef}
                data-testid="notes-markdown-editor"
                value={markdown}
                onChange={(e) => {
                  suppressEditorPushRef.current = false;
                  setMarkdown(e.target.value);
                  setDirty(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    insertMarkdownSnippet('  ');
                  }
                }}
                spellCheck={false}
                placeholder="Markdown source..."
                className="flex-1 w-full p-5 resize-none outline-none font-mono-num text-[13px] leading-relaxed tactical-scroll"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          )}

          {(viewMode === 'wysiwyg' || viewMode === 'split') && (
            <div
              ref={paperScrollRef}
              data-testid="notes-wysiwyg-canvas"
              className={`${
                viewMode === 'split' ? 'w-[56%]' : 'w-full'
              } min-h-0 overflow-y-auto px-5 py-6 sm:px-10 sm:py-8 tactical-scroll`}
              style={{ backgroundColor: 'var(--bg-app)' }}
            >
              <div
                className="cs2-word-paper mx-auto max-w-[860px] min-h-full rounded-xl border px-3.5 py-4 sm:px-11 sm:py-9 shadow-sm"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-default)',
                }}
              >
                <EditorContent editor={editor} />
              </div>
            </div>
          )}
        </div>

        {/* Bottom Word Status Bar */}
        <div
          className="h-7 px-3.5 border-t flex items-center justify-between gap-2 text-[11px] shrink-0"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-muted)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0 truncate">
            <span className="font-mono-num">{activeSlug}.md</span>
            <span>·</span>
            <span>{outline.length} {tStudio(lang, 'chaptersUnit')}</span>
            {dirty && !saving && statusMsg?.kind !== 'err' && (
              <span className="text-[var(--accent)]">{lang === 'en' ? 'Unsaved changes' : '尚未保存'}</span>
            )}
            {statusMsg && (!dirty || statusMsg.kind === 'err') && (
              <span
                role="status"
                data-testid="notes-status-banner"
                className={`flex items-center gap-1 font-medium ${
                  statusMsg.kind === 'err' ? 'text-[var(--danger)]' : 'text-[#30A46C]'
                }`}
              >
                {statusMsg.kind === 'err' ? <CircleAlert size={13} /> : <Check size={13} />}
                {statusMsg.text}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0 font-mono-num">
            <span>{stats.words} {tStudio(lang, 'wordsUnit')}</span>
            <span className="hidden sm:inline">{stats.chars} {tStudio(lang, 'charsUnit')}</span>
            <span className="hidden sm:inline">{stats.lines} {tStudio(lang, 'linesUnit')}</span>
            <span className="hidden md:inline text-[var(--text-secondary)]">
              {tStudio(lang, 'statusHint')}
            </span>
          </div>
        </div>
      </div>

      {/* Built-In Image Bed Modal */}
      {imageModalOpen && (
        <div
          data-testid="image-bed-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setImageModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] rounded-xl border shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[var(--accent)]" />
                <h3 className="text-sm font-bold">{tStudio(lang, 'imageBedTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setImageModalOpen(false)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-2.5 border-b border-[var(--border-subtle)] flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImageModalTab('bed')}
                className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors ${
                  imageModalTab === 'bed'
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-secondary)]'
                }`}
              >
                {tStudio(lang, 'tabImageBed')} ({imageBedItems.length})
              </button>
              <button
                type="button"
                onClick={() => setImageModalTab('url')}
                className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors ${
                  imageModalTab === 'url'
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-secondary)]'
                }`}
              >
                {tStudio(lang, 'tabExternalUrl')}
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4 tactical-scroll">
              {imageModalTab === 'bed' ? (
                <>
                  {/* Upload Box */}
                  <div
                    className="p-4 rounded-lg border-2 border-dashed flex flex-col sm:flex-row items-center justify-between gap-3"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      <div className="font-semibold text-[var(--text-primary)] mb-0.5">
                        {tStudio(lang, 'uploadImageBtn')}
                      </div>
                      <div>{tStudio(lang, 'pasteHint')}</div>
                    </div>
                    <button
                      type="button"
                      disabled={imageUploading}
                      onClick={() => imageFileInputRef.current?.click()}
                      className="h-8 px-3.5 rounded text-xs font-semibold flex items-center gap-1.5 text-white shrink-0 disabled:opacity-60"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {imageUploading ? tStudio(lang, 'uploadingImage') : tStudio(lang, 'uploadImageBtn')}
                      </span>
                    </button>
                    <input
                      ref={imageFileInputRef}
                      data-testid="image-bed-file-input"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const list = e.target.files ? Array.from(e.target.files) : [];
                        if (list.length) {
                          void handleUploadImageFiles(list);
                          e.target.value = '';
                        }
                      }}
                    />
                  </div>

                  {/* Uploaded Images */}
                  <div>
                    <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-2">
                      {tStudio(lang, 'uploadedGallery')}
                    </div>
                    {imageBedItems.length === 0 ? (
                      <div className="p-4 rounded border border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
                        {tStudio(lang, 'noUploadedImages')}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {imageBedItems.map((item) => (
                          <div
                            key={item.name}
                            data-testid={`image-bed-item-${item.name}`}
                            onClick={() => insertImageIntoEditor(item.url, item.name)}
                            className="group rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] overflow-hidden cursor-pointer hover:border-[var(--accent)] transition-colors"
                          >
                            <div className="h-24 bg-[#141312] relative overflow-hidden">
                              <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void deleteFromBuiltinImageBed(item).then(refreshImageGallery);
                                }}
                                className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded bg-black/75 text-white flex items-center justify-center hover:text-[var(--danger)]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="px-2 py-1.5 text-[11px] font-medium truncate">
                              {item.name}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Bundled Map Vector Assets */}
                  <div>
                    <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider mb-2">
                      {tStudio(lang, 'mapGalleryTitle')}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {builtinMapsGallery.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`image-bed-map-${m.id}`}
                          onClick={() =>
                            insertImageIntoEditor(m.url, lang === 'en' ? m.labelEn : m.label)
                          }
                          className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] overflow-hidden text-left hover:border-[var(--accent)] transition-colors"
                        >
                          <div className="h-16 bg-[#141312]">
                            <img src={m.url} alt={m.label} className="w-full h-full object-cover" />
                          </div>
                          <div className="px-2 py-1 text-[11px] font-medium truncate">
                            {lang === 'en' ? m.labelEn : m.label}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3">
                  <input
                    autoFocus
                    value={extImgUrl}
                    onChange={(e) => setExtImgUrl(e.target.value)}
                    placeholder={tStudio(lang, 'extUrlPh')}
                    className="h-9 px-3 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs outline-none"
                  />
                  <input
                    value={extImgAlt}
                    onChange={(e) => setExtImgAlt(e.target.value)}
                    placeholder={tStudio(lang, 'extAltPh')}
                    className="h-9 px-3 rounded border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => insertImageIntoEditor(extImgUrl, extImgAlt)}
                    className="h-9 px-4 rounded text-xs font-semibold text-white self-end"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    {tStudio(lang, 'insertBtn')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
