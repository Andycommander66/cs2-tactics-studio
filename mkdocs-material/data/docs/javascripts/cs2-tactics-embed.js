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
    var timers = [];

    containers.forEach(function (el) {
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
      iframe.src = buildIframeSrc(el);
      iframe.setAttribute('allow', 'fullscreen');
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute('title', el.getAttribute('data-title') || 'CS2 Tactical Studio');

      iframe.addEventListener('load', function () {
        timers.push(window.setTimeout(function () { hideLoader(loader); }, 250));
      });
      timers.push(window.setTimeout(function () { hideLoader(loader); }, 3500));

      el.appendChild(loader);
      el.appendChild(iframe);
      frames.push({ container: el, iframe: iframe, loader: loader });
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
        broadcastTheme();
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
      timers.forEach(function (t) { window.clearTimeout(t); });
      observer.disconnect();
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
