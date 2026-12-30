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
import { LOOP_DURATION, REDUCED_MOTION_TIME, sequence } from './sequence';

const startAngle = 0.55;
const startElevation = 0.51;
const START_LOOP_TIME = 0.55;
const clamp = MathUtils.clamp;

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
  const setPieces = courtyard();
  const action = sequence();
  const fill = new HemisphereLight(0xfff8f1, 0xffd8b3, 1.82);
  const sun = new DirectionalLight(0xffefe1, 2.2);
  sun.position.set(-5, 10, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8.2, right: 8.2, bottom: -8.2, top: 8.2, near: 0.1, far: 34 });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00038;
  const rim = new DirectionalLight(0xffdbb9, 0.58);
  rim.position.set(4, 3, -6);
  const shadow = contactShadow();
  scene.add(fill, sun, rim, setPieces.mesh, setPieces.extras, shadow, action.group);

  const label = en
    ? 'Looping 3D B-site execute diorama. Drag or use arrow keys to orbit. Double-click or press Home to reset angle.'
    : '循环播放的 3D B 点快攻战术示意。拖动或按方向键可旋转视角，双击或按 Home 复位。';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', label);
  canvas.setAttribute('role', 'img');

  const abort = new AbortController();
  const opts = { signal: abort.signal };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let angle = startAngle;
  let elevation = startElevation;
  let targetAngle = startAngle;
  let targetElevation = startElevation;
  let time = reduced.matches ? REDUCED_MOTION_TIME : START_LOOP_TIME;
  let playing = !reduced.matches;
  let visible = false;
  let lost = false;
  let frame = 0;
  let last = 0;
  let width = 0;
  let height = 0;
  let reframe = true;
  let drag: { id: number; x: number; y: number; az: number; el: number } | null = null;
  let introFrom: number | null = reduced.matches ? null : performance.now();
  const lean = { x: 0, y: 0, tx: 0, ty: 0, stamp: -1e9 };

  function showTime(value: number) {
    time = ((value % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;
    action.seek(time);
    renderer.shadowMap.needsUpdate = true;
  }

  function requestDraw() {
    if (!frame && !lost && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function fitModel(yaw: number, pitch: number) {
    reframe = false;
    const h = Math.sin(pitch);
    const r = Math.cos(pitch);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const vertices = setPieces.mesh.geometry.getAttribute('position');
    let top = -Infinity;
    let bottom = Infinity;
    let extent = 0;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i);
      const z = vertices.getZ(i);
      const y = vertices.getY(i) * r - (x * sin + z * cos) * h;
      top = Math.max(top, y);
      bottom = Math.min(bottom, y);
      extent = Math.max(extent, Math.abs(x * cos - z * sin));
    }
    const span = Math.max(15.6, 2 * extent + 0.55, ((top - bottom + 0.85) * width) / height);
    const half = (span * height) / width / 2;
    const center = (top + bottom) / 2;
    Object.assign(camera, { left: -span / 2, right: span / 2, top: center + half, bottom: center - half });
    camera.updateProjectionMatrix();
    camera.position.set(23 * r * sin, 23 * h, 23 * r * cos);
    camera.lookAt(0, 0, 0);
  }

  function draw(now: number) {
    frame = 0;
    if (!visible || lost || document.hidden || width < 1 || height < 1) return;

    // Gentle intro settle when WebGL mounts on initial load.
    let introOffset = 0;
    if (introFrom !== null) {
      const t = clamp((now - introFrom) / 1200, 0, 1);
      introOffset = -0.18 * (1 - t) ** 3;
      if (t >= 1) introFrom = null;
    }

    // Smooth infinite round loop: hovering or dragging never kills playback.
    if (playing) {
      const dt = last ? Math.min(0.08, (now - last) / 1000) : 0;
      showTime(time + dt);
      last = now;
    } else {
      last = 0;
    }

    // Smoothly damp user drag / keyboard / reset targets.
    const orbitGap = Math.abs(targetAngle - angle) + Math.abs(targetElevation - elevation);
    if (reduced.matches && drag) {
      angle = targetAngle;
      elevation = targetElevation;
    } else {
      const damp = drag ? 0.28 : 0.095;
      angle += (targetAngle - angle) * damp;
      elevation += (targetElevation - elevation) * damp;
    }

    // Subtle idle orbital breathing blended with desktop pointer lean.
    const idle = now - lean.stamp > 2400;
    const tx = idle || reduced.matches ? 0 : lean.tx;
    const ty = idle || reduced.matches ? 0 : lean.ty;
    const leanGap = Math.abs(lean.x - tx) + Math.abs(lean.y - ty);
    lean.x += (tx - lean.x) * 0.06;
    lean.y += (ty - lean.y) * 0.06;

    const breatheYaw = !reduced.matches && !drag ? Math.sin(now / 3600) * 0.055 : 0;
    const breathePitch = !reduced.matches && !drag ? Math.sin(now / 4700) * 0.022 : 0;
    const yaw = angle + introOffset - lean.x * 0.24 + breatheYaw;
    const pitch = clamp(elevation + lean.y * 0.14 + breathePitch, 0.29, Math.PI / 2 - 0.001);

    if (reframe || orbitGap > 0.001 || introFrom !== null) {
      fitModel(yaw, pitch);
    } else {
      const h = Math.sin(pitch);
      const r = Math.cos(pitch);
      camera.position.set(23 * r * Math.sin(yaw), 23 * h, 23 * r * Math.cos(yaw));
      camera.lookAt(0, 0, 0);
    }

    if (leanGap > 0.002) {
      sun.position.set(-5 - lean.x * 2.2, 10, 4 + lean.y * 1.6);
      renderer.shadowMap.needsUpdate = true;
    }

    renderer.render(scene, camera);
    if (stage.dataset.view !== 'model') stage.dataset.view = 'model';
    if (playing || introFrom !== null || orbitGap > 0.001 || leanGap > 0.002) requestDraw();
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
    const night =
      (stage.dataset.tone || (document.body.dataset.mdColorScheme === 'slate' ? 'night' : 'day')) === 'night';
    fill.color.set(night ? 0x9ebfff : 0xfff8f1);
    fill.groundColor.set(night ? 0xc89284 : 0xffd8b3);
    fill.intensity = night ? 1.3 : 1.84;
    sun.color.set(night ? 0xffc690 : 0xffefe1);
    sun.intensity = night ? 2.2 : 2.18;
    rim.color.set(night ? 0x82caff : 0xffdbb9);
    rim.intensity = night ? 1.72 : 0.58;
    setPieces.setNight(night);
    action.setNight(night);
    renderer.shadowMap.needsUpdate = true;
    requestDraw();
  }

  function setTargetView(a: number, e: number, immediate = false) {
    introFrom = null;
    targetAngle = a;
    targetElevation = clamp(e, 0.29, Math.PI / 2 - 0.001);
    if (immediate) {
      angle = targetAngle;
      elevation = targetElevation;
    }
    reframe = true;
    requestDraw();
  }

  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.key) {
        case 'ArrowLeft':
          setTargetView(targetAngle + 0.18, targetElevation, reduced.matches);
          break;
        case 'ArrowRight':
          setTargetView(targetAngle - 0.18, targetElevation, reduced.matches);
          break;
        case 'ArrowUp':
          setTargetView(targetAngle, targetElevation + 0.12, reduced.matches);
          break;
        case 'ArrowDown':
          setTargetView(targetAngle, targetElevation - 0.12, reduced.matches);
          break;
        case 'Home':
          setTargetView(startAngle, startElevation, reduced.matches);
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
    'dblclick',
    () => setTargetView(startAngle, startElevation, reduced.matches),
    opts,
  );
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      introFrom = null;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, az: targetAngle, el: targetElevation };
      canvas.classList.add('turning');
    },
    opts,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.id !== e.pointerId || !width || !height) return;
      setTargetView(
        drag.az - ((e.clientX - drag.x) * 5.2) / width,
        drag.el + ((e.clientY - drag.y) * 2.1) / height,
        reduced.matches,
      );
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

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || reduced.matches) return;
      const box = stage.getBoundingClientRect();
      if (!box.width || !box.height) return;
      lean.tx = clamp((e.clientX - box.left) / box.width - 0.5, -0.5, 0.5);
      lean.ty = clamp((e.clientY - box.top) / box.height - 0.5, -0.5, 0.5);
      lean.stamp = performance.now();
      requestDraw();
    },
    { passive: true, signal: abort.signal },
  );

  reduced.addEventListener(
    'change',
    () => {
      playing = !reduced.matches;
      last = 0;
      if (reduced.matches) showTime(REDUCED_MOTION_TIME);
      requestDraw();
    },
    opts,
  );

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
    else {
      last = 0;
      requestDraw();
    }
  });
  const sizes = new ResizeObserver(fit);
  const theme = new MutationObserver(lighting);
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : requestDraw()), opts);

  stage.append(canvas);
  showTime(time);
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
    stage.removeAttribute('data-view');
  };
}
