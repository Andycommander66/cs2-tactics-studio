(function () {
  var DEFAULT_APP_URL = '/apps/cs2-tactics/index.html';
  var activeCleanup = null;

  function currentScheme() {
    var scheme = document.body.getAttribute('data-md-color-scheme');
    if (scheme === 'default' || scheme === 'slate') return scheme;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'default'
      : 'slate';
  }

  function detectPageLang(el) {
    var attr = el.getAttribute('data-lang');
    if (attr === 'en' || attr === 'zh') return attr;
    if (/^\/en(\/|$)/.test(window.location.pathname)) return 'en';
    return 'zh';
  }

  function buildIframeSrc(el) {
    var base = el.getAttribute('data-app') || DEFAULT_APP_URL;
    var params = new URLSearchParams();
    params.set('embed', '1');
    params.set('theme', currentScheme());
    params.set('lang', detectPageLang(el));

    var passKeys = ['mode', 'map', 'demo', 'strat', 'round', 't', 'style', 'src', 'present', 'lang'];
    for (var i = 0; i < passKeys.length; i++) {
      var k = passKeys[i];
      var val = el.getAttribute('data-' + k);
      if (val !== null && val !== '') {
        params.set(k, val);
      }
    }

    var hash = el.getAttribute('data-hash') || '';
    return base + '?' + params.toString() + hash;
  }

  function hideLoader(loader) {
    if (!loader || loader.dataset.hidden === '1') return;
    loader.dataset.hidden = '1';
    loader.classList.add('is-done');
    window.setTimeout(function () {
      if (loader.parentNode) loader.parentNode.removeChild(loader);
    }, 320);
  }

  function initTacticsEmbeds() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    var containers = document.querySelectorAll('.cs2-tactics-embed');
    if (!containers.length) return;

    var frames = [];
    var pending = new Map();
    var positions = new WeakMap();

    function dispose(item) {
      clearTimeout(item.timeout);
      clearTimeout(item.release);
      item.loader.remove();
      item.iframe.remove();
    }

    function release(el) {
      var item = frames.find(function (f) { return f.container === el; });
      if (!item || document.fullscreenElement === el || item.iframe.dataset.keepAlive) return;
      // A template or a hash-backed board can resume just like a URL-backed round.
      if (el.dataset.present !== '1' || el.dataset.mode !== 'strat') return;
      if (!item.iframe.contentDocument || item.iframe.contentDocument.querySelector('dialog[open]')) return;
      // Snapshot synchronously so the next mount resumes at the same playhead.
      item.iframe.dispatchEvent(new Event('cs2-snapshot'));
      if (item.iframe.dataset.playhead) positions.set(el, {
        t: item.iframe.dataset.playhead,
        pair: item.iframe.dataset.pair,
        guide: item.iframe.dataset.guide,
      });
      dispose(item);
      frames.splice(frames.indexOf(item), 1);
    }

    function mount(el) {
      if (el.querySelector('iframe') || el.closest('details:not([open])')) return;
      var height = el.getAttribute('data-height') || '640px';
      var lang = detectPageLang(el);
      el.style.height = height;
      el.innerHTML = '';

      var loader = document.createElement('div');
      loader.className = 'cs2-frame-loader';
      loader.innerHTML =
        '<div class="cs2-frame-radar"><span class="cs2-frame-ring"></span></div>' +
        '<span>' + (lang === 'en' ? 'Loading 2D Radar...' : '正在载入 2D 战术雷达...') + '</span>';

      var iframe = document.createElement('iframe');
      iframe.className = 'cs2-tactics-iframe';
      var url = new URL(buildIframeSrc(el), document.baseURI);
      if (positions.has(el)) {
        var saved = positions.get(el);
        url.searchParams.set('t', saved.t);
        if (saved.pair) {
          url.searchParams.set('pair', saved.pair);
          url.searchParams.set('guide', saved.guide);
        }
      }
      iframe.src = url.href;
      iframe.setAttribute('allow', 'fullscreen');
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute('title', el.getAttribute('data-title') || 'CS2 Tactical Studio');

      iframe.addEventListener('load', function () {
        clearTimeout(item.timeout);
        item.timeout = setTimeout(function () { hideLoader(loader); }, 250);
      });
      var item = { container: el, iframe: iframe, loader: loader };
      item.timeout = setTimeout(function () { hideLoader(loader); }, 3500);

      el.appendChild(loader);
      el.appendChild(iframe);
      frames.push(item);
    }

    // While moving down a long playbook, only start the app once the page
    // settles. A deliberate pointer press always opens the board immediately.
    var longList = containers.length > 6;
    var lastScroll = -Infinity;
    function onScroll() { lastScroll = performance.now(); }
    function enqueue(el) {
      function ready() {
        var delay = 275 - (performance.now() - lastScroll);
        if (delay > 0) {
          pending.set(el, setTimeout(ready, Math.ceil(delay)));
          return;
        }
        pending.delete(el);
        mount(el);
      }
      pending.set(el, setTimeout(ready, 100));
    }
    function onBoardPress(ev) {
      var el = ev.target.closest && ev.target.closest('.cs2-tactics-embed');
      if (!el || !pending.has(el)) return;
      clearTimeout(pending.get(el));
      pending.delete(el);
      mount(el);
    }
    if (longList) {
      window.addEventListener('scroll', onScroll, { passive: true });
      document.addEventListener('pointerdown', onBoardPress, true);
    }

    // Collapsed playbook rounds must not boot a full React app each.
    var nearby = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var el = entry.target;
        var item = frames.find(function (f) { return f.container === el; });
        if (item) clearTimeout(item.release);
        clearTimeout(pending.get(el));
        pending.delete(el);
        if (entry.isIntersecting && !item) {
          // Skip transient boards while flinging through long open playbooks.
          if (longList && el.dataset.present === '1') enqueue(el);
          else mount(el);
        } else if (!entry.isIntersecting && item) item.release = setTimeout(function () { release(el); }, 450);
      });
    }, { rootMargin: longList ? '12px 0px' : '240px 0px' });
    function onToggle(event) {
      var details = event.target;
      if (details.tagName !== 'DETAILS') return;
      details.querySelectorAll('.cs2-tactics-embed').forEach(function (el) {
        if (details.open) {
          if (!nearby) mount(el);
          else {
            nearby.unobserve(el);
            nearby.observe(el);
          }
          return;
        }
        // Only dispose untouched presentations.
        release(el);
      });
    }
    document.addEventListener('toggle', onToggle, true);
    containers.forEach(function (el) {
      el.style.height = el.getAttribute('data-height') || '640px';
      if (nearby) nearby.observe(el);
      else mount(el);
    });

    function broadcastTheme() {
      var theme = currentScheme();
      frames.forEach(function (item) {
        try {
          item.iframe.contentWindow.postMessage(
            { type: 'cs2-tactics:theme', theme: theme },
            '*'
          );
        } catch (e) {}
      });
    }

    var observer = new MutationObserver(broadcastTheme);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-md-color-scheme'],
    });

    function onMessage(ev) {
      if (!ev.data || typeof ev.data !== 'object') return;
      var matched = frames.find(function (f) {
        return f.iframe.contentWindow === ev.source;
      });
      if (!matched) return;

      if (ev.data.type === 'cs2-tactics:ready') {
        hideLoader(matched.loader);
        matched.iframe.contentWindow.postMessage({ type: 'cs2-tactics:theme', theme: currentScheme() }, '*');
        try {
          matched.iframe.contentWindow.postMessage(
            { type: 'cs2-tactics:fullscreen-state', active: document.fullscreenElement === matched.container },
            '*'
          );
        } catch (e) {}
      } else if (ev.data.type === 'cs2-tactics:fullscreen') {
        var target = matched.container;
        if (!document.fullscreenElement) {
          target.requestFullscreen && target.requestFullscreen();
        } else {
          document.exitFullscreen && document.exitFullscreen();
        }
      }
    }

    function onFsChange() {
      frames.forEach(function (item) {
        try {
          item.iframe.contentWindow.postMessage(
            { type: 'cs2-tactics:fullscreen-state', active: document.fullscreenElement === item.container },
            '*'
          );
        } catch (e) {}
      });
    }

    window.addEventListener('message', onMessage);
    document.addEventListener('fullscreenchange', onFsChange);

    activeCleanup = function () {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('pointerdown', onBoardPress, true);
      if (nearby) nearby.disconnect();
      document.removeEventListener('toggle', onToggle, true);
      pending.forEach(function (timer) { clearTimeout(timer); });
      frames.forEach(dispose);
      window.removeEventListener('message', onMessage);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }

  if (typeof window.document$ !== 'undefined' && typeof window.document$.subscribe === 'function') {
    window.document$.subscribe(initTacticsEmbeds);
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTacticsEmbeds);
  } else {
    initTacticsEmbeds();
  }
})();
