import {
  AdditiveBlending,
  CatmullRomCurve3,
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

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));

function throwArc(start: Vector3, peak: Vector3, end: Vector3, tint: number) {
  const path = new QuadraticBezierCurve3(start, peak, end);
  const group = new Group();
  const line = new Mesh(new TubeGeometry(path, 60, 0.033, 6, false), new MeshBasicMaterial({ color: tint }));
  const ball = new Mesh(new SphereGeometry(0.108, 14, 10), new MeshBasicMaterial({ color: 0xfff3bf }));
  const glow = new Mesh(
    new SphereGeometry(0.22, 14, 10),
    new MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  group.add(line, ball, glow);
  const distance = path.getLengths(60);
  return {
    group,
    seek(t: number) {
      group.visible = t >= 0 && t < 1.2;
      if (!group.visible) return;
      const progress = clamp(t);
      // Keep the projectile's horizontal velocity constant over its flight.
      ball.position.copy(path.getPoint(progress));
      glow.position.copy(ball.position);
      const tail = Math.round(60 * clamp((t - 0.78) / 0.42));
      const visible = Math.round((60 * distance[Math.round(60 * progress)]) / distance[60]);
      line.geometry.setDrawRange(tail * 36, Math.max(0, visible - tail) * 36);
    },
  };
}

type Route = [number, number][];
const paths: Route[] = [
  [
    [-3.31, 2.48],
    [-1.9, 2.64],
    [-0.4, 2.1],
    [0.45, 1.26],
    [0.79, -0.49],
  ],
  [
    [-4.24, 2.41],
    [-2.45, 2.89],
    [-0.79, 2.49],
    [1.82, 2.35],
    [3.42, 1.35],
  ],
  [
    [-3.96, 3.61],
    [-2.12, 3.62],
    [-1.3, 2.64],
    [-1.12, 1.87],
    [-1.08, 0.43],
  ],
  [
    [-2.57, 3.96],
    [-1.54, 3.76],
    [-0.59, 3.3],
    [0.42, 2.64],
    [1.88, 1.14],
  ],
  [
    [-3.49, 1.57],
    [-3.29, 2.7],
    [-2.13, 2.99],
    [-0.47, 2.88],
  ],
  [
    [0.52, -2.68],
    [1.56, -2.54],
    [2.43, -2.14],
  ],
  [
    [4.28, 0.23],
    [4.64, 0.8],
    [4.49, 1.68],
  ],
];

export function sequence() {
  const group = new Group();
  const pieces = paths.map((points, i) => {
    const route = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)));
    const pawn = player(i < 5);
    const ring = new Mesh(
      new RingGeometry(0.326, 0.376, 32),
      new MeshBasicMaterial({ color: i < 5 ? 0xff550e : 0x108aff }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.038;
    pawn.add(ring);
    group.add(pawn);
    if (i >= 3) return { route, pawn };
    const track = new Mesh(
      new TubeGeometry(route, 48, 0.036, 5, false),
      new MeshBasicMaterial({ color: i < 5 ? 0xe75c16 : 0x248fff, transparent: true, opacity: 0.8 }),
    );
    track.position.y = 0.036;
    group.add(track);
    return { route, pawn, track };
  });
  const smoke = throwArc(
    new Vector3(-3.96, 0.9, 3.61),
    new Vector3(-1.98, 7.25, 0.5),
    new Vector3(0, 0.21, -2.61),
    0xfa4f0c,
  );
  const flash = throwArc(
    new Vector3(-2.57, 0.9, 3.96),
    new Vector3(0.03, 6.2, 2.18),
    new Vector3(2.63, 1.68, 0.4),
    0xffae19,
  );
  const cloud = new Group();
  const vapor = new MeshLambertMaterial({ color: 0xced6dc, transparent: true, opacity: 0.87, depthWrite: false });
  for (let i = 0; i < 13; i++) {
    const puff = new Mesh(new IcosahedronGeometry(0.59 + (i % 3) * 0.096, 1), vapor);
    const r = i % 3 === 0 ? 0.32 : 0.82;
    puff.position.set(Math.sin(i * 2.4) * r, 0.43 + ((i * 5) % 7) * 0.115, Math.cos(i * 2.4) * r);
    cloud.add(puff);
  }
  cloud.position.set(0, 0, -2.61);
  const burst = new Mesh(
    new SphereGeometry(1, 24, 12),
    new MeshBasicMaterial({
      color: 0xffecab,
      transparent: true,
      opacity: 0.9,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  burst.position.set(2.63, 1.68, 0.4);
  group.add(smoke.group, flash.group, cloud, burst);
  return {
    group,
    seek(time: number) {
      smoke.seek((time - 0.13) / 2.55);
      flash.seek((time - 3.16) / 2.02);
      const size = smooth((time - 2.61) / 0.84);
      cloud.visible = size > 0;
      cloud.scale.set(size, size * 0.93, size);
      const pop = clamp((time - 5.13) / 0.84);
      burst.visible = pop > 0 && pop < 1;
      burst.scale.setScalar(0.1 + Math.sqrt(pop) * 1.53);
      burst.material.opacity = (1 - pop) ** 2;
      pieces.forEach(({ pawn, route, track }, i) => {
        const delay = [4.93, 5.15, 5.4, 5.75, 6.15, 2.4, 5.15][i];
        const t = smooth((time - delay) / (i === 5 ? 1.3 : 3.15));
        pawn.position.copy(route.getPointAt(t));
        pawn.rotation.y = i < 5 ? -0.88 : 2.48;
        if (t > 0 && t < 1) {
          const dir = route.getTangentAt(t);
          pawn.rotation.y = Math.atan2(-dir.x, -dir.z);
          pawn.position.y += 0.034 * Math.abs(Math.sin(t * 32));
        }
        track?.geometry.setDrawRange(0, Math.floor(48 * t) * 30);
      });
    },
  };
}
