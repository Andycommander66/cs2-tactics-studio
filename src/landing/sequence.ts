import {
  AdditiveBlending,
  BoxGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  QuadraticBezierCurve3,
  RingGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { player } from './courtyard';

export const LOOP_DURATION = 12.8;
export const REDUCED_MOTION_TIME = 8.9;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => {
  const c = clamp(n);
  return c * c * (3 - 2 * c);
};

function throwArc(start: Vector3, peak: Vector3, end: Vector3, tint: number) {
  const path = new QuadraticBezierCurve3(start, peak, end);
  const group = new Group();
  const lineMat = new MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.92, depthWrite: false });
  const line = new Mesh(new TubeGeometry(path, 60, 0.032, 6, false), lineMat);
  const ballMat = new MeshBasicMaterial({ color: 0xfff3bf, transparent: true, opacity: 1 });
  const ball = new Mesh(new SphereGeometry(0.105, 14, 10), ballMat);
  const glowMat = new MeshBasicMaterial({
    color: tint,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const glow = new Mesh(new SphereGeometry(0.22, 14, 10), glowMat);
  line.castShadow = ball.castShadow = glow.castShadow = false;
  line.receiveShadow = ball.receiveShadow = glow.receiveShadow = false;
  group.add(line, ball, glow);
  const distance = path.getLengths(60);
  return {
    group,
    seek(t: number) {
      group.visible = t >= 0 && t < 1.25;
      if (!group.visible) return;
      const progress = clamp(t);
      const fade = 1 - smooth((t - 0.92) / 0.33);
      ball.position.copy(path.getPoint(progress));
      glow.position.copy(ball.position);
      lineMat.opacity = 0.92 * fade;
      ballMat.opacity = fade;
      glowMat.opacity = 0.65 * fade;
      const tail = Math.round(60 * clamp((t - 0.72) / 0.48));
      const visible = Math.round((60 * distance[Math.round(60 * progress)]) / distance[60]);
      line.geometry.setDrawRange(tail * 36, Math.max(0, visible - tail) * 36);
    },
  };
}

function tracerBolt(from: Vector3, to: Vector3, tint: number) {
  const dir = new Vector3().subVectors(to, from);
  const length = dir.length();
  const mat = new MeshBasicMaterial({
    color: tint,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new Mesh(new BoxGeometry(0.038, 0.038, Math.min(0.95, length * 0.34)), mat);
  mesh.castShadow = mesh.receiveShadow = false;
  const muzzleMat = new MeshBasicMaterial({
    color: 0xfff0b3,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const muzzle = new Mesh(new SphereGeometry(0.14, 10, 8), muzzleMat);
  muzzle.position.copy(from);
  muzzle.castShadow = muzzle.receiveShadow = false;
  const group = new Group();
  group.add(mesh, muzzle);
  return {
    group,
    seek(t: number) {
      group.visible = t > 0 && t < 1;
      if (!group.visible) return;
      mesh.position.lerpVectors(from, to, t);
      mesh.lookAt(to);
      const pulse = Math.sin(clamp(t) * Math.PI);
      mat.opacity = 0.95 * pulse;
      muzzleMat.opacity = Math.max(0, 1 - t * 4.5);
      muzzle.scale.setScalar(0.6 + t * 1.4);
    },
  };
}

type Route = [number, number][];
const paths: Route[] = [
  // T#0: arch entry
  [
    [-3.31, 2.48],
    [-1.9, 2.64],
    [-0.4, 2.1],
    [0.45, 1.26],
    [0.79, -0.49],
  ],
  // T#1: wide right entry
  [
    [-4.24, 2.41],
    [-2.45, 2.89],
    [-0.79, 2.49],
    [1.82, 2.35],
    [3.42, 1.35],
  ],
  // T#2: arch support / smoke thrower
  [
    [-3.96, 3.61],
    [-2.12, 3.62],
    [-1.3, 2.64],
    [-1.12, 1.87],
    [-1.08, 0.43],
  ],
  // T#3: C4 carrier -> painted B site
  [
    [-2.57, 3.96],
    [-1.54, 3.76],
    [-0.59, 3.3],
    [0.42, 2.64],
    [1.46, 0.72],
  ],
  // T#4: rear flank watch
  [
    [-3.49, 1.57],
    [-3.29, 2.7],
    [-2.13, 2.99],
    [-0.47, 2.88],
  ],
  // CT#5: arch rotator falls back when smoke pops
  [
    [0.52, -2.68],
    [1.56, -2.54],
    [2.43, -2.14],
  ],
  // CT#6: triple-box anchor flushed by molotov into crossfire
  [
    [4.28, 0.23],
    [4.64, 0.8],
    [4.49, 1.68],
  ],
];

const moveDelays = [4.62, 4.82, 5.05, 5.35, 5.75, 2.3, 2.9];
const moveDurations = [3.05, 3.1, 2.95, 2.6, 2.55, 1.55, 1.85];
const postPlantAngles = [-0.28, -2.2, 0.16, 1.9, 1.48, 2.5, 2.1];

export function sequence() {
  const group = new Group();
  const pieces = paths.map((points, i) => {
    const attacking = i < 5;
    const route = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)));
    const pawn = player(attacking, i === 3);
    const pawnMat = pawn.material as MeshLambertMaterial;
    const ringMat = new MeshBasicMaterial({
      color: attacking ? 0xff5a18 : 0x1a8fff,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const ring = new Mesh(new RingGeometry(0.326, 0.378, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.038;
    ring.castShadow = ring.receiveShadow = false;
    pawn.add(ring);

    const spawnPulseMat = new MeshBasicMaterial({
      color: attacking ? 0xff7b3a : 0x45aaff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const spawnPulse = new Mesh(new RingGeometry(0.28, 0.39, 32), spawnPulseMat);
    spawnPulse.rotation.x = -Math.PI / 2;
    spawnPulse.position.set(points[0][0], 0.04, points[0][1]);
    spawnPulse.castShadow = spawnPulse.receiveShadow = false;
    group.add(pawn, spawnPulse);

    if (i >= 4) {
      return { route, pawn, pawnMat, ringMat, spawnPulse, spawnPulseMat, track: undefined, trackMat: undefined };
    }
    const trackMat = new MeshBasicMaterial({
      color: 0xe75c16,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const track = new Mesh(new TubeGeometry(route, 48, 0.034, 5, false), trackMat);
    track.position.y = 0.036;
    track.castShadow = track.receiveShadow = false;
    group.add(track);
    return { route, pawn, pawnMat, ringMat, spawnPulse, spawnPulseMat, track, trackMat };
  });

  // Utility throw arcs: smoke (arch), molotov (back-site crates), pop-flash (over wall).
  const smoke = throwArc(
    new Vector3(-3.96, 0.9, 3.61),
    new Vector3(-1.98, 7.1, 0.45),
    new Vector3(0.02, 0.2, -2.61),
    0xfa4f0c,
  );
  const molotov = throwArc(
    new Vector3(-3.31, 0.9, 2.48),
    new Vector3(0.32, 5.7, 0.9),
    new Vector3(3.88, 0.08, -0.32),
    0xff7a1a,
  );
  const flash = throwArc(
    new Vector3(-2.57, 0.9, 3.96),
    new Vector3(-0.08, 6.1, 2.18),
    new Vector3(2.48, 1.72, 0.42),
    0xffcb3b,
  );

  // Volumetric billowing smoke cloud with soft ground contact shadow disc.
  const cloud = new Group();
  const vapor = new MeshLambertMaterial({ color: 0xd8dfe4, transparent: true, opacity: 0.88, depthWrite: false });
  const puffs: { mesh: Mesh; base: Vector3; phase: number; scale: number }[] = [];
  for (let i = 0; i < 15; i++) {
    const baseScale = 0.56 + (i % 3) * 0.1;
    const puff = new Mesh(new IcosahedronGeometry(baseScale, 1), vapor);
    puff.castShadow = puff.receiveShadow = false;
    const r = i % 3 === 0 ? 0.3 : i % 4 === 0 ? 0.98 : 0.78;
    const base = new Vector3(
      Math.sin(i * 2.4) * r,
      0.42 + ((i * 5) % 7) * 0.115,
      Math.cos(i * 2.4) * r,
    );
    puff.position.copy(base);
    cloud.add(puff);
    puffs.push({ mesh: puff, base, phase: i * 1.13, scale: 1 });
  }
  const smokeDiscMat = new MeshBasicMaterial({
    color: 0x3b444e,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const smokeDisc = new Mesh(new CircleGeometry(1.55, 28), smokeDiscMat);
  smokeDisc.rotation.x = -Math.PI / 2;
  smokeDisc.position.set(0.02, 0.022, -2.61);
  smokeDisc.castShadow = smokeDisc.receiveShadow = false;
  cloud.position.set(0.02, 0, -2.61);

  // Back-site molotov fire patch: scorch decal, glowing ember pool, and flickering flame tongues.
  const fireGroup = new Group();
  fireGroup.position.set(3.88, 0.028, -0.32);
  const scorchMat = new MeshBasicMaterial({ color: 0x2a1a12, transparent: true, opacity: 0, depthWrite: false });
  const scorch = new Mesh(new CircleGeometry(0.92, 24), scorchMat);
  scorch.rotation.x = -Math.PI / 2;
  scorch.castShadow = scorch.receiveShadow = false;
  const emberMat = new MeshBasicMaterial({
    color: 0xff5a12,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const ember = new Mesh(new CircleGeometry(0.76, 24), emberMat);
  ember.rotation.x = -Math.PI / 2;
  ember.position.y = 0.006;
  ember.castShadow = ember.receiveShadow = false;
  fireGroup.add(scorch, ember);
  const flames: { mesh: Mesh; mat: MeshBasicMaterial; phase: number; baseH: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const rad = i === 0 ? 0.08 : 0.36 + (i % 2) * 0.16;
    const mat = new MeshBasicMaterial({
      color: i % 2 === 0 ? 0xffae26 : 0xff4d14,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const baseH = i === 0 ? 0.56 : 0.34 + (i % 3) * 0.08;
    const flame = new Mesh(new ConeGeometry(0.16 + (i % 2) * 0.05, baseH, 7), mat);
    flame.position.set(Math.cos(angle) * rad, baseH * 0.5, Math.sin(angle) * rad);
    flame.castShadow = flame.receiveShadow = false;
    fireGroup.add(flame);
    flames.push({ mesh: flame, mat, phase: i * 1.71, baseH });
  }

  // Pop-flash detonation burst, horizontal shockwave ring, and CT blind halo.
  const burstMat = new MeshBasicMaterial({
    color: 0xfff0b0,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const burst = new Mesh(new SphereGeometry(1, 24, 12), burstMat);
  burst.position.set(2.48, 1.72, 0.42);
  burst.castShadow = burst.receiveShadow = false;

  const shockMat = new MeshBasicMaterial({
    color: 0xffe48f,
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const shockRing = new Mesh(new RingGeometry(0.76, 0.96, 36), shockMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.set(2.48, 1.72, 0.42);
  shockRing.castShadow = shockRing.receiveShadow = false;

  const blindMat = new MeshBasicMaterial({
    color: 0xfff7d6,
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    depthWrite: false,
  });
  const blindHalo = new Mesh(new RingGeometry(0.19, 0.28, 24), blindMat);
  blindHalo.rotation.x = -Math.PI / 2;
  blindHalo.castShadow = blindHalo.receiveShadow = false;

  // Entry tracer bolts and CT elimination ring.
  const tracers = [
    { start: 5.72, dur: 0.36, bolt: tracerBolt(new Vector3(0.42, 0.52, 1.25), new Vector3(4.48, 0.5, 1.55), 0xffb347) },
    { start: 6.18, dur: 0.36, bolt: tracerBolt(new Vector3(4.46, 0.52, 1.58), new Vector3(1.18, 0.5, 2.38), 0x89d6ff) },
    { start: 6.46, dur: 0.34, bolt: tracerBolt(new Vector3(2.25, 0.52, 2.02), new Vector3(4.49, 0.48, 1.68), 0xffa638) },
    { start: 6.72, dur: 0.32, bolt: tracerBolt(new Vector3(0.68, 0.52, 0.14), new Vector3(4.49, 0.48, 1.68), 0xffd066) },
  ];
  const hitRingMat = new MeshBasicMaterial({
    color: 0xff453a,
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    depthWrite: false,
  });
  const hitRing = new Mesh(new RingGeometry(0.32, 0.45, 28), hitRingMat);
  hitRing.rotation.x = -Math.PI / 2;
  hitRing.position.set(4.49, 0.045, 1.68);
  hitRing.castShadow = hitRing.receiveShadow = false;

  // Planted 3D C4 unit on the painted B site + dual staggered beacon pulse rings.
  const c4Group = new Group();
  c4Group.position.set(1.72, 0.032, 0.18);
  const c4BodyMat = new MeshLambertMaterial({ color: 0xc8a468, transparent: true, opacity: 0 });
  const c4PadMat = new MeshBasicMaterial({ color: 0x262626, transparent: true, opacity: 0 });
  const c4LedMat = new MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0 });
  const c4Body = new Mesh(new BoxGeometry(0.34, 0.11, 0.24), c4BodyMat);
  c4Body.position.y = 0.055;
  const c4Pad = new Mesh(new BoxGeometry(0.16, 0.02, 0.14), c4PadMat);
  c4Pad.position.set(-0.04, 0.115, 0);
  const c4Led = new Mesh(new SphereGeometry(0.036, 10, 8), c4LedMat);
  c4Led.position.set(0.1, 0.125, -0.04);
  c4Body.castShadow = c4Pad.castShadow = c4Led.castShadow = false;
  c4Group.add(c4Body, c4Pad, c4Led);

  const c4Rings = [0, 1].map(() => {
    const mat = new MeshBasicMaterial({
      color: 0xff453a,
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
    });
    const ring = new Mesh(new RingGeometry(0.76, 0.88, 36), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(1.72, 0.042, 0.18);
    ring.castShadow = ring.receiveShadow = false;
    return { ring, mat };
  });

  group.add(
    smoke.group,
    molotov.group,
    flash.group,
    smokeDisc,
    cloud,
    fireGroup,
    burst,
    shockRing,
    blindHalo,
    hitRing,
    c4Group,
    ...tracers.map((item) => item.bolt.group),
    ...c4Rings.map((item) => item.ring),
  );

  return {
    group,
    setNight(night: boolean) {
      vapor.color.set(night ? 0xc2ccd7 : 0xdde3e8);
      smokeDiscMat.color.set(night ? 0x101318 : 0x5c4f41);
    },
    seek(rawTime: number) {
      const time = ((rawTime % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;
      const roundIn = smooth(time / 0.65);
      const roundOut = 1 - smooth((time - 11.55) / 1.0);
      const roundEnv = roundIn * roundOut;

      // Utility flight arcs.
      smoke.seek((time - 0.5) / 2.25);
      molotov.seek((time - 1.25) / 1.43);
      flash.seek((time - 3.15) / 1.67);

      // Smoke bloom, subtle billowing drift, and soft end-of-cycle dissipation.
      const smokeGrow = smooth((time - 2.38) / 0.78);
      const smokeFade = 1 - smooth((time - 10.65) / 1.7);
      const smokeAlpha = smokeGrow * smokeFade;
      cloud.visible = smokeAlpha > 0.005;
      smokeDisc.visible = cloud.visible;
      if (cloud.visible) {
        const swell = smokeGrow * (1 + (1 - smokeFade) * 0.24);
        cloud.scale.set(swell, swell * (0.93 + (1 - smokeFade) * 0.14), swell);
        cloud.position.y = (1 - smokeFade) * 0.58;
        vapor.opacity = 0.87 * smokeAlpha;
        smokeDiscMat.opacity = 0.32 * smokeAlpha;
        puffs.forEach(({ mesh, base, phase }) => {
          mesh.position.set(
            base.x + Math.sin(time * 0.85 + phase) * 0.055,
            base.y + Math.sin(time * 1.15 + phase * 0.7) * 0.045,
            base.z + Math.cos(time * 0.75 + phase) * 0.055,
          );
        });
      }

      // Molotov fire patch with organic flickering flame tongues.
      const fireAlpha = smooth((time - 2.62) / 0.45) * (1 - smooth((time - 8.45) / 0.85));
      fireGroup.visible = fireAlpha > 0.005;
      if (fireGroup.visible) {
        const radiusScale = 0.65 + 0.35 * smooth((time - 2.62) / 0.6);
        fireGroup.scale.set(radiusScale, 1, radiusScale);
        scorchMat.opacity = 0.55 * fireAlpha;
        emberMat.opacity = (0.48 + 0.14 * Math.sin(time * 11)) * fireAlpha;
        flames.forEach(({ mesh, mat, phase, baseH }) => {
          const flick = 0.76 + 0.34 * Math.sin(time * 12.5 + phase);
          mesh.scale.set(0.92 + 0.12 * Math.cos(time * 9 + phase), flick, 0.92 + 0.12 * Math.sin(time * 10 + phase));
          mesh.position.y = (baseH * flick) * 0.48;
          mat.opacity = 0.86 * fireAlpha;
        });
      }

      // Flashbang burst + expanding shockwave ring.
      const pop = clamp((time - 4.68) / 0.84);
      burst.visible = shockRing.visible = pop > 0 && pop < 1;
      if (burst.visible) {
        burst.scale.setScalar(0.1 + Math.sqrt(pop) * 1.48);
        burstMat.opacity = (1 - pop) ** 2 * 0.92;
        shockRing.scale.setScalar(0.25 + pop * 2.55);
        shockMat.opacity = (1 - pop) * 0.62;
      }

      // Tracers & elimination hit ring.
      tracers.forEach(({ start, dur, bolt }) => bolt.seek((time - start) / dur));
      const hitT = clamp((time - 6.72) / 0.75);
      hitRing.visible = hitT > 0 && hitT < 1;
      if (hitRing.visible) {
        hitRing.scale.setScalar(0.65 + hitT * 1.6);
        hitRingMat.opacity = (1 - hitT) * 0.85;
      }

      // Pawns: spawn fade-in, movement, crouch-plant, elimination fade, and loop-end dissolve.
      const trackFade = 1 - smooth((time - 11.2) / 1.05);
      const spawnPulseT = clamp((time - 0.04) / 0.78);
      pieces.forEach(({ pawn, pawnMat, ringMat, spawnPulse, spawnPulseMat, route, track, trackMat }, i) => {
        const delay = moveDelays[i];
        const dur = moveDurations[i];
        const rawMove = (time - delay) / dur;
        const t = smooth(rawMove);
        pawn.position.copy(route.getPointAt(t));

        // Orientation: follow tangent while moving, subtle alive scan when holding.
        if (t > 0 && t < 1) {
          const dir = route.getTangentAt(t);
          pawn.rotation.y = Math.atan2(-dir.x, -dir.z);
          pawn.position.y += 0.036 * Math.abs(Math.sin(t * 30));
        } else if (i === 3 && time >= 7.9 && time < 8.55) {
          pawn.rotation.y = -1.18;
        } else {
          pawn.rotation.y = postPlantAngles[i] + Math.sin(time * (1.25 + i * 0.21) + i) * 0.19;
        }

        // Brief crouch dip when bomb carrier plants C4.
        let crouchY = 1;
        if (i === 3 && time >= 7.82 && time < 8.62) {
          const plantEnv = Math.sin(clamp((time - 7.82) / 0.8) * Math.PI);
          crouchY = 1 - 0.14 * plantEnv;
        }

        // Individual elimination / fallback fade for CT defenders.
        let alive = 1;
        if (i === 6) alive = 1 - smooth((time - 6.75) / 0.52);
        if (i === 5) alive = 1 - smooth((time - 7.3) / 0.78);

        const opacity = roundEnv * alive;
        pawn.visible = opacity > 0.008;
        pawn.castShadow = opacity > 0.35;
        const scaleXZ = 0.9 + 0.1 * roundIn;
        pawn.scale.set(scaleXZ, scaleXZ * crouchY * (0.92 + 0.08 * alive), scaleXZ);
        pawnMat.opacity = opacity;
        ringMat.opacity = 0.95 * opacity;

        // Expanding spawn pulse ring as squad materializes.
        spawnPulse.visible = spawnPulseT > 0 && spawnPulseT < 1;
        if (spawnPulse.visible) {
          spawnPulse.scale.setScalar(0.8 + spawnPulseT * 1.1);
          spawnPulseMat.opacity = (1 - spawnPulseT) * 0.42;
        }

        // Blind halo hovering above CT#6 after pop-flash.
        if (i === 6) {
          const blindFade = smooth((time - 4.78) / 0.14) * (1 - smooth((time - 5.95) / 0.55));
          blindHalo.visible = blindFade > 0.01 && opacity > 0.1;
          if (blindHalo.visible) {
            blindHalo.position.set(pawn.position.x, pawn.position.y + 1.12, pawn.position.z);
            blindHalo.scale.setScalar(1 + 0.18 * Math.sin(time * 16));
            blindMat.opacity = 0.85 * blindFade;
          }
        }

        // Ground tactical route tubes fade cleanly before cycle wrap.
        if (track && trackMat) {
          track.visible = t > 0.01 && trackFade > 0.01;
          trackMat.opacity = 0.78 * trackFade;
          track.geometry.setDrawRange(0, Math.floor(48 * t) * 30);
        }
      });

      // Planted C4 & pulsing red beacon rings across B site.
      const c4Alpha = smooth((time - 8.38) / 0.25) * (1 - smooth((time - 11.55) / 0.8));
      c4Group.visible = c4Alpha > 0.008;
      if (c4Group.visible) {
        c4BodyMat.opacity = c4Alpha;
        c4PadMat.opacity = c4Alpha;
        const blink = Math.sin((time - 8.38) * 14) > 0.22 ? 1 : 0.2;
        c4LedMat.opacity = c4Alpha * blink;
      }
      c4Rings.forEach(({ ring, mat }, idx) => {
        if (!c4Group.visible) {
          ring.visible = false;
          return;
        }
        const phase = ((time - 8.38 + idx * 0.55) % 1.1) / 1.1;
        ring.visible = phase >= 0 && phase < 1;
        ring.scale.setScalar(0.28 + phase * 2.15);
        mat.opacity = (1 - phase) ** 1.4 * 0.68 * c4Alpha;
      });
    },
  };
}
