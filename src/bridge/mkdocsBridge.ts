import { normalizeMapId } from '../data/maps';
import type { MapRenderStyle } from '../types/map';
import {
  useStudioStore,
  type NotesViewMode,
  type StudioMode,
  type ThemeMode,
} from '../store/useStudioStore';
import { decodeStratFromHash, fetchDemoAsset, validateStratDocument, validateReplay } from '../utils/demoLoader';

export function initMkDocsBridge(): () => void {
  const store = useStudioStore.getState();

  const applyTheme = (raw?: string | null) => {
    if (!raw) return;
    const normalized: ThemeMode =
      raw === 'light' || raw === 'default' ? 'light' : 'dark';
    useStudioStore.getState().setTheme(normalized);
  };

  // 1. Parse URL search params
  const params = new URLSearchParams(window.location.search);
  const embed = params.get('embed') === '1' || window.self !== window.top;
  store.setIsEmbed(embed);
  const initialFs = Boolean(document.fullscreenElement);
  store.setIsFullscreen(initialFs);

  const urlTheme = params.get('theme');
  if (urlTheme) {
    applyTheme(urlTheme);
  } else {
    // Try same-origin Material for MkDocs parent attribute
    try {
      const parentScheme = window.parent?.document?.body?.getAttribute('data-md-color-scheme');
      if (parentScheme) applyTheme(parentScheme);
    } catch {
      // Cross-origin iframe: rely on postMessage
    }
  }

  const langParam = params.get('lang');
  if (langParam === 'en' || langParam === 'zh') {
    store.setLang(langParam);
  } else {
    try {
      const parentPath = window.parent?.location?.pathname || '';
      if (/^\/en(\/|$)/.test(parentPath)) store.setLang('en');
    } catch {
      // ignore cross-origin
    }
  }

  const modeParam = params.get('mode');
  if (modeParam === 'strat' || modeParam === 'replay' || modeParam === 'notes') {
    store.setMode(modeParam as StudioMode);
  }

  if (params.get('hub') === '1' && modeParam === 'strat' && !params.has('present')) {
    store.setLeftPanelOpen(window.innerWidth >= 640);
    store.setRightPanelOpen(window.innerWidth >= 1024);
  }

  const noteParam = params.get('note');
  if (noteParam) {
    store.setInitialNoteSlug(noteParam);
    if (!modeParam) store.setMode('notes');
  }

  const viewParam = params.get('view');
  if (viewParam === 'wysiwyg' || viewParam === 'source' || viewParam === 'split') {
    store.setInitialNoteView(viewParam as NotesViewMode);
  } else if (viewParam === 'preview') {
    store.setInitialNoteView('wysiwyg');
  } else if (viewParam === 'edit') {
    store.setInitialNoteView('source');
  }

  const mapParam = params.get('map');
  if (mapParam) {
    const map = normalizeMapId(mapParam);
    const preset = modeParam === 'strat' && !params.has('src') && !params.has('strat')
      ? store.strats.find(s => s.map === map) : null;
    if (preset) store.selectStrat(preset.id);
    else store.setMapId(map);
  }

  const styleParam = params.get('style');
  if (styleParam === 'vector' || styleParam === 'official') {
    store.setMapStyle(styleParam as MapRenderStyle);
  }

  const stratIdParam = params.get('strat');
  if (stratIdParam) {
    const match = useStudioStore
      .getState()
      .strats.find((s) => s.id === stratIdParam);
    if (match) {
      useStudioStore.getState().selectStrat(match.id);
    }
  }

  const demoIdParam = params.get('demo');
  if (demoIdParam) {
    const roundParam = Number(params.get('round'));
    Promise.resolve(useStudioStore.getState().selectDemo(demoIdParam))
      .then(() => {
        if (roundParam > 0) {
          const st = useStudioStore.getState();
          const demo = st.demos.find((d) => d.id === demoIdParam);
          const idx = demo ? demo.rounds.findIndex((r) => r.number === roundParam) : -1;
          if (idx >= 0) st.selectRound(idx);
        }
      })
      .catch(() => {});
  }

  // Load external demo/strat URL if ?src=... is passed
  let externalReady = false;
  let externalId = '';
  const controller = new AbortController();
  // Early notes used ../assets/strats relative to a different workbench depth.
  const srcParam = params.get('src')?.replace(/^\.\.\/assets\/strats\//, '/assets/strats/');
  if (srcParam) {
    if (modeParam === 'strat' || srcParam.includes('strat')) {
      fetch(srcParam, { signal:controller.signal })
        .then((r) => r.ok ? r.json() : null)
        .then(async (strat) => {
          if (controller.signal.aborted) return;
          if (strat && strat.version === 1 && Array.isArray(strat.actors)) {
            // Viewing a round must not serialize it into the user's saved playbook.
            useStudioStore.getState().addOrActivateStrat(validateStratDocument(strat), !embed);
            externalId = strat.id;
            externalReady = true;
            const tParam = Number(params.get('t'));
            if (!Number.isNaN(tParam)) {
              useStudioStore.getState().setStratCurrentTime(tParam);
            }
            const pair = params.get('pair');
            if (pair === 'both' || pair === 'CT' || pair === 'T') {
              const {loadPair} = await import('../engine/pairedReview');
              const paired = await loadPair(strat, useStudioStore.getState().lang === 'en', controller.signal);
              const now = useStudioStore.getState();
              if (controller.signal.aborted || now.activeStratId !== externalId || now.mode !== 'strat' ||
                  now.stratViewMode !== 'present' || now.isPlaying || now.strats.find(d=>d.id===externalId) !== strat) return;
              now.addOrActivateStrat(paired, false);
              useStudioStore.setState({ reviewSide:pair, rightPanelOpen:params.get('guide') !== '0',
                stratCurrentTime:now.stratCurrentTime });
            }
          }
        })
        .catch(() => {});
    } else {
      fetchDemoAsset(srcParam)
        .then((demo) => {
          useStudioStore.getState().addOrActivateDemo(validateReplay(demo));
          const roundParam = Number(params.get('round'));
          if (roundParam > 0) {
            const idx = demo.rounds.findIndex((r) => r.number === roundParam);
            if (idx >= 0) useStudioStore.getState().selectRound(idx);
          }
        })
        .catch(() => {});
    }
  }

  // Decode shared strat from URL hash (#s=...)
  const hashStrat = decodeStratFromHash(window.location.hash);
  if (hashStrat) {
    useStudioStore.getState().addOrActivateStrat(hashStrat, !embed);
  }

  if (modeParam === 'strat' && !srcParam) {
    externalId = useStudioStore.getState().activeStratId;
    externalReady = true;
  }

  const tParam = Number(params.get('t'));
  if (!Number.isNaN(tParam) && params.has('t') && modeParam === 'strat') {
    useStudioStore.getState().setStratCurrentTime(tParam);
  }

  if (params.get('present') === '1') {
    const s = useStudioStore.getState();
    s.setStratViewMode('present');
    s.setLeftPanelOpen(false);
    s.setRightPanelOpen(!!s.strats.find(d => d.id === s.activeStratId)?.review);
  }

  // 2. Listen for postMessage from MkDocs host
  const onMessage = (ev: MessageEvent) => {
    const data = ev.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'cs2-tactics:theme') {
      applyTheme(data.theme || data.scheme);
    } else if (data.type === 'cs2-tactics:lang' && (data.lang === 'zh' || data.lang === 'en')) {
      useStudioStore.getState().setLang(data.lang);
    } else if (data.type === 'cs2-tactics:fullscreen-state' && typeof data.active === 'boolean') {
      useStudioStore.getState().setIsFullscreen(data.active || Boolean(document.fullscreenElement));
    } else if (data.type === 'cs2-tactics:load-strat' && data.strat) {
      useStudioStore.getState().addOrActivateStrat(validateStratDocument(data.strat), !embed);
    } else if (data.type === 'cs2-tactics:load-demo' && data.demo) {
      useStudioStore.getState().addOrActivateDemo(data.demo);
    } else if (data.type === 'cs2-tactics:seek' && typeof data.t === 'number') {
      useStudioStore.getState().setStratCurrentTime(data.t);
    }
  };
  window.addEventListener('message', onMessage);

  // Also observe same-origin parent body[data-md-color-scheme] directly
  let parentObserver: MutationObserver | null = null;
  try {
    const parentBody = window.parent?.document?.body;
    // Managed embeds already receive theme broadcasts. A parent-owned observer
    // would keep detached iframe documents and their React trees alive.
    if (parentBody && window.self !== window.top && !window.frameElement?.classList.contains('cs2-tactics-iframe')) {
      parentObserver = new MutationObserver(() => {
        const scheme = parentBody.getAttribute('data-md-color-scheme');
        if (scheme) applyTheme(scheme);
      });
      parentObserver.observe(parentBody, {
        attributes: true,
        attributeFilter: ['data-md-color-scheme'],
      });
    }
  } catch {
    // Ignore cross-origin
  }

  const onFsChange = () => {
    useStudioStore.getState().setIsFullscreen(Boolean(document.fullscreenElement));
  };
  document.addEventListener('fullscreenchange', onFsChange);

  // Keep editors and changed documents alive even after switching back to presentation.
  const frame = params.get('present') === '1' ? window.frameElement : null;
  const snapshot = () => {
    if (frame && externalReady) {
      const s = useStudioStore.getState();
      frame.setAttribute('data-playhead', String(s.stratCurrentTime));
      if (s.activeStratId === 'paired-' + externalId) {
        frame.setAttribute('data-pair', s.reviewSide);
        frame.setAttribute('data-guide', s.rightPanelOpen ? '1' : '0');
      }
    }
  };
  frame?.addEventListener('cs2-snapshot', snapshot);
  const unsubscribe = frame && useStudioStore.subscribe((state, prev) => {
    // A read-only comparison can be restored from the same source and clock.
    // Any edits (including author annotations) keep the live editor in place.
    const focus = state.activeStratId;
    if (focus !== prev.activeStratId || state.mode !== prev.mode) {
      const reviewing = state.mode === 'strat' && state.strats.find(d => d.id === focus)?.review;
      if (reviewing) frame.setAttribute('data-review', 'active');
      else frame.removeAttribute('data-review');
    }
    const switchedView = focus !== prev.activeStratId &&
      (focus === externalId || (focus === 'paired-' + externalId && state.strats.find(d=>d.id===focus)?.review?.source === 'legacy-pair'));
    if (state.mode !== 'strat' || state.stratViewMode !== 'present' || state.isRecordingVideo ||
        (externalReady && !switchedView && (state.strats !== prev.strats || state.activeStratId !== prev.activeStratId))) {
      frame.setAttribute('data-keep-alive', '1');
    }
  });

  // Notify host that studio is ready
  if (window.self !== window.top) {
    window.parent.postMessage({ type: 'cs2-tactics:ready' }, '*');
  }

  return () => {
    controller.abort();
    window.removeEventListener('message', onMessage);
    document.removeEventListener('fullscreenchange', onFsChange);
    parentObserver?.disconnect();
    frame?.removeEventListener('cs2-snapshot', snapshot);
    unsubscribe?.();
  };
}

export function requestHostFullscreen(): void {
  if (window.self !== window.top) {
    window.parent.postMessage({ type: 'cs2-tactics:fullscreen' }, '*');
    return;
  }
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

export function navigateHostWithTransition(
  href: string,
  e?: {
    preventDefault: () => void;
    defaultPrevented?: boolean;
    button?: number;
    metaKey?: boolean;
    ctrlKey?: boolean;
    shiftKey?: boolean;
    altKey?: boolean;
  }
): void {
  if (e && (e.defaultPrevented || (e.button !== undefined && e.button !== 0) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
    return;
  }
  e?.preventDefault();
  if (typeof window === 'undefined') return;
  const targetUrl = new URL(href, window.location.href).href;
  if (window.self !== window.top) {
    try {
      const topNav = (window.top as unknown as { __cs2Navigate?: (u: string) => boolean })?.__cs2Navigate;
      if (typeof topNav === 'function' && topNav(targetUrl)) return;
    } catch {
      // Cross-origin fallback via postMessage
    }
    try {
      window.parent.postMessage({ type: 'cs2-tactics:navigate', href: targetUrl }, '*');
      return;
    } catch {
      // Direct fallback below
    }
    try {
      window.top!.location.href = targetUrl;
      return;
    } catch {
      window.location.href = targetUrl;
      return;
    }
  }
  const nav = (window as unknown as { __cs2Navigate?: (u: string) => boolean }).__cs2Navigate;
  if (typeof nav === 'function' && nav(targetUrl)) return;
  window.location.href = targetUrl;
}
