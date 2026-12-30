import {
  BufferGeometry,
  DirectionalLight,
  HemisphereLight,
  Material,
  MathUtils,
  Mesh,
  OrthographicCamera,
  PCFSoftShadowMap,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { courtyard, contactShadow } from './courtyard';
import { sequence } from './sequence';

const startAngle = 0.55;
const startElevation = 0.51;
const duration = 9.5;
const clamp = MathUtils.clamp;
const glyphs = {
  play: '<path d="M6 4l13 8-13 8Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 .7 6"/>',
  rotate: '<ellipse cx="12" cy="12" rx="10" ry="4.5"/><path d="M9 9l3 3 3-3M12 4v8"/>',
  above: '<path d="m12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
};
function icon(name: keyof typeof glyphs) {
  return (
    '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">' +
    glyphs[name] +
    '</svg>'
  );
}

export function mount(stage: HTMLElement, en: boolean) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) {
    stage.dataset.view = 'poster';
    return () => {};
  }
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new Scene();
  const camera = new OrthographicCamera(-8, 8, 6, -6, 0.1, 70);
  const model = courtyard();
  const action = sequence();
  const fill = new HemisphereLight(0xfff8f1, 0xffd8b3, 1.8);
  const sun = new DirectionalLight(0xffefcc, 2.25);
  sun.position.set(-5, 10, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, bottom: -8, top: 8, near: 0.1, far: 32 });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00038;
  const rim = new DirectionalLight(0xffd5a3, 0.56);
  rim.position.set(4, 3, -6);
  const shadow = contactShadow();
  scene.add(fill, sun, rim, model, shadow, action.group);

  const tr = (zh: string, english: string) => (en ? english : zh);
  const steps = [
    [tr('封烟', 'Smoke'), tr('封住拱门，挡住回防视线。', 'Smoke the arch to block the rotation.'), 2.04],
    [tr('闪光', 'Flash'), tr('高闪越过掩体，掩护第一身位。', 'Flash over cover for the entry player.'), 4.78],
    [tr('进点', 'Entry'), tr('两路进点，留一人看侧后。', 'Split the entry and leave a player on the flank.'), 9.5],
  ] as const;
  const label = tr(
    '按住拖动旋转视角，方向键调整，空格播放或暂停，Home 复位。',
    'Drag or use arrow keys to rotate. Space plays or pauses. Home resets the camera.',
  );
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', label);
  canvas.setAttribute('role', 'group');
  const controls = document.createElement('div');
  controls.className = 'scene-controls';
  const button = (name: string, type: keyof typeof glyphs) =>
    '<button type="button" data-view="' +
    type +
    '" title="' +
    name +
    '" aria-label="' +
    name +
    '">' +
    icon(type) +
    '</button>';
  controls.innerHTML =
    '<div class="scene-cameras">' +
    button(tr('俯视图', 'Top view'), 'above') +
    button(tr('重置视角', 'Reset view'), 'reset') +
    '</div>' +
    '<div class="scene-caption">' +
    icon('rotate') +
    tr('拖动旋转', 'Drag to rotate') +
    '</div>' +
    '<div class="scene-bar">' +
    button(tr('播放战术', 'Play tactic'), 'play') +
    steps
      .map(
        ([title, description], i) =>
          '<button type="button" data-phase="' +
          i +
          '" title="' +
          description +
          '"><span>0' +
          (i + 1) +
          '</span>' +
          title +
          '</button>',
      )
      .join('') +
    '</div><div class="scene-description" aria-live="polite"></div>';
  const play = controls.querySelector<HTMLButtonElement>('[data-view=play]')!;
  const reset = controls.querySelector<HTMLButtonElement>('[data-view=reset]')!;
  const above = controls.querySelector<HTMLButtonElement>('[data-view=above]')!;
  const phases = controls.querySelectorAll<HTMLButtonElement>('[data-phase]');
  const detail = controls.querySelector<HTMLElement>('.scene-description')!;
  const abort = new AbortController();
  const opts = { signal: abort.signal };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let angle = startAngle;
  let elevation = startElevation;
  let time: number = steps[0][2];
  let playing = false,
    started = false,
    visible = false,
    lost = false;
  let current = -1,
    frame = 0,
    last = 0;
  let width = 0,
    height = 0;
  let reframe = true;
  let from: number | null = null;
  let drag: { id: number; x: number; y: number; az: number; el: number } | null = null;
  // Idle behaviour: the round loops on its own, the camera leans toward the
  // pointer and sways gently once the pointer has been still for a moment.
  let auto = !reduced.matches;
  let holdUntil = 0;
  let lastInteract = -1e9;
  let hovering = false;
  const lean = { x: 0, y: 0, tx: 0, ty: 0, stamp: -1e9 };

  function touch() {
    auto = false;
    lastInteract = performance.now();
  }

  function showTime(value: number) {
    time = clamp(value, 0, duration);
    action.seek(time);
    renderer.shadowMap.needsUpdate = true;
    const index = time < 3 ? 0 : time < 5.85 ? 1 : 2;
    if (current !== index) {
      current = index;
      phases.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === current)));
      detail.textContent = steps[index][1];
      stage.dataset.phase = String(index);
    }
    stage.style.setProperty('--progress', (time / duration) * 100 + '%');
  }

  function setPlaying(run: boolean) {
    playing = run;
    last = 0;
    play.innerHTML = icon(run ? 'pause' : 'play');
    play.title = run ? tr('暂停', 'Pause') : tr('播放战术', 'Play tactic');
    play.setAttribute('aria-label', play.title);
    play.setAttribute('aria-pressed', String(run));
    stage.dataset.playing = String(run);
    if (run) requestDraw();
  }

  function draw(now: number) {
    frame = 0;
    if (!visible || lost || document.hidden || width < 1 || height < 1) return;
    if (from !== null) {
      const t = clamp((now - from) / 1250, 0, 1);
      angle = startAngle - 0.21 * (1 - t) ** 3;
      if (t >= 1) {
        reframe = true;
        from = null;
      }
    }
    if (playing) {
      if (time < duration) {
        showTime(time + (last ? Math.min(0.08, (now - last) / 1000) : 0));
        last = now;
        if (time >= duration) holdUntil = now + 1500;
      } else if (auto) {
        // hold the final frame for a beat, then replay the round
        last = now;
        if (now >= holdUntil) showTime(0);
      } else {
        setPlaying(false);
      }
    } else if (!reduced.matches && !hovering && !drag && from === null && now - lastInteract > 12000) {
      // nobody has touched the stage for a while: bring the loop back
      auto = true;
      started = true;
      showTime(0);
      setPlaying(true);
    }
    if (reframe || from !== null) fitModel();

    // Camera lean: eased toward the pointer, relaxing into a slow sway when idle.
    const idle = now - lean.stamp > 2400;
    const targetX = idle ? 0 : lean.tx;
    const targetY = idle ? 0 : lean.ty;
    const gap = Math.abs(lean.x - targetX) + Math.abs(lean.y - targetY);
    lean.x += (targetX - lean.x) * 0.055;
    lean.y += (targetY - lean.y) * 0.055;
    const settling = Math.abs(lean.x - targetX) + Math.abs(lean.y - targetY) > 0.0015;
    if (!drag) {
      const yaw = angle - lean.x * 0.3 + (idle ? Math.sin(now / 3300) * 0.045 : 0);
      const pitch = clamp(elevation + lean.y * 0.17, 0.29, Math.PI / 2 - 0.001);
      const h = Math.sin(pitch),
        r = Math.cos(pitch);
      camera.position.set(23 * r * Math.sin(yaw), 23 * h, 23 * r * Math.cos(yaw));
      camera.lookAt(0, 0, 0);
      if (gap > 0.0015) {
        sun.position.set(-5 - lean.x * 2.4, 10, 4 + lean.y * 1.8);
        renderer.shadowMap.needsUpdate = true;
      }
    }
    renderer.render(scene, camera);
    if (stage.dataset.view !== 'model') stage.dataset.view = 'model';
    if (playing || from !== null || settling || idle) requestDraw();
  }
  // Fit projected geometry instead of an axis-aligned box. The high dome and
  // the low front corner are at different depths as the camera orbits.
  function fitModel() {
    reframe = false;
    const h = Math.sin(elevation),
      r = Math.cos(elevation);
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    const vertices = model.geometry.getAttribute('position');
    let top = -Infinity,
      bottom = Infinity,
      extent = 0;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        z = vertices.getZ(i);
      const y = vertices.getY(i) * r - (x * sin + z * cos) * h;
      top = Math.max(top, y);
      bottom = Math.min(bottom, y);
      extent = Math.max(extent, Math.abs(x * cos - z * sin));
    }
    const span = Math.max(16, 2 * extent + 0.42, ((top - bottom + 0.66) * width) / height);
    const half = (span * height) / width / 2,
      center = (top + bottom) / 2;
    Object.assign(camera, { left: -span / 2, right: span / 2, top: center + half, bottom: center - half });
    camera.updateProjectionMatrix();
    camera.position.set(23 * r * sin, 23 * h, 23 * r * cos);
    camera.lookAt(0, 0, 0);
  }
  function requestDraw() {
    if (!frame && !lost && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function fit() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (width && height) {
      reframe = true;
      renderer.setPixelRatio(Math.min(2, Math.max(1.5, window.devicePixelRatio), 1400 / width));
      renderer.setSize(width, height, false);
      requestDraw();
    }
  }
  function lighting() {
    const night = (stage.dataset.tone || (document.body.dataset.mdColorScheme === 'slate' ? 'night' : 'day')) === 'night';
    fill.color.set(night ? 0x9ebfff : 0xfff8f1);
    fill.groundColor.set(night ? 0xca9487 : 0xffd8b3);
    fill.intensity = night ? 1.28 : 1.82;
    sun.color.set(night ? 0xffc58e : 0xffefe1);
    sun.intensity = night ? 2.18 : 2.17;
    rim.color.set(night ? 0x83cbff : 0xffdbb9);
    rim.intensity = night ? 1.7 : 0.56;
    renderer.shadowMap.needsUpdate = true;
    requestDraw();
  }
  function view(a: number, e: number) {
    touch();
    from = null;
    reframe = true;
    angle = a;
    elevation = clamp(e, 0.29, Math.PI / 2 - 0.001);
    above.setAttribute('aria-pressed', String(elevation > 1.56));
    requestDraw();
  }
  function toggle() {
    touch();
    if (!started || time >= duration) showTime(0);
    started = true;
    setPlaying(!playing);
  }
  play.addEventListener('click', toggle, opts);
  reset.addEventListener('click', () => view(startAngle, startElevation), opts);
  above.addEventListener(
    'click',
    () => (elevation > 1.56 ? view(startAngle, startElevation) : view(0, Math.PI / 2)),
    opts,
  );
  phases.forEach((btn, i) =>
    btn.addEventListener(
      'click',
      () => {
        touch();
        setPlaying(false);
        started = true;
        showTime(steps[i][2]);
        requestDraw();
      },
      opts,
    ),
  );

  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.key) {
        case 'ArrowLeft':
          view(angle + 0.17, elevation);
          break;
        case 'ArrowRight':
          view(angle - 0.17, elevation);
          break;
        case 'ArrowUp':
          view(angle, elevation + 0.12);
          break;
        case 'ArrowDown':
          view(angle, elevation - 0.12);
          break;
        case 'Home':
          view(startAngle, startElevation);
          break;
        case ' ':
          if (!e.repeat) toggle();
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    },
    opts,
  );
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      from = null;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, az: angle, el: elevation };
      canvas.classList.add('turning');
    },
    opts,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      view(drag.az - ((e.clientX - drag.x) * 5.4) / width, drag.el + ((e.clientY - drag.y) * 2.2) / height);
    },
    opts,
  );
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      drag = null;
      canvas.classList.remove('turning');
    },
    opts,
  );

  // Pointer lean: the camera follows the cursor anywhere on the page.
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      const box = stage.getBoundingClientRect();
      if (!box.width || !box.height) return;
      lean.tx = clamp((e.clientX - box.left) / box.width - 0.5, -0.5, 0.5);
      lean.ty = clamp((e.clientY - box.top) / box.height - 0.5, -0.5, 0.5);
      lean.stamp = performance.now();
      requestDraw();
    },
    { passive: true, signal: abort.signal },
  );
  stage.addEventListener('pointerenter', () => (hovering = true), opts);
  stage.addEventListener('pointerleave', () => (hovering = false), opts);

  function suspend() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      lost = true;
      suspend();
      stage.dataset.view = 'poster';
    },
    opts,
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false;
      fit();
      lighting();
    },
    opts,
  );
  const area = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) suspend();
    else requestDraw();
  });
  const sizes = new ResizeObserver(fit);
  const theme = new MutationObserver(lighting);
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : requestDraw()), opts);
  stage.append(canvas, controls);
  above.setAttribute('aria-pressed', 'false');
  setPlaying(false);
  showTime(time);
  if (!reduced.matches) {
    from = performance.now();
    showTime(0);
    started = true;
    setPlaying(true);
  }
  lighting();
  fit();
  sizes.observe(canvas);
  theme.observe(document.body, { attributeFilter: ['data-md-color-scheme'] });
  area.observe(stage);

  return () => {
    abort.abort();
    suspend();
    area.disconnect();
    theme.disconnect();
    sizes.disconnect();
    const materials = new Set<Material>();
    const geometries = new Set<BufferGeometry>();
    scene.traverse((item) => {
      if (item instanceof Mesh) {
        geometries.add(item.geometry);
        for (const mat of [item.material].flat()) materials.add(mat);
      }
    });
    for (const g of geometries) g.dispose();
    for (const mat of materials) mat.dispose();
    shadow.material.map?.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    canvas.remove();
    controls.remove();
    stage.removeAttribute('data-view');
    stage.removeAttribute('data-playing');
    stage.removeAttribute('data-phase');
  };
}
