(function () {
  var activeCleanup = null;
  var LOCAL_NOTES_KEY = 'cs2_tactics_custom_notes_v1';
  var REMOVED_NOTES_KEY = 'cs2_removed_templates_v1';
  var HIDDEN_NOTES_KEY = 'cs2_tactics_hidden_notes_v1';
  var NOTES_CHANNEL = 'cs2-tactics-notes-sync';
  var FEATURED_SLUGS = {
    dust2: true,
    mirage: true,
    nuke: true,
    inferno: true,
    ancient: true,
    anubis: true,
    train: true,
    overpass: true,
    vertigo: true,
    'api-and-schema': true,
  };

  var MAP_LABELS = {
    de_dust2: 'Dust2',
    de_mirage: 'Mirage',
    de_nuke: 'Nuke',
    de_inferno: 'Inferno',
    de_ancient: 'Ancient',
    de_anubis: 'Anubis',
    de_train: 'Train',
    de_overpass: 'Overpass',
    de_vertigo: 'Vertigo',
    general: '通用',
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function mapAssetId(mapId) {
    return MAP_LABELS[mapId] && mapId !== 'general' ? mapId : 'de_mirage';
  }

  // Search input and map pills re-render repeatedly. Parse drafts once per update,
  // retaining only the small fields used by the public menu.
  var draftIndex = null;
  function readLocalCustomNotes() {
    if (draftIndex) return draftIndex;
    try {
      var raw = window.localStorage ? window.localStorage.getItem(LOCAL_NOTES_KEY) : null;
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      draftIndex = arr.filter(function (n) { return n && n.slug && n.title; }).map(function (n) {
        return { slug: n.slug, title: n.title, map: n.map, summary: n.summary, hidden: n.hidden, source: n.source };
      });
      return draftIndex;
    } catch (e) {
      return [];
    }
  }

  function readLocalHiddenMap() {
    try {
      var raw = window.localStorage ? window.localStorage.getItem(HIDDEN_NOTES_KEY) : null;
      if (!raw) return {};
      var obj = JSON.parse(raw);
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch (e) {
      return {};
    }
  }

  function initCs2Motion() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }

    var prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cleanups = [];
    var isEnRoute = /^\/en(\/|$)/.test(window.location.pathname);

    function registerCleanup() {
      activeCleanup = function () {
        cleanups.forEach(function (fn) {
          try {
            fn();
          } catch (e) {}
        });
      };
    }

    // 0A. First-Visit Boot Splash Dismissal
    (function handleBootSplash() {
      var d = document.documentElement;
      if (!d.classList.contains('cs2-boot-active')) return;
      try {
        window.sessionStorage.setItem('cs2_boot_seen', '1');
      } catch (e) {}
      var splash = document.getElementById('cs2-boot-splash');
      var dismissed = false;
      function dismiss() {
        if (dismissed) return;
        dismissed = true;
        if (splash) splash.classList.add('is-leaving');
        var t2 = window.setTimeout(function () {
          d.classList.remove('cs2-boot-active');
        }, 460);
        cleanups.push(function () { window.clearTimeout(t2); });
      }
      var tMin = window.setTimeout(function () {
        if (document.readyState === 'complete') {
          dismiss();
        } else {
          window.addEventListener('load', dismiss, { once: true });
        }
      }, 660);
      var tMax = window.setTimeout(dismiss, 1150);
      cleanups.push(function () {
        window.clearTimeout(tMin);
        window.clearTimeout(tMax);
      });
    })();

    // 0B. Slim Top Route Loader Bar
    var routeLoader = document.getElementById('cs2-route-loader');
    if (routeLoader) {
      routeLoader.classList.remove('is-loading');
      routeLoader.classList.add('is-done');
      var rlClear = window.setTimeout(function () {
        routeLoader.classList.remove('is-done');
      }, 260);
      var onInternalNavClick = function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
        var href = a.getAttribute('href') || '';
        if (!href || href.charAt(0) === '#' || href.indexOf('javascript:') === 0) return;
        try {
          var nextUrl = new URL(href, window.location.href);
          if (nextUrl.origin === window.location.origin && nextUrl.pathname !== window.location.pathname) {
            routeLoader.classList.remove('is-done');
            routeLoader.classList.add('is-loading');
          }
        } catch (err) {}
      };
      var onBeforeUnload = function () {
        routeLoader.classList.remove('is-done');
        routeLoader.classList.add('is-loading');
      };
      document.addEventListener('click', onInternalNavClick, true);
      window.addEventListener('beforeunload', onBeforeUnload);
      cleanups.push(function () {
        window.clearTimeout(rlClear);
        document.removeEventListener('click', onInternalNavClick, true);
        window.removeEventListener('beforeunload', onBeforeUnload);
      });
    }

    // 0C. Floating Language Feedback Toast
    function showLangToast(text) {
      var toast = document.getElementById('cs2-lang-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'cs2-lang-toast';
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        document.body.appendChild(toast);
      }
      toast.innerHTML = '<span class="cs2-lang-toast-dot" aria-hidden="true"></span><span>' + escapeHtml(text) + '</span>';
      toast.classList.add('is-visible');
      if (toast._hideTimer) window.clearTimeout(toast._hideTimer);
      toast._hideTimer = window.setTimeout(function () {
        toast.classList.remove('is-visible');
      }, 2400);
    }

    // 0D. Seamless Bilingual Localization & Position Preservation
    function setTextPreservingChildren(el, nextText) {
      if (!el) return;
      var updated = false;
      for (var i = 0; i < el.childNodes.length; i++) {
        var node = el.childNodes[i];
        if (node.nodeType === 3 && node.textContent && node.textContent.trim()) {
          node.textContent = '\n      ' + nextText + '\n    ';
          updated = true;
          break;
        }
      }
      if (!updated) el.textContent = nextText;
    }

    var tabsLinksEarly = Array.prototype.slice.call(document.querySelectorAll('.md-tabs__link'));
    var curPageNorm = (window.location.pathname || '/').replace(/index\.html$/, '') || '/';
    if (curPageNorm !== '/' && !curPageNorm.endsWith('/')) curPageNorm += '/';

    function resolveHrefPath(rawHref) {
      try {
        var p = new URL(rawHref || '', window.location.href).pathname.replace(/index\.html$/, '') || '/';
        if (p !== '/' && !p.endsWith('/')) p += '/';
        return p;
      } catch (e) {
        return rawHref || '/';
      }
    }

    if (isEnRoute) {
      var tabMap = {
        '主页': ['Home', '/en/'],
        '标签': ['Tags', '/en/tag/'],
        'CS2': ['CS2', '/en/cs2/'],
        '数据与API': ['API & Schema', '/en/api/'],
      };
      tabsLinksEarly.forEach(function (a) {
        var raw = (a.textContent || '').trim();
        var mappedTab = tabMap[raw];
        var nextLabel = mappedTab ? mappedTab[0] : raw;
        var rawHref = mappedTab ? mappedTab[1] : (a.getAttribute('href') || '');
        if (mappedTab) {
          a.textContent = nextLabel;
          a.setAttribute('href', rawHref);
        }
        var nextHref = resolveHrefPath(rawHref);
        var liTab = a.closest ? a.closest('.md-tabs__item') : null;
        if (liTab && (nextLabel === 'Home' || nextLabel === 'Tags' || nextLabel === 'CS2' || nextLabel === 'API & Schema')) {
          var tabActive =
            (nextHref === '/en/' && curPageNorm === '/en/') ||
            (nextHref === '/en/tag/' && curPageNorm === '/en/tag/') ||
            (nextHref === '/en/cs2/' && curPageNorm.indexOf('/en/cs2/') === 0) ||
            (nextHref === '/en/api/' && curPageNorm.indexOf('/en/api/') === 0);
          liTab.classList.toggle('md-tabs__item--active', tabActive);
        }
      });
      var navMap = {
        '主页': ['Home', '/en/'],
        '标签': ['Tags', '/en/tag/'],
        'CS2': ['CS2', '/en/cs2/'],
        'CS2 战术中心': ['CS2 Hub', '/en/cs2/'],
        '全视口战术工作台': ['Workbench', '/en/cs2/tactics/'],
        '战术笔记编辑器': ['Notes Studio', '/en/cs2/editor/'],
        'Dust2战术': ['Dust II Playbook', '/en/cs2/dust2/'],
        'Mirage战术': ['Mirage Playbook', '/en/cs2/mirage/'],
        'Nuke战术': ['Nuke Playbook', '/en/cs2/nuke/'],
        'Inferno战术': ['Inferno Playbook', '/en/cs2/inferno/'],
        'Ancient战术': ['Ancient Playbook', '/en/cs2/ancient/'],
        'Anubis战术': ['Anubis Playbook', '/en/cs2/anubis/'],
        'Train战术': ['Train Playbook', '/en/cs2/train/'],
        'Overpass战术': ['Overpass Playbook', '/en/cs2/overpass/'],
        'Vertigo战术': ['Vertigo Playbook', '/en/cs2/vertigo/'],
        '数据与API': ['API & Schema', '/en/api/'],
        '数据格式与 API 文档': ['API & Schema', '/en/api/'],
        'AI Skill 集成指南': ['AI Skills Integration', '/en/api/skills/'],
      };
      var navLinks = Array.prototype.slice.call(document.querySelectorAll('.md-nav--primary a.md-nav__link'));
      navLinks.forEach(function (a) {
        var txt = (a.textContent || '').trim();
        var item = navMap[txt];
        var rawHref = item ? item[1] : (a.getAttribute('href') || '');
        if (item) {
          var ell = a.querySelector('.md-ellipsis');
          if (ell) ell.textContent = item[0];
          else a.textContent = item[0];
          a.setAttribute('href', item[1]);
        }
        var nextHref = resolveHrefPath(rawHref);
        var active =
          curPageNorm === nextHref ||
          (nextHref === '/en/cs2/' && curPageNorm.indexOf('/en/cs2/') === 0) ||
          (nextHref === '/en/api/' && curPageNorm.indexOf('/en/api/') === 0);
        a.classList.toggle('md-nav__link--active', active);
        var liNav = a.closest ? a.closest('li.md-nav__item') : null;
        if (liNav && !liNav.classList.contains('md-nav__item--nested')) {
          liNav.classList.toggle('md-nav__item--active', curPageNorm === nextHref);
        }
      });
      var nestedItems = Array.prototype.slice.call(document.querySelectorAll('.md-nav--primary li.md-nav__item--nested'));
      nestedItems.forEach(function (nLi) {
        var childAnchors = Array.prototype.slice.call(nLi.querySelectorAll('a.md-nav__link'));
        var isApiGroup = childAnchors.some(function (ca) {
          return resolveHrefPath(ca.getAttribute('href') || '').indexOf('/en/api/') === 0;
        });
        var isCs2Group = !isApiGroup && childAnchors.some(function (ca) {
          return resolveHrefPath(ca.getAttribute('href') || '').indexOf('/en/cs2/') === 0;
        });
        var shouldOpen =
          (isCs2Group && curPageNorm.indexOf('/en/cs2/') === 0) ||
          (isApiGroup && curPageNorm.indexOf('/en/api/') === 0);
        nLi.classList.toggle('md-nav__item--active', shouldOpen);
        nLi.classList.toggle('md-nav__item--section', shouldOpen);
        var navToggle = nLi.querySelector('input.md-nav__toggle');
        if (navToggle) navToggle.checked = shouldOpen;
      });
      var searchInputTop = document.querySelector('.md-search__input');
      if (searchInputTop) {
        searchInputTop.setAttribute('placeholder', 'Search');
        searchInputTop.setAttribute('aria-label', 'Search');
      }
      var tocTitle = document.querySelector('.md-nav--secondary .md-nav__title');
      if (tocTitle && (tocTitle.textContent || '').trim() === '目录') {
        setTextPreservingChildren(tocTitle, 'On this page');
      }
    } else {
      var zhTabMap = {
        'Home': ['主页', '/'],
        'Tags': ['标签', '/tag/'],
        'CS2': ['CS2', '/cs2/'],
        'API & Schema': ['数据与API', '/api/'],
      };
      tabsLinksEarly.forEach(function (a) {
        var raw = (a.textContent || '').trim();
        var mappedTab = zhTabMap[raw];
        var nextLabel = mappedTab ? mappedTab[0] : raw;
        var rawHref = mappedTab ? mappedTab[1] : (a.getAttribute('href') || '');
        if (mappedTab) {
          a.textContent = nextLabel;
          a.setAttribute('href', rawHref);
        }
        var nextHref = resolveHrefPath(rawHref);
        var liTab = a.closest ? a.closest('.md-tabs__item') : null;
        if (liTab && (nextLabel === '主页' || nextLabel === '标签' || nextLabel === 'CS2' || nextLabel === '数据与API')) {
          var tabActive =
            (nextHref === '/' && curPageNorm === '/') ||
            (nextHref === '/tag/' && curPageNorm === '/tag/') ||
            (nextHref === '/cs2/' && curPageNorm.indexOf('/cs2/') === 0) ||
            (nextHref === '/api/' && curPageNorm.indexOf('/api/') === 0);
          liTab.classList.toggle('md-tabs__item--active', tabActive);
        }
      });
      var zhNavMap = {
        'Home': ['主页', '/'],
        'Tags': ['标签', '/tag/'],
        'CS2': ['CS2', '/cs2/'],
        'CS2 Hub': ['CS2 战术中心', '/cs2/'],
        'Workbench': ['全视口战术工作台', '/cs2/tactics/'],
        'Notes Studio': ['战术笔记编辑器', '/cs2/editor/'],
        'Dust II Playbook': ['Dust2战术', '/cs2/dust2/'],
        'Mirage Playbook': ['Mirage战术', '/cs2/mirage/'],
        'Nuke Playbook': ['Nuke战术', '/cs2/nuke/'],
        'Inferno Playbook': ['Inferno战术', '/cs2/inferno/'],
        'Ancient Playbook': ['Ancient战术', '/cs2/ancient/'],
        'Anubis Playbook': ['Anubis战术', '/cs2/anubis/'],
        'Train Playbook': ['Train战术', '/cs2/train/'],
        'Overpass Playbook': ['Overpass战术', '/cs2/overpass/'],
        'Vertigo Playbook': ['Vertigo战术', '/cs2/vertigo/'],
        'API & Schema': ['数据与API', '/api/'],
        'AI Skills Integration': ['AI Skill 集成指南', '/api/skills/'],
      };
      var zhNavLinks = Array.prototype.slice.call(document.querySelectorAll('.md-nav--primary a.md-nav__link'));
      zhNavLinks.forEach(function (a) {
        var txt = (a.textContent || '').trim();
        var item = zhNavMap[txt];
        var rawHref = item ? item[1] : (a.getAttribute('href') || '');
        if (item) {
          var ell = a.querySelector('.md-ellipsis');
          if (ell) ell.textContent = item[0];
          else a.textContent = item[0];
          a.setAttribute('href', item[1]);
        }
        var nextHref = resolveHrefPath(rawHref);
        var active =
          curPageNorm === nextHref ||
          (nextHref === '/cs2/' && curPageNorm.indexOf('/cs2/') === 0) ||
          (nextHref === '/api/' && curPageNorm.indexOf('/api/') === 0);
        a.classList.toggle('md-nav__link--active', active);
        var liNav = a.closest ? a.closest('li.md-nav__item') : null;
        if (liNav && !liNav.classList.contains('md-nav__item--nested')) {
          liNav.classList.toggle('md-nav__item--active', curPageNorm === nextHref);
        }
      });
      var zhSearchTop = document.querySelector('.md-search__input');
      if (zhSearchTop) {
        zhSearchTop.setAttribute('placeholder', '搜索');
        zhSearchTop.setAttribute('aria-label', '搜索');
      }
      var zhTocTitle = document.querySelector('.md-nav--secondary .md-nav__title');
      if (zhTocTitle && (zhTocTitle.textContent || '').trim() === 'On this page') {
        setTextPreservingChildren(zhTocTitle, '目录');
      }
    }

    (function handleLanguageSwitcher() {
      var LANG_STATE_KEY = 'cs2_lang_switch_state';
      var capturedScrollY = window.scrollY || window.pageYOffset || 0;
      var selectWrap = document.querySelector('.md-select');
      var captureScrollNow = function () {
        var curY = window.scrollY || window.pageYOffset || 0;
        if (curY > 0) capturedScrollY = curY;
      };
      if (selectWrap) {
        selectWrap.addEventListener('pointerenter', captureScrollNow);
        selectWrap.addEventListener('mouseenter', captureScrollNow);
        selectWrap.addEventListener('focusin', captureScrollNow);
        cleanups.push(function () {
          selectWrap.removeEventListener('pointerenter', captureScrollNow);
          selectWrap.removeEventListener('mouseenter', captureScrollNow);
          selectWrap.removeEventListener('focusin', captureScrollNow);
        });
      }
      var langLinks = Array.prototype.slice.call(document.querySelectorAll('.md-select__link'));
      var curPath = (window.location.pathname || '/').replace(/index\.html$/, '') || '/';
      if (curPath !== '/' && !curPath.endsWith('/')) curPath += '/';
      var targetSub = curPath.replace(/^\/en(?=\/|$)/, '') || '/';
      if (targetSub !== '/' && !targetSub.endsWith('/')) targetSub += '/';
      var mirroredKnown = /^\/($|tag\/$|api\/($|skills\/$)|cs2\/($|(tactics|editor|dust2|mirage|nuke|inferno|ancient|anubis|train|overpass|vertigo)\/$))/;

      langLinks.forEach(function (link) {
        var hl = (link.getAttribute('hreflang') || '').toLowerCase();
        var isZhLink = hl === 'zh' || hl === 'zh-cn';
        var isEnLink = hl === 'en';
        var activeSelf = (isEnRoute && isEnLink) || (!isEnRoute && isZhLink);
        link.classList.toggle('is-current', activeSelf);

        var isFallback = false;
        var mapped = null;
        if (isEnLink) {
          if (mirroredKnown.test(targetSub)) {
            mapped = '/en' + (targetSub === '/' ? '/' : targetSub);
          } else {
            mapped = '/en/cs2/';
            isFallback = true;
          }
        } else if (isZhLink) {
          if (mirroredKnown.test(targetSub)) {
            mapped = targetSub;
          } else {
            mapped = '/cs2/';
            isFallback = true;
          }
        }
        if (mapped) {
          link.setAttribute('href', mapped + window.location.search + window.location.hash);
        }

        var onLangClick = function (e) {
          if (activeSelf) {
            e.preventDefault();
            showLangToast(isEnRoute ? 'Already viewing in English' : '当前已是简体中文');
            return;
          }
          try {
            var liveY = window.scrollY || window.pageYOffset || 0;
            window.sessionStorage.setItem(
              LANG_STATE_KEY,
              JSON.stringify({
                scrollY: liveY > 0 ? liveY : capturedScrollY,
                toLang: hl,
                fallback: isFallback,
                ts: Date.now(),
              })
            );
          } catch (err) {}
          document.documentElement.classList.add('cs2-lang-switching');
          if (link.blur) link.blur();
        };
        link.addEventListener('click', onLangClick);
        cleanups.push(function () {
          link.removeEventListener('click', onLangClick);
        });
      });

      // Restore scroll position & display toast right after switching language
      try {
        var rawState = window.sessionStorage.getItem(LANG_STATE_KEY);
        if (rawState) {
          window.sessionStorage.removeItem(LANG_STATE_KEY);
          document.documentElement.classList.remove('cs2-lang-switching');
          var st = JSON.parse(rawState);
          if (st && typeof st.ts === 'number' && Date.now() - st.ts < 5000) {
            if (typeof st.scrollY === 'number' && st.scrollY > 0) {
              var targetScrollY = st.scrollY;
              // Late fonts and embeds can move the browser's scroll anchor after navigation.
              // Give control back immediately on the first user interaction.
              var rootStyle = document.documentElement.style;
              var previousAnchor = rootStyle.overflowAnchor;
              var stopped = false;
              var inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
              function applyScroll() {
                if (!stopped) window.scrollTo({ top: targetScrollY, behavior: 'instant' });
              }
              function finishRestore() {
                if (stopped) return;
                stopped = true;
                rootStyle.overflowAnchor = previousAnchor;
                inputs.forEach(function (name) { window.removeEventListener(name, finishRestore, true); });
                timers.forEach(function (id) { window.clearTimeout(id); });
              }
              rootStyle.overflowAnchor = 'none';
              inputs.forEach(function (name) { window.addEventListener(name, finishRestore, true); });
              var timers = [60, 180, 350].map(function (ms) { return window.setTimeout(applyScroll, ms); });
              timers.push(window.setTimeout(finishRestore, 650));
              applyScroll();
              window.requestAnimationFrame(applyScroll);
              cleanups.push(finishRestore);
            }
            var toastMsg = isEnRoute
              ? (st.fallback ? 'Switched to English · Redirected to CS2 Hub' : 'Switched to English · Position preserved')
              : (st.fallback ? '已切换至 简体中文 · 已跳转战术中心' : '已切换至 简体中文 · 保留当前位置');
            showLangToast(toastMsg);
          }
        } else {
          document.documentElement.classList.remove('cs2-lang-switching');
        }
      } catch (err) {}
    })();

    // 0E. Light <-> Dark Circular View Transition & Fallback Animation
    (function setupPaletteTransition() {
      var paletteForm = document.querySelector('form[data-md-component="palette"]');
      if (!paletteForm) return;
      var spinTimer = 0;
      var fallbackTimer = 0;

      var onPaletteClick = function (e) {
        var label = e.target && e.target.closest ? e.target.closest('label[for]') : null;
        if (!label || !paletteForm.contains(label)) return;
        var radioId = label.getAttribute('for');
        var radio = radioId ? document.getElementById(radioId) : null;
        if (!radio) return;

        label.classList.remove('cs2-palette-spin');
        void label.offsetWidth;
        label.classList.add('cs2-palette-spin');
        window.clearTimeout(spinTimer);
        spinTimer = window.setTimeout(function () {
          label.classList.remove('cs2-palette-spin');
        }, 440);

        if (prefersReduced) return;

        var rect = label.getBoundingClientRect();
        var x = e.clientX > 0 ? e.clientX : rect.left + rect.width / 2;
        var y = e.clientY > 0 ? e.clientY : rect.top + rect.height / 2;
        var maxRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );

        if (typeof document.startViewTransition === 'function') {
          e.preventDefault();
          try {
            var vt = document.startViewTransition(function () {
              radio.checked = true;
              radio.dispatchEvent(new Event('change', { bubbles: true }));
            });
            vt.ready
              .then(function () {
                document.documentElement.animate(
                  {
                    clipPath: [
                      'circle(0px at ' + x + 'px ' + y + 'px)',
                      'circle(' + maxRadius + 'px at ' + x + 'px ' + y + 'px)',
                    ],
                  },
                  {
                    duration: 480,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    pseudoElement: '::view-transition-new(root)',
                  }
                );
              })
              .catch(function () {});
          } catch (err) {
            radio.checked = true;
            radio.dispatchEvent(new Event('change', { bubbles: true }));
          }
        } else {
          document.documentElement.classList.add('cs2-theme-transitioning');
          window.clearTimeout(fallbackTimer);
          fallbackTimer = window.setTimeout(function () {
            document.documentElement.classList.remove('cs2-theme-transitioning');
          }, 400);
        }
      };

      paletteForm.addEventListener('click', onPaletteClick);
      cleanups.push(function () {
        window.clearTimeout(spinTimer);
        window.clearTimeout(fallbackTimer);
        paletteForm.removeEventListener('click', onPaletteClick);
      });
    })();

    // One workspace entry. Board, replay and notes are modes inside that workspace.
    var workLabel = isEnRoute ? 'Workspace' : '工作台';
    var libraryLabel = isEnRoute ? 'CS2 Playbooks' : 'CS2 战术库';
    var rootList = document.querySelector('.md-nav--primary > .md-nav__list');
    if (rootList) {
      var topLinks = Array.from(rootList.querySelectorAll(':scope > li > a, :scope > li > .md-nav__container > a'));
      var libLink = topLinks.find(function (a) { return /\/cs2\/$/.test(resolveHrefPath(a.href)); });
      var tagsLink = topLinks.find(function (a) { return /\/tag\/$/.test(resolveHrefPath(a.href)); });
      if (libLink) {
        var libItem = libLink.closest('li');
        var oldLabel = libLink.querySelector('.md-ellipsis') || libLink;
        var oldText = oldLabel.textContent;
        oldLabel.textContent = libraryLabel;
        var workItem = document.createElement('li');
        workItem.className = 'md-nav__item studio-mobile-work';
        var workLink = document.createElement('a');
        workLink.href = new URL('tactics/', libLink.href).href;
        workLink.className = 'md-nav__link';
        workLink.textContent = workLabel;
        workItem.appendChild(workLink);
        if (tagsLink) rootList.insertBefore(libItem, tagsLink.closest('li'));
        libItem.after(workItem);
        cleanups.push(function () { workItem.remove(); oldLabel.textContent = oldText; });
      }
    }

    // Keep full-viewport workbench routes free of article scroll chrome & hover preview
    if (document.getElementById('cs2-tactics-workbench-frame')) {
      document.body.classList.remove('cs2-scrolled');
      var oldProg = document.getElementById('cs2-scroll-progress');
      if (oldProg) oldProg.remove();
      registerCleanup();
      return;
    }

    // 1. Scroll progress and sticky header
    var prog = document.getElementById('cs2-scroll-progress');
    if (!prog) {
      prog = document.createElement('div');
      prog.id = 'cs2-scroll-progress';
      document.body.appendChild(prog);
    }

    var scrollRaf = 0;

    function updateScrollEffects() {
      scrollRaf = 0;
      var sy = window.scrollY || window.pageYOffset || 0;
      document.body.classList.toggle('cs2-scrolled', sy > 24);

      var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var frac = Math.max(0, Math.min(1, sy / maxScroll));
      prog.style.transform = 'scaleX(' + frac.toFixed(4) + ')';

    }

    function scheduleScroll() {
      if (!scrollRaf) scrollRaf = window.requestAnimationFrame(updateScrollEffects);
    }

    window.addEventListener('scroll', scheduleScroll, { passive: true });
    window.addEventListener('resize', scheduleScroll, { passive: true });
    updateScrollEffects();
    cleanups.push(function () {
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      window.removeEventListener('scroll', scheduleScroll);
      window.removeEventListener('resize', scheduleScroll);
      document.body.classList.remove('cs2-scrolled');
    });

    // Load WebGL only on the landing page. Keep the static poster and deep link
    // usable if the browser cannot load the module or create a graphics context.
    var stage = document.querySelector('[data-diorama]');
    if (stage) {
      var cancelled = false;
      cleanups.push(function () { cancelled = true; });
      import(new URL(stage.dataset.diorama, document.baseURI).href).then(function (scene) {
        if (!cancelled && stage.isConnected) cleanups.push(scene.mount(stage, isEnRoute));
      }).catch(function () { stage.dataset.view = 'poster'; });
    }

    // 2. Smooth Mask Reveals
    var reveals = Array.prototype.slice.call(document.querySelectorAll('.cs2-reveal'));
    var revealNow = function (el) {
      el.classList.add('is-visible');
    };
    reveals.forEach(function (el) {
      if (prefersReduced || el.getBoundingClientRect().top < window.innerHeight * 0.96) {
        revealNow(el);
      }
    });

    if (!prefersReduced && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              revealNow(entry.target);
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
      );
      reveals.forEach(function (el) {
        if (!el.classList.contains('is-visible')) io.observe(el);
      });
      cleanups.push(function () {
        io.disconnect();
      });
    } else {
      reveals.forEach(revealNow);
    }

    // 3. Draggable & Button-Controlled 9-Map Horizontal Rail
    var hRails = Array.prototype.slice.call(document.querySelectorAll('.cs2-hscroll-wrap'));
    hRails.forEach(function (wrap) {
      var track = wrap.querySelector('.cs2-hscroll-track');
      var prevBtn = wrap.querySelector('[data-hscroll="prev"]');
      var nextBtn = wrap.querySelector('[data-hscroll="next"]');
      var barFill = wrap.querySelector('.cs2-hscroll-bar-fill');
      if (!track) return;

      function syncBar() {
        if (!barFill) return;
        var maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
        var ratio = maxScroll <= 1
          ? 1
          : Math.max(0.15, Math.min(1, (track.scrollLeft + track.clientWidth) / track.scrollWidth));
        barFill.style.width = (ratio * 100).toFixed(1) + '%';
      }
      syncBar();
      track.addEventListener('scroll', syncBar, { passive: true });

      var onPrev = function () {
        track.scrollBy({ left: -460, behavior: prefersReduced ? 'auto' : 'smooth' });
      };
      var onNext = function () {
        track.scrollBy({ left: 460, behavior: prefersReduced ? 'auto' : 'smooth' });
      };
      if (prevBtn) prevBtn.addEventListener('click', onPrev);
      if (nextBtn) nextBtn.addEventListener('click', onNext);

      var dragActive = false;
      var dragMoved = false;
      var dragStartX = 0;
      var dragStartLeft = 0;
      var onDown = function (e) {
        if (e.button !== 0) return;
        dragActive = true;
        dragMoved = false;
        dragStartX = e.clientX;
        dragStartLeft = track.scrollLeft;
        track.classList.add('is-dragging');
      };
      var onMove = function (e) {
        if (!dragActive) return;
        var dx = e.clientX - dragStartX;
        if (Math.abs(dx) > 5) dragMoved = true;
        track.scrollLeft = dragStartLeft - dx;
      };
      var onUp = function () {
        if (!dragActive) return;
        dragActive = false;
        track.classList.remove('is-dragging');
      };
      var onClickCapture = function (e) {
        if (dragMoved) {
          e.preventDefault();
          dragMoved = false;
        }
      };

      track.addEventListener('mousedown', onDown);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      track.addEventListener('click', onClickCapture, true);

      cleanups.push(function () {
        track.removeEventListener('scroll', syncBar);
        if (prevBtn) prevBtn.removeEventListener('click', onPrev);
        if (nextBtn) nextBtn.removeEventListener('click', onNext);
        track.removeEventListener('mousedown', onDown);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        track.removeEventListener('click', onClickCapture, true);
      });
    });

    // Resolve CS2 Base URL & Site Root safely from any nested page
    var tabsLinks = Array.prototype.slice.call(document.querySelectorAll('.md-tabs__link'));
    var cs2Tab = tabsLinks.find(function (a) {
      return (a.textContent || '').trim().toUpperCase() === 'CS2';
    });

    var cs2BaseUrl;
    var siteRootBase;
    try {
      var cs2Href = cs2Tab ? cs2Tab.getAttribute('href') : '/cs2/';
      var rawCs2Url = new URL(cs2Href, window.location.href);
      if (!rawCs2Url.pathname.endsWith('/')) {
        rawCs2Url = new URL(rawCs2Url.href + '/');
      }
      var rootPathname = rawCs2Url.pathname.replace(/(?:en\/)?cs2\/$/, '') || '/';
      siteRootBase = new URL(rootPathname, rawCs2Url.origin);
      cs2BaseUrl = new URL(isEnRoute ? 'en/cs2/' : 'cs2/', siteRootBase);
    } catch (e) {
      siteRootBase = new URL('/', window.location.origin);
      cs2BaseUrl = new URL(isEnRoute ? '/en/cs2/' : '/cs2/', window.location.origin);
    }

    var resolveCs2 = function (rel) {
      return new URL(rel, cs2BaseUrl).href;
    };
    var resolveSiteRoot = function (rel) {
      return new URL(rel, siteRootBase).href;
    };

    // Material provides the document tree. Keep the main actions one click away
    // and put tags and the reference section after them in the tab order.
    if (cs2Tab) {
      var libraryTab = cs2Tab.closest('li');
      var tabRow = libraryTab.parentElement;
      var tagTab = tabsLinks.find(function (a) { return /^(标签|Tags)$/.test(a.textContent.trim()); });
      cs2Tab.textContent = libraryLabel;
      if (tagTab) tabRow.insertBefore(libraryTab, tagTab.closest('li'));
      var workspace = document.createElement('li');
      workspace.className = 'md-tabs__item studio-task';
      var link = document.createElement('a');
      link.className = 'md-tabs__link';
      link.href = resolveCs2('tactics/');
      link.textContent = workLabel;
      workspace.appendChild(link);
      libraryTab.after(workspace);
      cleanups.push(function () {
        cs2Tab.textContent = 'CS2';
        workspace.remove();
      });
    }

    var DEFAULT_MANIFEST = isEnRoute
      ? [
          { slug: 'dust2', title: 'Dust II Playbook', map: 'de_dust2', summary: '10R 5v5 Replay + B Split Exec', isBuiltin: true },
          { slug: 'mirage', title: 'Mirage Playbook', map: 'de_mirage', summary: '10R Replay + A-Site Smoke Wall', isBuiltin: true },
          { slug: 'nuke', title: 'Nuke Playbook', map: 'de_nuke', summary: '10R Dual-Layer Upper/Lower Sync', isBuiltin: true },
          { slug: 'inferno', title: 'Inferno Playbook', map: 'de_inferno', summary: '10R Replay + Banana Utility Exec', isBuiltin: true },
          { slug: 'ancient', title: 'Ancient Playbook', map: 'de_ancient', summary: '10R Mid Control + Donut A Split', isBuiltin: true },
          { slug: 'anubis', title: 'Anubis Playbook', map: 'de_anubis', summary: '10R Canal Control + A Execute', isBuiltin: true },
          { slug: 'train', title: 'Train Playbook', map: 'de_train', summary: '8R Match Replay + Ivy/Main A Split', isBuiltin: true },
          { slug: 'overpass', title: 'Overpass Playbook', map: 'de_overpass', summary: 'B-Short/Monster Exec + Wingman Sample', isBuiltin: true },
          { slug: 'vertigo', title: 'Vertigo Playbook', map: 'de_vertigo', summary: 'Dual-Layer A Ramp Split + Wingman Sample', isBuiltin: true },
        ]
      : [
          { slug: 'dust2', title: 'Dust II · 炙热沙城 II', map: 'de_dust2', summary: '10 回合实战 + 快提 B 执行', isBuiltin: true },
          { slug: 'mirage', title: 'Mirage · 荒漠迷城', map: 'de_mirage', summary: '10 回合实战 + A 区一线烟', isBuiltin: true },
          { slug: 'nuke', title: 'Nuke · 核子危机', map: 'de_nuke', summary: '10 回合上下双层同步视图', isBuiltin: true },
          { slug: 'inferno', title: 'Inferno · 炼狱小镇', map: 'de_inferno', summary: '10 回合香蕉道火烟博弈', isBuiltin: true },
          { slug: 'ancient', title: 'Ancient · 远古遗迹', map: 'de_ancient', summary: '10 回合中路夺控 + 甜甜圈夹 A', isBuiltin: true },
          { slug: 'anubis', title: 'Anubis · 阿努比斯', map: 'de_anubis', summary: '10 回合水下控图 + A 厅爆弹', isBuiltin: true },
          { slug: 'train', title: 'Train · 列车停放站', map: 'de_train', summary: '8 回合实战 + 绿通匪口夹 A', isBuiltin: true },
          { slug: 'overpass', title: 'Overpass · 死亡游乐园', map: 'de_overpass', summary: '工地长管爆弹 + 实战回放', isBuiltin: true },
          { slug: 'vertigo', title: 'Vertigo · 陨命大厦', map: 'de_vertigo', summary: '双层 A 坡推进 + 实机回放', isBuiltin: true },
        ];
    draftIndex = null;
    var manifestCache = [];
    var manifestReady = false;
    var manifestRequest = 0;
    var lastRefresh = 0;

    function getAllMergedNotes() {
      var mapBySlug = Object.create(null);
      var ordered = [];
      var hiddenOverrides = readLocalHiddenMap();
      manifestCache.forEach(function (item) {
        if (!item || !item.slug) return;
        var enMeta = isEnRoute
          ? DEFAULT_MANIFEST.find(function (d) { return d.slug === item.slug; })
          : null;
        var entry = {
          slug: item.slug,
          title: (enMeta && enMeta.title) || item.title || item.slug,
          map: item.map || 'general',
          summary: (enMeta && enMeta.summary) || item.summary || (isEnRoute ? 'CS2 Tactical Note' : 'CS2 战术笔记'),
          hidden: Boolean(item.hidden),
          isLocal: false,
          href: resolveCs2(item.slug + '/'),
        };
        if (Object.prototype.hasOwnProperty.call(hiddenOverrides, entry.slug)) {
          entry.hidden = entry.hidden || Boolean(hiddenOverrides[entry.slug]);
        }
        mapBySlug[entry.slug] = entry;
        ordered.push(entry);
      });

      readLocalCustomNotes().forEach(function (loc) {
        if (!manifestReady || loc.source === 'server') return;
        if (mapBySlug[loc.slug]) {
          mapBySlug[loc.slug].title = loc.title || mapBySlug[loc.slug].title;
          mapBySlug[loc.slug].map = loc.map || mapBySlug[loc.slug].map;
          mapBySlug[loc.slug].summary = loc.summary || mapBySlug[loc.slug].summary;
          // Cached drafts cannot unhide a published hidden note.
          if (loc.hidden && hiddenOverrides[loc.slug] !== false) mapBySlug[loc.slug].hidden = true;
          return;
        }
        var localHidden = Boolean(loc.hidden);
        if (Object.prototype.hasOwnProperty.call(hiddenOverrides, loc.slug)) {
          localHidden = Boolean(hiddenOverrides[loc.slug]);
        }
        var localEntry = {
          slug: loc.slug,
          title: loc.title || loc.slug,
          map: loc.map || 'general',
          summary: loc.summary || (isEnRoute ? 'Local Synced Note' : '本地同步战术笔记'),
          hidden: localHidden,
          isLocal: loc.source !== 'server',
          href: loc.source === 'server'
            ? resolveCs2(loc.slug + '/')
            : resolveCs2('editor/?note=' + encodeURIComponent(loc.slug) + '&view=preview'),
        };
        mapBySlug[localEntry.slug] = localEntry;
        ordered.push(localEntry);
      });

      try {
        var removed = new Set(JSON.parse(localStorage.getItem(REMOVED_NOTES_KEY) || '[]'));
        ordered.forEach(function (note) { if (removed.has(note.slug)) note.hidden = true; });
      } catch (e) {}
      return ordered;
    }

    function getMergedNotes() {
      return getAllMergedNotes().filter(function (n) {
        return !n.hidden;
      });
    }

    function applySidebarAndHubVisibility() {
      var hiddenSet = {};
      var published = new Set(manifestCache.map(function (item) { return item.slug; }));
      var hiddenOverrides = readLocalHiddenMap();
      Object.keys(hiddenOverrides).forEach(function (k) {
        if (hiddenOverrides[k]) hiddenSet[k] = true;
      });
      getAllMergedNotes().forEach(function (n) {
        if (n.hidden) hiddenSet[n.slug] = true;
        else if (!hiddenOverrides[n.slug]) delete hiddenSet[n.slug];
      });

      // Featured cards are static HTML, so also remove entries missing from a fresh manifest.
      var syncedRootEl = document.getElementById('cs2-synced-notes-root');
      if (syncedRootEl && syncedRootEl.parentElement) {
        var featuredCards = Array.prototype.slice.call(
          syncedRootEl.parentElement.querySelectorAll('.cs2-map-grid .cs2-map-card[href]')
        );
        featuredCards.forEach(function (card) {
          if (syncedRootEl.contains(card)) return;
          var href = (card.getAttribute('href') || '').trim();
          var m = href.match(/^([a-z0-9-]+)\/$/);
          if (m) {
            card.style.display = hiddenSet[m[1]] || (manifestReady && !published.has(m[1])) ? 'none' : '';
          }
        });
      }

      // Hide matching note links in primary sidebar navigation
      var sidebarLinks = Array.prototype.slice.call(
        document.querySelectorAll('.md-nav--primary a.md-nav__link[href]')
      );
      sidebarLinks.forEach(function (a) {
        var norm = resolveHrefPath(a.getAttribute('href') || '');
        var m = norm.match(/^\/(?:en\/)?cs2\/([a-z0-9-]+)\/$/);
        if (!m) return;
        var slug = m[1];
        if (slug === 'tactics' || slug === 'editor') return;
        var li = a.closest ? a.closest('li.md-nav__item') : null;
        if (li) {
          li.style.display = hiddenSet[slug] || (manifestReady && !published.has(slug)) ? 'none' : '';
        }
      });
    }

    // 4. Scalable Hover Tactical Preview Dropdown (handles 4..100+ notes cleanly)
    var hoverState = {
      query: '',
      mapFilter: 'all',
    };
    var menuEl = null;
    var renderHoverMenu = function () {};
    var renderSyncedHubSection = function () {};

    if (cs2Tab && window.innerWidth >= 960) {
      var oldMenu = document.getElementById('cs2-hover-menu');
      if (oldMenu) oldMenu.remove();

      menuEl = document.createElement('div');
      menuEl.id = 'cs2-hover-menu';
      menuEl.setAttribute('role', 'region');
      menuEl.setAttribute('aria-label', isEnRoute ? 'CS2 Quick Jump' : 'CS2 快速跳转');
      menuEl.innerHTML =
        '<div class="cs2-hm-head">' +
          '<span>' + (isEnRoute ? 'CS2 Tactical Library' : 'CS2 战术库') + '</span>' +
          '<span id="cs2-hm-count"></span>' +
        '</div>' +
        '<div class="cs2-hm-controls">' +
          '<input type="search" id="cs2-hm-search" class="cs2-hm-search" placeholder="' +
            (isEnRoute ? 'Search playbooks or maps...' : '搜索战术笔记或地图名称...') +
            '" aria-label="' + (isEnRoute ? 'Search tactical notes' : '搜索战术笔记') + '" />' +
          '<div id="cs2-hm-pills" class="cs2-hm-pills"></div>' +
        '</div>' +
        '<div id="cs2-hm-scroll" class="cs2-hm-scroll">' +
          '<div id="cs2-hm-grid" class="cs2-hm-grid"></div>' +
        '</div>';
      document.body.appendChild(menuEl);

      var countEl = menuEl.querySelector('#cs2-hm-count');
      var searchInput = menuEl.querySelector('#cs2-hm-search');
      var pillsEl = menuEl.querySelector('#cs2-hm-pills');
      var scrollEl = menuEl.querySelector('#cs2-hm-scroll');
      var gridEl = menuEl.querySelector('#cs2-hm-grid');

      renderHoverMenu = function () {
        var notes = getMergedNotes();
        // Distinct maps present
        var mapKeys = [];
        var seenMaps = {};
        notes.forEach(function (n) {
          var mk = n.map || 'general';
          if (!seenMaps[mk]) {
            seenMaps[mk] = true;
            mapKeys.push(mk);
          }
        });
        var mapCount = mapKeys.filter(function (key) { return key !== 'general'; }).length;
        if (countEl) countEl.textContent = isEnRoute
          ? notes.length + ' Notes · ' + mapCount + ' Maps'
          : notes.length + ' 篇笔记 · ' + mapCount + ' 张地图';
        if (hoverState.mapFilter !== 'all' && !seenMaps[hoverState.mapFilter]) {
          hoverState.mapFilter = 'all';
        }

        if (pillsEl) {
          var allLabel = isEnRoute ? ('All (' + notes.length + ')') : ('全部 (' + notes.length + ')');
          var pillsHtml =
            '<button type="button" class="cs2-hm-pill' +
            (hoverState.mapFilter === 'all' ? ' is-active' : '') +
            '" data-map-pill="all">' + allLabel + '</button>';
          mapKeys.forEach(function (mk) {
            var lbl = mk === 'general' && isEnRoute ? 'General' : (MAP_LABELS[mk] || mk);
            pillsHtml +=
              '<button type="button" class="cs2-hm-pill' +
              (hoverState.mapFilter === mk ? ' is-active' : '') +
              '" data-map-pill="' + escapeHtml(mk) + '">' +
              escapeHtml(lbl) +
              '</button>';
          });
          pillsEl.innerHTML = pillsHtml;
        }

        var q = hoverState.query.trim().toLowerCase();
        var filtered = notes.filter(function (n) {
          if (hoverState.mapFilter !== 'all' && n.map !== hoverState.mapFilter) return false;
          if (!q) return true;
          var label = (MAP_LABELS[n.map] || '').toLowerCase();
          return (
            n.title.toLowerCase().indexOf(q) !== -1 ||
            n.slug.toLowerCase().indexOf(q) !== -1 ||
            n.summary.toLowerCase().indexOf(q) !== -1 ||
            label.indexOf(q) !== -1
          );
        });

        if (gridEl) {
          if (!filtered.length) {
            gridEl.innerHTML =
              '<div class="cs2-hm-empty" style="grid-column: 1 / -1">' +
              (isEnRoute ? 'No matching tactical notes found' : '未找到匹配的战术笔记') +
              '</div>';
          } else {
            gridEl.innerHTML = filtered
              .map(function (n) {
                var iconId = mapAssetId(n.map);
                var badge = n.isLocal
                  ? '<span class="cs2-hm-local-badge">' + (isEnRoute ? 'Local' : '本地') + '</span>'
                  : '';
                return (
                  '<a class="cs2-hm-item" href="' + escapeHtml(n.href) + '" data-hm-slug="' + escapeHtml(n.slug) + '">' +
                    '<img src="' + resolveSiteRoot('apps/cs2-tactics/maps/icons/' + iconId + '.png') + '" alt="" />' +
                    '<div class="cs2-hm-meta">' +
                      '<div class="cs2-hm-title-row">' +
                        '<div class="cs2-hm-title">' + escapeHtml(n.title) + '</div>' +
                        badge +
                      '</div>' +
                      '<div class="cs2-hm-sub">' + escapeHtml(n.summary) + '</div>' +
                    '</div>' +
                  '</a>'
                );
              })
              .join('');
          }
        }
      };

      renderHoverMenu();

      var hideTimer = 0;
      var positionMenu = function () {
        var r = cs2Tab.getBoundingClientRect();
        var menuW = Math.min(600, window.innerWidth - 24);
        var left = Math.max(12, Math.min(window.innerWidth - menuW - 12, r.left - 12));
        menuEl.style.left = Math.round(left) + 'px';
        menuEl.style.top = Math.round(r.bottom + 1) + 'px';
        if (scrollEl) {
          var avail = Math.max(150, Math.min(296, window.innerHeight - r.bottom - 185));
          scrollEl.style.maxHeight = avail + 'px';
        }
      };
      var openMenu = function () {
        if (hideTimer) {
          window.clearTimeout(hideTimer);
          hideTimer = 0;
        }
        draftIndex = null;
        if (Date.now() - lastRefresh > 15000) fetchManifestAndRefresh();
        renderHoverMenu();
        positionMenu();
        menuEl.classList.add('is-open');
      };
      var scheduleClose = function () {
        if (document.activeElement === searchInput) return;
        if (hideTimer) window.clearTimeout(hideTimer);
        hideTimer = window.setTimeout(function () {
          if (document.activeElement !== searchInput) {
            menuEl.classList.remove('is-open');
          }
        }, 170);
      };
      var onEsc = function (e) {
        if (e.key === 'Escape') {
          if (searchInput && document.activeElement === searchInput) searchInput.blur();
          menuEl.classList.remove('is-open');
        }
      };
      var onSearchInput = function (e) {
        hoverState.query = e.target.value || '';
        renderHoverMenu();
      };
      var onPillsClick = function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-map-pill]') : null;
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        if (hideTimer) {
          window.clearTimeout(hideTimer);
          hideTimer = 0;
        }
        hoverState.mapFilter = btn.getAttribute('data-map-pill') || 'all';
        renderHoverMenu();
        menuEl.classList.add('is-open');
      };
      var onMenuClick = function (e) {
        if (hideTimer) {
          window.clearTimeout(hideTimer);
          hideTimer = 0;
        }
        var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (link) {
          menuEl.classList.remove('is-open');
          return;
        }
        e.stopPropagation();
      };
      var onOutsideClick = function (e) {
        var path = e.composedPath ? e.composedPath() : [];
        if (
          path.indexOf(menuEl) !== -1 ||
          path.indexOf(cs2Tab) !== -1 ||
          (e.target && (menuEl.contains(e.target) || e.target === cs2Tab || cs2Tab.contains(e.target)))
        ) {
          return;
        }
        menuEl.classList.remove('is-open');
      };

      if (searchInput) searchInput.addEventListener('input', onSearchInput);
      if (pillsEl) pillsEl.addEventListener('click', onPillsClick);
      menuEl.addEventListener('click', onMenuClick);
      var showTimer = 0;
      function showPreview() { showTimer = window.setTimeout(openMenu, 130); }
      function leavePreview() { window.clearTimeout(showTimer); scheduleClose(); }
      cs2Tab.addEventListener('mouseenter', showPreview);
      cs2Tab.addEventListener('mouseleave', leavePreview);
      menuEl.addEventListener('mouseenter', openMenu);
      menuEl.addEventListener('mouseleave', scheduleClose);
      document.addEventListener('keydown', onEsc);
      document.addEventListener('click', onOutsideClick);

      cleanups.push(function () {
        if (hideTimer) window.clearTimeout(hideTimer);
        if (searchInput) searchInput.removeEventListener('input', onSearchInput);
        if (pillsEl) pillsEl.removeEventListener('click', onPillsClick);
        menuEl.removeEventListener('click', onMenuClick);
        window.clearTimeout(showTimer);
        cs2Tab.removeEventListener('mouseenter', showPreview);
        cs2Tab.removeEventListener('mouseleave', leavePreview);
        menuEl.removeEventListener('mouseenter', openMenu);
        menuEl.removeEventListener('mouseleave', scheduleClose);
        document.removeEventListener('keydown', onEsc);
        document.removeEventListener('click', onOutsideClick);
        if (menuEl.parentNode) menuEl.parentNode.removeChild(menuEl);
      });
    }

    // 5. Render Synced Extra Notes on /cs2/ Hub (#cs2-synced-notes-root)
    var syncedRoot = document.getElementById('cs2-synced-notes-root');
    if (syncedRoot) {
      renderSyncedHubSection = function () {
        var extraNotes = getMergedNotes().filter(function (n) {
          return !FEATURED_SLUGS[n.slug];
        });
        if (!extraNotes.length) {
          syncedRoot.innerHTML = '';
          return;
        }
        var cardsHtml = extraNotes
          .map(function (n) {
            var assetMap = mapAssetId(n.map);
            var mapTitle = MAP_LABELS[n.map] || 'CS2';
            var chip = n.isLocal
              ? (isEnRoute ? 'Local Sync' : '本地同步')
              : (isEnRoute ? 'Site Synced' : '站点已同步');
            return (
              '<a class="cs2-map-card" href="' + escapeHtml(n.href) + '" data-synced-slug="' + escapeHtml(n.slug) + '">' +
                '<div class="cs2-map-banner">' +
                  '<img class="cs2-map-banner-bg" loading="lazy" decoding="async" src="' + resolveSiteRoot('apps/cs2-tactics/maps/vector/' + assetMap + '_vector.png') + '" alt="' + escapeHtml(mapTitle) + '" />' +
                  '<span class="cs2-map-badge-chip">' + chip + '</span>' +
                '</div>' +
                '<div class="cs2-map-body">' +
                  '<div class="cs2-map-card-head">' +
                    '<img class="cs2-map-icon" src="' + resolveSiteRoot('apps/cs2-tactics/maps/icons/' + assetMap + '.png') + '" alt="" />' +
                    '<div>' +
                      '<div class="cs2-map-title">' + escapeHtml(n.title) + '</div>' +
                      '<div class="cs2-map-sub">' + escapeHtml(mapTitle) + '</div>' +
                    '</div>' +
                  '</div>' +
                  '<p class="cs2-map-desc">' + escapeHtml(n.summary) + '</p>' +
                  '<div class="cs2-map-footer"><span>' +
                    (n.isLocal ? (isEnRoute ? 'Open in Studio' : '在编辑器中查看') : (isEnRoute ? 'Read Playbook' : '打开战术笔记')) +
                  '</span><span>→</span></div>' +
                '</div>' +
              '</a>'
            );
          })
          .join('');

        syncedRoot.innerHTML =
          '<h2 class="cs2-synced-heading">' +
          (isEnRoute ? 'More playbooks' : '更多战术笔记') +
          '</h2>' +
          '<div class="cs2-map-grid">' + cardsHtml + '</div>';
      };
      renderSyncedHubSection();
    }

    // Filter both the original hand-authored cards and synced playbooks.
    var filterHub = function () {};
    if (syncedRoot && syncedRoot.parentElement) {
      var hub = syncedRoot.parentElement;
      var firstGrid = hub.querySelector('.cs2-map-grid') || syncedRoot;
      var bar = document.createElement('div');
      bar.className = 'cs2-library-tools';
      var placeholder = isEnRoute ? 'Search map, tactic or callout' : '搜索地图、战术或点位';
      bar.innerHTML =
        '<input type="search" aria-label="' + placeholder + '" placeholder="' + placeholder + '">' +
        '<select aria-label="' + (isEnRoute ? 'Map' : '地图') + '"></select>' +
        '<output aria-live="polite"></output>' +
        '<button type="button">' + (isEnRoute ? 'Reset' : '重置') + '</button>';
      var heading = firstGrid.previousElementSibling;
      hub.insertBefore(bar, heading && heading.tagName === 'H2' ? heading : firstGrid);
      var search = bar.querySelector('input');
      var mapChoice = bar.querySelector('select');
      var total = bar.querySelector('output');
      var reset = bar.querySelector('button');
      var viewToggle = document.createElement('button');
      viewToggle.type = 'button';
      viewToggle.className = 'library-view';
      var compact = false;
      try { compact = localStorage.getItem('cs2_library_view') === 'list'; } catch (e) {}
      function applyLayout() {
        hub.classList.toggle('library-list', compact);
        viewToggle.textContent = compact ? (isEnRoute ? 'Cards' : '卡片视图') : (isEnRoute ? 'List' : '列表视图');
      }
      viewToggle.onclick = function () {
        compact = !compact;
        applyLayout();
        try { localStorage.setItem('cs2_library_view', compact ? 'list' : 'cards'); } catch (e) {}
      };
      applyLayout();
      bar.appendChild(viewToggle);
      var emptyPanel = document.createElement('div');
      emptyPanel.className = 'library-empty';
      emptyPanel.textContent = isEnRoute ? 'Try another map or clear your search.' : '试试更短的关键词，或重置地图筛选。';
      emptyPanel.hidden = true;
      bar.after(emptyPanel);
      var lastOptions = '';
      filterHub = function () {
        var bySlug = new Map(getMergedNotes().map(function (n) { return [n.slug, n]; }));
        var cards = Array.from(hub.querySelectorAll('.cs2-map-grid .cs2-map-card'));
        var maps = new Set();
        var matches = 0;
        var query = search.value.trim().toLowerCase().split(/\s+/);
        var visible = cards.filter(function (card) { return card.style.display !== 'none'; });
        visible.forEach(function (card) {
          var slug = card.dataset.syncedSlug || new URL(card.href).pathname.split('/').filter(Boolean).pop();
          var note = bySlug.get(slug);
          var key = note ? note.map : 'de_' + slug;
          card.dataset.map = key;
          maps.add(key);
        });
        var options = Array.from(maps).sort().join(',');
        if (lastOptions !== options || !mapChoice.options.length) {
          lastOptions = options;
          var selected = mapChoice.value;
          mapChoice.replaceChildren(new Option(isEnRoute ? 'All maps' : '全部地图', ''));
          Array.from(maps).sort().forEach(function (key) {
            mapChoice.add(new Option(MAP_LABELS[key] || key, key));
          });
          if (maps.has(selected)) mapChoice.value = selected;
        }
        visible.forEach(function (card) {
          var text = (card.textContent + ' ' + card.dataset.map).toLowerCase();
          card.hidden = Boolean(mapChoice.value && mapChoice.value !== card.dataset.map) ||
            !query.every(function (word) { return text.includes(word); });
          if (!card.hidden) matches++;
        });
        hub.querySelectorAll('.cs2-map-grid').forEach(function (grid) {
          var empty = !visible.some(function (card) { return grid.contains(card) && !card.hidden; });
          grid.hidden = empty;
          var title = grid.previousElementSibling;
          if (title && title.tagName === 'H2') title.hidden = empty;
        });
        total.textContent = matches ? matches + (isEnRoute ? ' results' : ' 篇战术') :
          (isEnRoute ? 'No matches' : '未找到匹配战术');
        reset.disabled = !search.value && !mapChoice.value;
        emptyPanel.hidden = matches > 0 || reset.disabled;
      };
      search.oninput = mapChoice.onchange = filterHub;
      reset.onclick = function () {
        search.value = mapChoice.value = '';
        filterHub();
        search.focus();
      };
      cleanups.push(function () { bar.remove(); emptyPanel.remove(); });
    }

    // Fetch latest static manifest asynchronously & listen for real-time sync broadcasts
    var fetchManifestAndRefresh = function () {
      var request = ++manifestRequest;
      lastRefresh = Date.now();
      try {
        fetch(resolveSiteRoot('assets/cs2-notes-manifest.json'), { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (arr) {
            if (request === manifestRequest && Array.isArray(arr)) {
              manifestReady = true;
              manifestCache = arr;
              renderHoverMenu();
              renderSyncedHubSection();
              applySidebarAndHubVisibility();
              filterHub();
            }
          })
          .catch(function () {});
      } catch (e) {}
    };

    var refreshAll = function (refetchManifest) {
      draftIndex = null;
      renderHoverMenu();
      renderSyncedHubSection();
      applySidebarAndHubVisibility();
      filterHub();
      if (refetchManifest) {
        fetchManifestAndRefresh();
      }
    };

    applySidebarAndHubVisibility();
    filterHub();
    fetchManifestAndRefresh();

    var bc = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(NOTES_CHANNEL);
        bc.onmessage = function (ev) {
          if (ev.data && ev.data.type === 'notes-updated') refreshAll(true);
        };
      } catch (e) {}
    }

    var onStorage = function (ev) {
      if (!ev.key || ev.key === LOCAL_NOTES_KEY || ev.key === HIDDEN_NOTES_KEY || ev.key === REMOVED_NOTES_KEY) refreshAll(false);
    };
    var onWindowMsg = function (ev) {
      if (ev.data && ev.data.type === 'cs2-tactics:notes-updated') refreshAll(true);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('message', onWindowMsg);

    cleanups.push(function () {
      manifestRequest++;
      if (bc) {
        try { bc.close(); } catch (e) {}
      }
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('message', onWindowMsg);
    });

    registerCleanup();
  }

  if (typeof window.document$ !== 'undefined' && typeof window.document$.subscribe === 'function') {
    window.document$.subscribe(initCs2Motion);
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCs2Motion);
  } else {
    initCs2Motion();
  }
})();
