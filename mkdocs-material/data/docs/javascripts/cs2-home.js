/* ============================================================================
 * CS2 Tactical Studio — homepage interactions
 * Pointer-driven micro details (dot grid, title proximity, magnetic buttons,
 * card tilt/spotlight, map parallax, coordinate ruler) plus idle loops that keep
 * the page alive when nobody is touching it. Everything degrades to a static
 * composition for touch pointers and prefers-reduced-motion.
 * ========================================================================== */
(function () {
  var root = document.querySelector('.cs2-home');
  if (!root) return;

  var d = document.documentElement;
  var mq = function (q) {
    return !!(window.matchMedia && window.matchMedia(q).matches);
  };
  var reduced = mq('(prefers-reduced-motion: reduce)');
  var fine = mq('(hover: hover) and (pointer: fine)');
  var hero = root.querySelector('.cs2-hero');
  var stage = root.querySelector('.landing-visual');
  var title = root.querySelector('[data-split]');
  var marker = root.querySelector('.cs2-hero__marker');
  var markerLabel = marker && marker.querySelector('span');
  var canvas = root.querySelector('.cs2-hero__grid');
  var track = root.querySelector('.cs2-hscroll-track');

  /* ------------------------------------------------------------------ utils */
  var now = function () {
    return window.performance && performance.now ? performance.now() : Date.now();
  };
  var pad4 = function (n) {
    var s = String(Math.max(0, Math.round(n)));
    while (s.length < 4) s = '0000'.slice(s.length) + s;
    return s;
  };

  /* ------------------------------------------------- title: split per glyph */
  var chars = [];
  var charCenters = [];
  function splitTitle() {
    if (!title || title.dataset.splitDone) return;
    var walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    var index = 0;
    nodes.forEach(function (node) {
      var text = node.nodeValue || '';
      var frag = document.createDocumentFragment();
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        if (ch === ' ') {
          frag.appendChild(document.createTextNode(' '));
          continue;
        }
        var span = document.createElement('span');
        span.className = 'cs2-ch';
        span.textContent = ch;
        span.style.setProperty('--cd', 140 + index * 44 + 'ms');
        index++;
        frag.appendChild(span);
      }
      node.parentNode.replaceChild(frag, node);
    });
    title.dataset.splitDone = '1';
    chars = Array.prototype.slice.call(title.querySelectorAll('.cs2-ch'));
  }
  function measureTitle() {
    if (!hero || !chars.length) return;
    var hr = hero.getBoundingClientRect();
    charCenters = chars.map(function (c) {
      var r = c.getBoundingClientRect();
      return { x: r.left - hr.left + r.width / 2, y: r.top - hr.top + r.height / 2, lifted: 0 };
    });
  }

  /* -------------------------------------------------- rolling keyword line */
  var roll = root.querySelector('.cs2-roll');
  var rollWords = [];
  var rollIndex = 0;
  var rollTimer = 0;
  var rollHover = false;
  var rollScrub = 0;
  function initRoll() {
    if (!roll) return;
    rollWords = (roll.getAttribute('data-words') || '').split('|').filter(Boolean);
    if (!rollWords.length) return;
    var list = document.createElement('span');
    list.className = 'cs2-roll__list';
    rollWords.forEach(function (word) {
      var s = document.createElement('span');
      s.textContent = word;
      list.appendChild(s);
    });
    roll.textContent = '';
    roll.appendChild(list);
    roll.setAttribute('role', 'text');
    roll.setAttribute('aria-label', rollWords.join(' '));
    if (reduced) return;
    rollTimer = window.setInterval(function () {
      if (!rollHover && !document.hidden) setRoll(rollIndex + 1);
    }, 2800);
    roll.addEventListener('pointerenter', function () {
      rollHover = true;
    });
    roll.addEventListener('pointerleave', function () {
      rollHover = false;
    });
    roll.addEventListener('pointermove', function (e) {
      if (!fine) return;
      rollScrub += e.movementX || 0;
      if (Math.abs(rollScrub) > 46) {
        setRoll(rollIndex + (rollScrub > 0 ? 1 : -1));
        rollScrub = 0;
      }
    });
  }
  function setRoll(i) {
    if (!roll || !rollWords.length) return;
    rollIndex = ((i % rollWords.length) + rollWords.length) % rollWords.length;
    roll.firstChild.style.setProperty('--roll-i', rollIndex);
  }

  /* ------------------------------------------------------------- dot grid */
  function createGrid(el) {
    if (!el) return null;
    var ctx = el.getContext('2d');
    if (!ctx) return null;
    var S = 30;
    var R = 172;
    var PUSH = 16;
    var w = 0;
    var h = 0;
    var cols = 0;
    var rows = 0;
    var count = 0;
    var bx, by, dx, dy, vx, vy, lift;
    var px = -9999;
    var py = -9999;
    var pOn = false;
    var pStamp = 0;
    var sweepT0 = 0;
    var sweepOn = false;
    var nextSweep = 0;
    var nextPing = 0;
    var pings = [];
    var dirty = true;
    var TAU = Math.PI * 2;
    var tones = [];
    // ink dots on the light hero, warm-white dots on the dark one; both heat up toward the accent
    function setTone(dark) {
      var base = dark ? [244, 241, 234] : [23, 22, 20];
      var hot = dark ? [224, 97, 63] : [201, 74, 41];
      for (var q = 0; q <= 10; q++) {
        var t = q / 10;
        tones[q] =
          'rgb(' +
          Math.round(base[0] + (hot[0] - base[0]) * t) +
          ',' +
          Math.round(base[1] + (hot[1] - base[1]) * t) +
          ',' +
          Math.round(base[2] + (hot[2] - base[2]) * t) +
          ')';
      }
      dirty = true;
    }
    setTone(document.body.dataset.mdColorScheme === 'slate');

    function resize() {
      w = el.clientWidth;
      h = el.clientHeight;
      if (!w || !h) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / S) + 1;
      rows = Math.ceil(h / S) + 1;
      var ox = (w - (cols - 1) * S) / 2;
      var oy = (h - (rows - 1) * S) / 2;
      count = cols * rows;
      bx = new Float32Array(count);
      by = new Float32Array(count);
      dx = new Float32Array(count);
      dy = new Float32Array(count);
      vx = new Float32Array(count);
      vy = new Float32Array(count);
      lift = new Float32Array(count);
      for (var r = 0, i = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++, i++) {
          bx[i] = ox + c * S;
          by[i] = oy + r * S;
        }
      }
      dirty = true;
    }

    function pointer(x, y, stamp) {
      px = x;
      py = y;
      pOn = true;
      pStamp = stamp;
      dirty = true;
    }
    function release() {
      pOn = false;
    }
    function ping(x, y, stamp) {
      // event timestamps can run a hair ahead of the next frame's clock
      pings.push({ x: x, y: y, t0: Math.min(stamp, now()) });
      if (pings.length > 6) pings.shift();
      dirty = true;
    }

    function step(stamp) {
      if (!count) return;
      if (pOn && stamp - pStamp > 1200) pOn = false;
      if (!sweepOn && stamp > nextSweep) {
        sweepOn = true;
        sweepT0 = stamp;
        nextSweep = stamp + 5600 + Math.random() * 2600;
      }
      if (stamp > nextPing) {
        ping(Math.random() * w, h * (0.18 + Math.random() * 0.56), stamp);
        nextPing = stamp + 2800 + Math.random() * 2600;
      }
      var sPos = 0;
      if (sweepOn) {
        var st = (stamp - sweepT0) / 2700;
        if (st >= 1) sweepOn = false;
        else sPos = -0.12 * (w + h) + st * 1.24 * (w + h);
      }
      if (pings.length) {
        pings = pings.filter(function (p) {
          return stamp - p.t0 < 1500;
        });
      }
      var busy = pOn || sweepOn || pings.length > 0;
      if (!busy && !dirty) return;

      ctx.clearRect(0, 0, w, h);

      // registration marks every sixth node keep the field reading as a map grid
      ctx.globalAlpha = 0.2;
      ctx.strokeStyle = tones[0];
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var rr = 0; rr < rows; rr += 6) {
        for (var cc = 0; cc < cols; cc += 6) {
          var cx = bx[rr * cols + cc];
          var cy = by[rr * cols + cc];
          ctx.moveTo(cx - 4.5, cy + 0.5);
          ctx.lineTo(cx + 5.5, cy + 0.5);
          ctx.moveTo(cx + 0.5, cy - 4.5);
          ctx.lineTo(cx + 0.5, cy + 5.5);
        }
      }
      ctx.stroke();

      var moving = false;
      for (var i = 0; i < count; i++) {
        var x = bx[i];
        var y = by[i];
        var tx = 0;
        var ty = 0;
        var b = 0;
        if (pOn) {
          var ddx = x - px;
          var ddy = y - py;
          var d2 = ddx * ddx + ddy * ddy;
          if (d2 < R * R) {
            var dd = Math.sqrt(d2) || 1;
            var k = 1 - dd / R;
            tx = (ddx / dd) * k * k * PUSH;
            ty = (ddy / dd) * k * k * PUSH;
            b = k * Math.sqrt(k);
          }
        }
        if (sweepOn) {
          var ds = Math.abs(x + y - sPos);
          if (ds < 120) {
            var ks = 1 - ds / 120;
            var bs = ks * ks * 0.5;
            if (bs > b) b = bs;
          }
        }
        for (var j = 0; j < pings.length; j++) {
          var p = pings[j];
          var pt = Math.max(0, (stamp - p.t0) / 1500);
          var pdx = x - p.x;
          var pdy = y - p.y;
          var pl = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
          var kp = (1 - Math.abs(pl - pt * 180) / 26) * (1 - pt);
          if (kp > 0) {
            if (kp > b) b = kp;
            tx += (pdx / pl) * kp * 6;
            ty += (pdy / pl) * kp * 6;
          }
        }
        vx[i] = (vx[i] + (tx - dx[i]) * 0.13) * 0.76;
        vy[i] = (vy[i] + (ty - dy[i]) * 0.13) * 0.76;
        dx[i] += vx[i];
        dy[i] += vy[i];
        if (vx[i] > 0.02 || vx[i] < -0.02 || vy[i] > 0.02 || vy[i] < -0.02) moving = true;
        var l = lift[i] + (b - lift[i]) * 0.32;
        if (l < 0.004) l = 0;
        else moving = true;
        lift[i] = l;
        ctx.globalAlpha = 0.16 + l * 0.84;
        ctx.fillStyle = tones[Math.round(l * 10)];
        ctx.beginPath();
        ctx.arc(x + dx[i], y + dy[i], 1.05 + l * 2.25, 0, TAU);
        ctx.fill();
      }

      // expanding rings for every ping
      for (var n = 0; n < pings.length; n++) {
        var pg = pings[n];
        var gt = Math.max(0, (stamp - pg.t0) / 1500);
        ctx.globalAlpha = 0.32 * (1 - gt);
        ctx.strokeStyle = tones[10];
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pg.x, pg.y, gt * 180, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      dirty = moving || busy;
    }

    resize();
    return { resize: resize, pointer: pointer, release: release, ping: ping, step: step, setTone: setTone };
  }

  /* ---------------------------------------------------------- pointer state */
  var pointer = { x: 0, y: 0, t: -99999, on: false };
  var wakePing = -99999;
  var heroW = 0;
  var heroH = 0;
  var glow = { x: 0.72, y: 0.46, tx: 0.72, ty: 0.46 };
  var mark = { x: 0, y: 0, tx: 0, ty: 0, text: '' };
  var grid = null;
  var heroVisible = true;

  function measureHero() {
    if (!hero) return;
    heroW = hero.clientWidth;
    heroH = hero.clientHeight;
    mark.x = heroW * 0.42;
    mark.y = heroH * 0.5;
  }

  function onPointerMove(e) {
    if (!hero) return;
    var r = hero.getBoundingClientRect();
    var t = now();
    var x = e.clientX - r.left;
    var y = e.clientY - r.top;
    var wake = t - pointer.t > 1500 && t - wakePing > 2400;
    pointer.x = x;
    pointer.y = y;
    pointer.t = t;
    pointer.on = e.pointerType !== 'touch';
    if (pointer.on) {
      glow.tx = Math.max(0, Math.min(1, pointer.x / Math.max(1, heroW)));
      glow.ty = Math.max(0, Math.min(1, pointer.y / Math.max(1, heroH)));
      mark.tx = pointer.x;
      mark.ty = pointer.y;
      if (grid) {
        grid.pointer(pointer.x, pointer.y, pointer.t);
        // coming back from idle: a single ripple marks where the pointer landed
        if (wake) {
          wakePing = t;
          grid.ping(pointer.x, pointer.y, t);
        }
      }
    }
  }
  function onPointerLeave() {
    pointer.on = false;
    if (grid) grid.release();
  }

  /* ------------------------------------------------------- frame loop (hero) */
  var frame = 0;
  var tickWarned = false;
  function tick(stamp) {
    frame = 0;
    if (!heroVisible || document.hidden) return;
    try {
      frameStep(stamp);
    } catch (err) {
      // a single bad frame must never freeze the hero
      if (!tickWarned) {
        tickWarned = true;
        console.warn('[cs2-home] hero frame failed:', err);
      }
    }
    frame = window.requestAnimationFrame(tick);
  }
  function frameStep(stamp) {
    var idle = stamp - pointer.t > 1500;

    if (grid) grid.step(stamp);

    // soft glow follows the pointer, otherwise it drifts on its own
    var gx = idle ? 0.72 + 0.16 * Math.sin(stamp / 3400) : glow.tx;
    var gy = idle ? 0.46 + 0.1 * Math.cos(stamp / 4100) : glow.ty;
    glow.x += (gx - glow.x) * 0.07;
    glow.y += (gy - glow.y) * 0.07;
    hero.style.setProperty('--mx', (glow.x * 100).toFixed(2) + '%');
    hero.style.setProperty('--my', (glow.y * 100).toFixed(2) + '%');

    // ruler marker: pointer position, or a slow patrol while idle
    var mx = idle ? heroW * (0.5 + 0.36 * Math.sin(stamp / 2900)) : mark.tx;
    var my = idle ? heroH * (0.5 + 0.3 * Math.cos(stamp / 3700)) : mark.ty;
    mark.x += (mx - mark.x) * (idle ? 0.045 : 0.24);
    mark.y += (my - mark.y) * (idle ? 0.045 : 0.24);
    if (marker) {
      marker.style.setProperty('--mark', mark.x.toFixed(1) + 'px');
      var text = 'X ' + pad4(mark.x) + ' · Y ' + pad4(mark.y);
      if (text !== mark.text && markerLabel) {
        mark.text = text;
        markerLabel.textContent = text;
      }
    }

    // headline glyphs lean toward the pointer
    if (chars.length && charCenters.length === chars.length) {
      for (var i = 0; i < chars.length; i++) {
        var c = charCenters[i];
        var want = 0;
        if (!idle && pointer.on) {
          var ddx = pointer.x - c.x;
          var ddy = pointer.y - c.y;
          var dist = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dist < 190) {
            var k = 1 - dist / 190;
            want = k * k * 9;
          }
        }
        if (Math.abs(want - c.lifted) > 0.04) {
          c.lifted += (want - c.lifted) * 0.24;
          if (Math.abs(want - c.lifted) < 0.04) c.lifted = want;
          if (c.lifted > 0.02) {
            chars[i].style.transform = 'translate3d(0,' + (-c.lifted).toFixed(2) + 'px,0) scale(' + (1 + c.lifted * 0.012).toFixed(4) + ')';
            if (!chars[i].parentNode.classList.contains('cs2-hero-title__mark')) {
              chars[i].style.color = 'color-mix(in srgb, var(--h-accent) ' + Math.round(Math.min(1, c.lifted / 7) * 70) + '%, var(--h-ink))';
            }
          } else {
            c.lifted = 0;
            chars[i].style.transform = '';
            chars[i].style.color = '';
          }
        }
      }
    }
  }
  function startLoop() {
    if (!frame && heroVisible && !document.hidden) frame = window.requestAnimationFrame(tick);
  }

  /* ---------------------------------------------------------- map rail drift */
  var drift = { dir: 1, hover: false, resumeAt: 0, visible: false, acc: 0 };
  var railFrame = 0;
  function driftStep(stamp) {
    if (!track || !drift.visible || drift.hover || stamp < drift.resumeAt) return;
    var max = track.scrollWidth - track.clientWidth;
    if (max <= 1) return;
    drift.acc += 0.55;
    var stepPx = Math.floor(drift.acc);
    if (!stepPx) return;
    drift.acc -= stepPx;
    var next = track.scrollLeft + stepPx * drift.dir;
    if (next >= max) {
      next = max;
      drift.dir = -1;
    } else if (next <= 0) {
      next = 0;
      drift.dir = 1;
    }
    track.scrollLeft = next;
  }
  function railTick(stamp) {
    railFrame = 0;
    if (!drift.visible || document.hidden) return;
    driftStep(stamp);
    railFrame = window.requestAnimationFrame(railTick);
  }
  function startRailLoop() {
    if (!railFrame && drift.visible && !document.hidden) railFrame = window.requestAnimationFrame(railTick);
  }
  function bindRail() {
    if (!track) return;
    track.addEventListener('pointerenter', function () {
      drift.hover = true;
    });
    track.addEventListener('pointerleave', function () {
      drift.hover = false;
      drift.resumeAt = now() + 1800;
    });
    track.addEventListener('pointerdown', function () {
      drift.hover = true;
    });
    track.addEventListener(
      'wheel',
      function () {
        drift.resumeAt = now() + 2400;
      },
      { passive: true }
    );
    track.addEventListener('focusin', function () {
      drift.hover = true;
    });
    track.addEventListener('focusout', function () {
      drift.hover = false;
      drift.resumeAt = now() + 1800;
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        drift.visible = entries[0].isIntersecting;
        if (drift.visible) startRailLoop();
      }).observe(track);
    } else {
      drift.visible = true;
      startRailLoop();
    }
  }

  /* --------------------------------------------- cards: tilt, spotlight, ping */
  function bindCard(el, tilt) {
    el.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var r = el.getBoundingClientRect();
      var x = e.clientX - r.left;
      var y = e.clientY - r.top;
      var nx = x / r.width - 0.5;
      var ny = y / r.height - 0.5;
      el.style.setProperty('--mx', x.toFixed(1) + 'px');
      el.style.setProperty('--my', y.toFixed(1) + 'px');
      el.style.setProperty('--glow', '1');
      if (tilt) {
        el.style.setProperty('--rx', (-ny * 6.5).toFixed(2) + 'deg');
        el.style.setProperty('--ry', (nx * 8.5).toFixed(2) + 'deg');
      } else {
        el.classList.add('is-hover');
        el.style.setProperty('--px', (-nx * 16).toFixed(1) + 'px');
        el.style.setProperty('--py', (-ny * 11).toFixed(1) + 'px');
      }
    });
    el.addEventListener('pointerleave', function () {
      el.style.setProperty('--glow', '0');
      if (tilt) {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      } else {
        el.classList.remove('is-hover');
        el.style.setProperty('--px', '0px');
        el.style.setProperty('--py', '0px');
      }
    });
  }

  function bindPings(items, every, visibleFlag) {
    var index = 0;
    var hovered = false;
    items.forEach(function (el) {
      el.addEventListener('pointerenter', function () {
        hovered = true;
      });
      el.addEventListener('pointerleave', function () {
        hovered = false;
      });
    });
    window.setInterval(function () {
      if (hovered || document.hidden || !visibleFlag()) return;
      var el = items[index % items.length];
      index++;
      el.classList.add('is-ping');
      window.setTimeout(function () {
        el.classList.remove('is-ping');
      }, 1500);
    }, every);
  }

  /* ------------------------------------------------------------ magnetic CTA */
  function bindMagnet(el) {
    el.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var r = el.getBoundingClientRect();
      var x = e.clientX - r.left - r.width / 2;
      var y = e.clientY - r.top - r.height / 2;
      el.style.transition = 'transform 0.14s ease-out, background-color 0.25s ease, border-color 0.25s ease, box-shadow 0.3s ease';
      el.style.transform = 'translate3d(' + (x * 0.2).toFixed(1) + 'px,' + (y * 0.32).toFixed(1) + 'px,0)';
    });
    el.addEventListener('pointerleave', function () {
      el.style.transition = '';
      el.style.transform = '';
    });
  }

  /* ------------------------------------------------------------------- start */
  function start() {
    splitTitle();
    initRoll();
    measureHero();
    measureTitle();
    root.classList.add('is-in');
    window.setTimeout(function () {
      root.classList.add('is-settled');
    }, 1900);

    if (stage) {
      stage.classList.add('is-loading');
      var watch = function () {
        if (stage.dataset.view) {
          stage.classList.remove('is-loading');
          stage.classList.add('is-ready');
          return true;
        }
        return false;
      };
      if (!watch() && 'MutationObserver' in window) {
        var mo = new MutationObserver(function () {
          if (watch()) mo.disconnect();
        });
        mo.observe(stage, { attributes: true, attributeFilter: ['data-view'] });
      }
    }

    if (reduced) return;

    grid = createGrid(canvas);
    if (grid) {
      if (fine) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.addEventListener('pointerleave', onPointerLeave);
      }
      hero.addEventListener('pointerdown', function (e) {
        var r = hero.getBoundingClientRect();
        grid.ping(e.clientX - r.left, e.clientY - r.top, now());
      });
      if ('MutationObserver' in window) {
        // follow the light / dark palette switch
        new MutationObserver(function () {
          grid.setTone(document.body.dataset.mdColorScheme === 'slate');
        }).observe(document.body, { attributeFilter: ['data-md-color-scheme'] });
      }
    }

    if (fine) {
      Array.prototype.forEach.call(root.querySelectorAll('[data-magnet]'), bindMagnet);
      Array.prototype.forEach.call(root.querySelectorAll('.launch-item'), function (el) {
        bindCard(el, true);
      });
      Array.prototype.forEach.call(root.querySelectorAll('.cs2-hcard'), function (el) {
        bindCard(el, false);
      });
    }

    bindRail();

    var toolsVisible = false;
    var tools = root.querySelector('.launch-list');
    if (tools && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        toolsVisible = entries[0].isIntersecting;
      }).observe(tools);
    }
    bindPings(Array.prototype.slice.call(root.querySelectorAll('.launch-item')), 2500, function () {
      return toolsVisible;
    });
    bindPings(Array.prototype.slice.call(root.querySelectorAll('.cs2-hcard')), 3200, function () {
      return drift.visible && !drift.hover;
    });

    if ('IntersectionObserver' in window && hero) {
      new IntersectionObserver(function (entries) {
        heroVisible = entries[0].isIntersecting;
        if (heroVisible) startLoop();
      }).observe(hero);
    }
    document.addEventListener('visibilitychange', function () {
      startLoop();
      startRailLoop();
    });
    window.addEventListener('resize', function () {
      measureHero();
      measureTitle();
      if (grid) grid.resize();
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measureTitle);
    }
    window.setTimeout(measureTitle, 1400);
    startLoop();
  }

  var started = false;
  function begin() {
    if (started) return;
    started = true;
    start();
  }

  if (d.classList.contains('cs2-boot-active') || d.classList.contains('cs2-arrive')) {
    window.addEventListener('cs2:ready', begin, { once: true });
    window.setTimeout(begin, 1800);
  } else {
    begin();
  }
})();
