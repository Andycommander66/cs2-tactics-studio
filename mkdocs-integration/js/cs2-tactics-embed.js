(function () {
  var DEFAULT_APP_URL = window.CS2_TACTICS_APP_URL || '/apps/cs2-tactics/index.html';
  var activeCleanup = null;

  function currentScheme() {
    var scheme = document.body.getAttribute('data-md-color-scheme');
    return scheme === 'default' ? 'light' : 'dark';
  }

  function buildIframeSrc(el) {
    var base = el.getAttribute('data-app') || DEFAULT_APP_URL;
    var params = new URLSearchParams();
    params.set('embed', '1');
    params.set('theme', currentScheme());

    var passKeys = ['mode', 'map', 'demo', 'strat', 'round', 't', 'style', 'src'];
    for (var i = 0; i < passKeys.length; i++) {
      var k = passKeys[i];
      var v = el.getAttribute('data-' + k);
      if (v) params.set(k, v);
    }

    var hash = el.getAttribute('data-hash') || '';
    return base + '?' + params.toString() + hash;
  }

  function initTacticsEmbeds() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    var containers = document.querySelectorAll('.cs2-tactics-embed');
    if (!containers.length) return;

    var frames = [];

    containers.forEach(function (el) {
      var height = el.getAttribute('data-height') || '640px';
      el.style.height = height;
      el.innerHTML = '';

      var iframe = document.createElement('iframe');
      iframe.className = 'cs2-tactics-iframe';
      iframe.src = buildIframeSrc(el);
      iframe.setAttribute('allow', 'fullscreen');
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute('title', el.getAttribute('data-title') || 'CS2 Tactical Studio');

      el.appendChild(iframe);
      frames.push({ container: el, iframe: iframe });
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

    var observer = new MutationObserver(function () {
      broadcastTheme();
    });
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
        broadcastTheme();
      } else if (ev.data.type === 'cs2-tactics:fullscreen') {
        var target = matched.container;
        if (!document.fullscreenElement) {
          target.requestFullscreen && target.requestFullscreen();
        } else {
          document.exitFullscreen && document.exitFullscreen();
        }
      }
    }

    window.addEventListener('message', onMessage);

    activeCleanup = function () {
      observer.disconnect();
      window.removeEventListener('message', onMessage);
    };
  }

  // Material for MkDocs 9.6.8 instant navigation hook
  if (typeof window.document$ !== 'undefined' && typeof window.document$.subscribe === 'function') {
    window.document$.subscribe(initTacticsEmbeds);
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTacticsEmbeds);
  } else {
    initTacticsEmbeds();
  }
})();
