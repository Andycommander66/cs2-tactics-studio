import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three';

type Point = [number, number, number];
const up = new Vector3(0, 1, 0);

// Bake each rigid object into a single vertex-coloured mesh. No remote textures,
// model downloads, per-brick materials or per-frame geometry changes.
class Model {
  private points: number[] = [];
  private colors: number[] = [];

  part(source: BufferGeometry, position: Point, hex: number, rotation = new Quaternion(), shade = true) {
    const geo = source.index ? source.toNonIndexed() : source;
    geo.applyMatrix4(new Matrix4().makeRotationFromQuaternion(rotation));
    const vertices = geo.getAttribute('position');
    const tint = new Color(hex);
    for (let i = 0; i < vertices.count; i++) {
      const vy = vertices.getY(i) + position[1];
      this.points.push(
        vertices.getX(i) + position[0],
        vy,
        vertices.getZ(i) + position[2],
      );
      let factor = 1;
      if (shade && vy >= 0) {
        factor = vy < 0.7 ? 0.88 + 0.12 * (vy / 0.7) : 1 + Math.min(0.06, (vy - 0.7) * 0.014);
      }
      this.colors.push(
        Math.min(1, tint.r * factor),
        Math.min(1, tint.g * factor),
        Math.min(1, tint.b * factor),
      );
    }
    geo.dispose();
    if (source !== geo) source.dispose();
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    angle = 0,
    shade = true,
  ) {
    this.part(
      new BoxGeometry(w, h, d),
      [x, y + h / 2, z],
      color,
      new Quaternion().setFromAxisAngle(up, angle),
      shade,
    );
  }

  rod(start: Point, end: Point, r: number, hex: number, tip = r, sides = 8, shade = true) {
    const dir = new Vector3(...end).sub(new Vector3(...start));
    const center = new Vector3(...start).addScaledVector(dir, 0.5);
    this.part(
      new CylinderGeometry(tip, r, dir.length(), sides),
      center.toArray(),
      hex,
      new Quaternion().setFromUnitVectors(up, dir.normalize()),
      shade,
    );
  }

  mesh(transparent = false) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    const mesh = new Mesh(
      geometry,
      new MeshLambertMaterial({ vertexColors: true, transparent, opacity: 1, depthWrite: true }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

const wall = 0xeab977,
  plaster = 0xffe2b8,
  trim = 0xffebc9,
  brick = 0xb56843;
const teal = 0x20757b,
  deep = 0x183c49,
  blue = 0x529298,
  timber = 0x754e34,
  iron = 0x3a3a38;
const paint = 0xd9511b;

// A small original cutaway set. Coordinates are illustrative, not game-map callouts.
export function courtyard() {
  const m = new Model();
  const box = m.box.bind(m);
  const rod = m.rod.bind(m);

  // Layered plinth with a recessed rim and crisp unshaded sandstone pavers.
  box(0, -0.75, 0, 11.8, 0.25, 8.9, 0x393633, 0, false);
  box(0, -0.54, 0, 12, 0.09, 9.1, 0xae7044, 0, false);
  box(0, -0.46, 0, 12.1, 0.39, 9.2, 0xca9259, 0, false);
  box(0, -0.08, 0, 12.1, 0.055, 9.2, 0x967757, 0, false);
  const tiles = [0xead4ad, 0xe5cda9, 0xeedbb9, 0xe7cfab, 0xe8d1ae];
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 8; j++) {
      box(
        (i - 4.5) * 1.21,
        -0.03,
        (j - 3.5) * 1.15,
        1.199,
        0.03,
        1.139,
        tiles[(i * 3 + j * j + i * j) % 5],
        0,
        false,
      );
    }
  for (const i of [-5, -4, 4, 5]) box(i, -0.38, 4.605, 0.56, 0.2, 0.018, 0xa66b46, 0, false);

  function house(x: number, z: number, w: number, d: number, h: number, color: number) {
    box(x, 0, z, w, h, d, color);
    box(x, 0, z, w + 0.05, 0.32, d + 0.05, 0xb08258);
    box(x, h - 0.22, z, w + 0.16, 0.11, d + 0.16, trim);
    box(x, h, z, w - 0.16, 0.012, d - 0.16, 0xb99068);
    for (const sign of [-1, 1]) {
      box(x, h, z + (sign * (d - 0.14)) / 2, w, 0.21, 0.14, color);
      box(x + (sign * (w - 0.14)) / 2, h, z, 0.14, 0.21, d - 0.26, color);
    }
    box(x, h + 0.02, z, w - 0.49, 0.04, d - 0.49, 0xeac79a);
  }
  function shutter(x: number, y: number, z: number, w: number, h: number) {
    box(x, y, z, w, 0.95 * h, 0.045, deep);
    box(x, y - 0.09, z, w + 0.2, 0.095, 0.15, trim);
    box(x, y + h - 0.04, z, w + 0.21, 0.09, 0.17, timber);
    for (let i = 0; i < 6; i++)
      box(x + ((i - 2.5) * w) / 6, y + 0.014, z + 0.04, w / 6 - 0.016, h - 0.1, 0.047, i % 2 ? teal : blue);
    for (const k of [0.2, 0.7]) box(x, y + h * k, z + 0.07, w, 0.062, 0.042, deep);
  }
  function crate(x: number, y: number, z: number, size: number, color = 0xbb7941) {
    box(x, y, z, size, size, size, color);
    const edge = size / 2;
    const band = color === teal ? deep : 0x84502c;
    const pale = color === teal ? blue : 0xf3bc7b;
    for (const sign of [-1, 1]) {
      box(x + sign * edge * 0.75, y, z, 0.082, size + 0.024, size + 0.018, band);
      box(x, y, z + sign * edge * 0.75, size + 0.022, size + 0.028, 0.08, band);
      box(x, y + (sign + 1) * edge * 0.92, z, size + 0.028, 0.074, size + 0.028, pale);
    }
    // Stencil plate and strap seam for crisp military-crate read.
    box(x, y + size * 0.5, z + edge + 0.014, size * 0.34, 0.14, 0.016, trim);
    box(x, y + size * 0.5, z + edge + 0.022, size * 0.22, 0.036, 0.01, color === teal ? deep : 0x7d4c2c);
    box(x + edge + 0.014, y + size * 0.5, z, 0.016, 0.14, size * 0.28, trim);
  }
  function arch(x: number, z: number, w: number, h: number, r: number, color: number) {
    const spring = h - r - 0.44;
    const shape = new Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(-r, 0);
    shape.lineTo(-r, spring);
    shape.absarc(0, spring, r, Math.PI, 0, true);
    shape.lineTo(r, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(w / 2, h);
    shape.lineTo(-w / 2, h);
    shape.closePath();
    m.part(new ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: false, curveSegments: 10 }), [x, 0, z], color);
    box(x, h, z + 0.2, w + 0.1, 0.13, 0.56, trim);
    for (const side of [-1, 1]) {
      box(x + side * (r + 0.075), 0, z + 0.22, 0.15, spring, 0.52, plaster);
      box(x + side * (r + 0.075), spring - 0.18, z + 0.22, 0.25, 0.18, 0.62, trim);
    }
    for (let i = 0; i < 13; i++) {
      const theta = ((i + 0.5) * Math.PI) / 13;
      m.part(
        new BoxGeometry((r + 0.09) * 0.235, i === 6 ? 0.28 : 0.175, 0.56),
        [x + (r + 0.08) * Math.cos(theta), spring + (r + 0.08) * Math.sin(theta), z + 0.21],
        i % 2 ? plaster : trim,
        new Quaternion().setFromEuler(new Euler(0, 0, theta - Math.PI / 2)),
      );
    }
    // Recessed dark tunnel backing and ajar wooden double-doors inside the arch.
    box(x, 0, z - 0.2, w * 0.63, h * 0.87, 0.36, 0x201d1c, 0, false);
    box(x, 0, z + 0.21, r * 2.02, 0.04, 0.54, 0x99795b, 0, false);
    box(x - 0.64, 0.02, z + 0.06, 0.62, spring + 0.48, 0.08, 0x6f4a30, 0.24);
    box(x - 0.64, 0.45, z + 0.11, 0.58, 0.06, 0.03, iron, 0.24);
    box(x - 0.64, 1.15, z + 0.11, 0.58, 0.06, 0.03, iron, 0.24);
    box(x + 0.66, 0.02, z + 0.03, 0.62, spring + 0.48, 0.08, 0x6a462c, -0.32);
    box(x + 0.66, 0.45, z + 0.08, 0.58, 0.06, 0.03, iron, -0.32);
    box(x + 0.66, 1.15, z + 0.08, 0.58, 0.06, 0.03, iron, -0.32);
  }

  // Rooftops, gateway and balcony along the far edge.
  house(-4.66, -2.64, 2.74, 3.58, 3.54, wall);
  house(-2.43, -3.61, 1.78, 1.8, 2.43, plaster);
  arch(0.02, -4.02, 3.18, 2.68, 0.97, 0xd59659);
  house(3.1, -3.56, 3.2, 2.04, 3, 0xe9ad77);
  house(5.27, -3.15, 1.38, 2.81, 2.25, plaster);
  shutter(-4.63, 0.05, -0.84, 1.14, 1.81);
  shutter(-2.42, 0.88, -2.69, 0.83, 1.04);
  shutter(2.25, 1.58, -2.53, 0.77, 1.02);
  shutter(3.46, 1.58, -2.53, 0.77, 1.02);
  shutter(5.25, 0.91, -1.72, 0.67, 0.86);
  for (const z of [-3.52, -2.34, -1.42]) {
    box(-3.28, 2.15, z, 0.06, 0.84, 0.5, deep);
    box(-3.23, 2.11, z, 0.16, 0.08, 0.63, trim);
    for (const i of [-1, 1]) box(-3.23, 2.16, z + i * 0.1, 0.04, 0.84, 0.035, timber);
  }
  for (let i = 0; i < 10; i++) {
    const shade = i % 2 ? teal : trim;
    const x = -5.61 + i * 0.217;
    m.part(
      new BoxGeometry(0.218, 0.055, 0.85),
      [x, 2.14, -0.48],
      shade,
      new Quaternion().setFromEuler(new Euler(0.24, 0, 0)),
    );
    box(x, 1.9, -0.08, 0.216, 0.15, 0.055, shade);
  }
  box(2.92, 1.39, -2.27, 2.76, 0.17, 0.68, timber);
  box(2.92, 1.93, -1.97, 2.76, 0.06, 0.07, deep);
  for (let i = 0; i < 14; i++) box(1.64 + i * 0.198, 1.54, -1.97, 0.043, 0.4, 0.046, deep);
  // Faceted copper dome and rooftop tanks.
  rod([-4.66, 3.56, -2.67], [-4.66, 3.98, -2.67], 0.98, plaster, 0.98, 16);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI) / 10,
      b = ((i + 1) * Math.PI) / 10;
    rod(
      [-4.66, 3.98 + Math.sin(a) * 0.84, -2.67],
      [-4.66, 3.98 + Math.sin(b) * 0.84, -2.67],
      1.02 * Math.cos(a),
      i === 0 ? deep : teal,
      1.02 * Math.cos(b),
      16,
    );
  }
  rod([-4.66, 4.81, -2.67], [-4.66, 5.18, -2.67], 0.07, 0xd9973c, 0.018);
  for (const x of [3.56, 2.69]) {
    rod([x, 3, -3.64], [x, 3.76, -3.64], 0.37, 0xd3b483);
    for (const y of [3.17, 3.62, 3.76]) rod([x, y, -3.64], [x, y + 0.04, -3.64], 0.39, 0x8b7356);
  }
  for (const x of [-3.61, 1.94]) rod([x, 3, -3.85], [x, 4.52, -3.85], 0.033, iron);
  for (const sag of [0.75, 1.18]) {
    const point = (t: number): Point => [-3.61 + 5.55 * t, 4.41 - 4 * sag * t * (1 - t), -3.85];
    for (let i = 0; i < 12; i++) rod(point(i / 12), point((i + 1) / 12), 0.012, iron);
  }

  // Front cutaways leave the play visible from the default camera.
  box(-5.72, 0, 1.17, 0.46, 1.25, 3.8, wall);
  box(-5.72, 1.25, 1.17, 0.56, 0.1, 3.9, trim);
  box(-4.83, 0, -0.38, 1.75, 0.92, 1.08, wall);
  for (let i = 0; i < 6; i++) box(-4.68, 0, 0.27 + i * 0.24, 1.39, (6 - i) * 0.15, 0.245, plaster);
  box(-2.32, 0, 0.18, 0.44, 1.37, 3.5, 0xe7af75);
  box(-2.32, 1.37, 0.18, 0.5, 0.12, 3.57, trim);
  for (const z of [-1.44, 1.88]) box(-2.32, 0, z, 0.62, 1.66, 0.58, wall);
  for (const z of [1.88, -1.44]) box(-2.32, 1.66, z, 0.69, 0.14, 0.67, trim);
  box(1.47, 0, 3.98, 3.61, 0.71, 1.14, wall);
  box(1.47, 0.71, 3.98, 3.66, 0.08, 1.2, plaster);
  for (let i = 0; i < 5; i++) box(3.43 + i * 0.27, 0, 3.97, 0.275, (5 - i) * 0.15, 1.1, plaster);
  box(5.77, 0, 0.48, 0.47, 1.22, 4.41, brick);
  box(5.77, 1.22, 0.48, 0.56, 0.1, 4.48, trim);

  // Low sandstone sandbag cover trim near the left tunnel entry corner.
  for (const [bx, by, bz, bw, bh, bd, rot] of [
    [-3.72, 0, 4.22, 0.62, 0.22, 0.34, 0.1],
    [-3.12, 0, 4.28, 0.58, 0.22, 0.33, -0.08],
    [-3.42, 0.21, 4.25, 0.56, 0.2, 0.3, 0.04],
  ]) {
    box(bx, by, bz, bw, bh, bd, 0xc39d6d, rot);
  }

  for (const [x, y, z, s, c] of [
    [-1.53, 0, -0.58, 0.93, teal],
    [-1.58, 0.95, -0.53, 0.74, 0xc38a57],
    [-0.68, 0, -0.79, 0.74, 0xb8723e],
    [3.44, 0, -1.16, 0.97, teal],
    [4.43, 0, -1.15, 0.93, teal],
    [3.45, 1, -1.17, 0.88, 0xd69d5e],
    [4.83, 0, 2.81, 0.89, teal],
    [5.57, 0, 3.57, 0.7, 0xb37243],
    [-5.12, 0, 3.63, 0.9, 0xc38a57],
    [0.32, 0.8, 4.03, 0.82, teal],
  ])
    crate(x, y, z, s, c);

  // Site paint, stylised B and corner brackets (flat/unshaded for legibility).
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      box(1.7 + u * 1.32, 0.006, 0.13 + v * 1.37, 0.69, 0.013, 0.075, paint, 0, false);
      box(1.7 + u * 1.63, 0.006, 0.13 + v * 1.06, 0.075, 0.013, 0.69, paint, 0, false);
    }
  box(1.38, 0.013, 0.08, 0.19, 0.018, 1.31, paint, 0, false);
  for (const z of [-0.49, 0.08, 0.65]) box(1.7, 0.013, z, 0.73, 0.018, 0.16, paint, 0, false);
  for (const z of [-0.21, 0.36]) box(2.04, 0.013, z, 0.17, 0.018, 0.46, paint, 0, false);

  // Wrought-iron wall lantern brackets (bulbs live in `extras` for night-mode glow).
  const lanternCoords: Point[] = [
    [-3.95, 1.56, -0.78],
    [1.28, 1.68, -3.52],
    [4.32, 1.64, -2.47],
  ];
  for (const [lx, ly, lz] of lanternCoords) {
    box(lx, ly + 0.06, lz - 0.06, 0.06, 0.06, 0.16, iron);
    box(lx, ly - 0.14, lz + 0.02, 0.14, 0.04, 0.14, iron);
    box(lx, ly + 0.08, lz + 0.02, 0.16, 0.045, 0.16, iron);
  }

  // Palm fronds are pleated triangles with a raised central rib.
  function palm(x: number, z: number, height: number) {
    rod([x, 0, z], [x - 0.14, height, z], 0.14, timber, 0.085);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4,
        len = 1.25 + (i % 4) * 0.13;
      const vertex = (t: number, offset: number): Point => [
        x - 0.14 + Math.cos(a) * t * len - Math.sin(a) * offset,
        height + Math.sin(t * Math.PI) * 0.44 - t * t * ((i % 3) * 0.38) - Math.abs(offset) * 0.64,
        z + Math.sin(a) * t * len + Math.cos(a) * offset,
      ];
      for (let j = 0; j < 7; j++)
        for (const sign of [-1, 1]) {
          const t = j / 7,
            u = (j + 1) / 7;
          const w = (v: number) => sign * 0.32 * Math.sqrt(Math.sin(v * Math.PI));
          const a1 = vertex(t, 0),
            b1 = vertex(u, 0),
            c = vertex(u, w(u)),
            d = vertex(t, w(t));
          const g = new BufferGeometry();
          g.setAttribute(
            'position',
            new Float32BufferAttribute((sign === 1 ? [a1, c, b1, a1, d, c] : [a1, b1, c, a1, c, d]).flat(), 3),
          );
          m.part(g, [0, 0, 0], [0x45715a, 0x5d864c, 0x799853, 0x396448][i % 4]);
        }
    }
  }
  palm(5.29, -0.18, 3.05);
  palm(-5.58, -0.45, 2.64);
  const mesh = m.mesh();
  mesh.material.side = DoubleSide; // Fronds are visible from both sides.

  // Dynamic lantern bulb + soft warm halo (stronger in slate/night theme).
  const extras = new Group();
  const bulbGeo = new SphereGeometry(0.068, 10, 8);
  const haloGeo = new SphereGeometry(0.28, 12, 8);
  const bulbMat = new MeshBasicMaterial({ color: 0xffdf99 });
  const haloMat = new MeshBasicMaterial({
    color: 0xffa852,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  for (const [lx, ly, lz] of lanternCoords) {
    const bulb = new Mesh(bulbGeo, bulbMat);
    bulb.position.set(lx, ly - 0.02, lz + 0.02);
    const halo = new Mesh(haloGeo, haloMat);
    halo.position.copy(bulb.position);
    extras.add(bulb, halo);
  }

  return {
    mesh,
    extras,
    setNight(night: boolean) {
      bulbMat.color.set(night ? 0xffe49e : 0xfff3d1);
      haloMat.opacity = night ? 0.56 : 0.12;
    },
  };
}

export function player(attacking: boolean, hasBomb = false) {
  const m = new Model();
  const suit = attacking ? 0xff6a2b : 0x1b88f5;
  const dark = attacking ? 0x8e2d14 : 0x143e7d;
  const trimTone = attacking ? 0xffa459 : 0x5cc5ff;

  // Base puck + directional front chevron pointing toward -z (aiming axis).
  m.part(
    new CircleGeometry(0.34, 24),
    [0, 0.025, 0],
    dark,
    new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0)),
    false,
  );
  m.rod([0, 0.03, 0], [0, 0.12, 0], 0.31, suit, 0.29, 16, false);
  const chevron = new Shape();
  chevron.moveTo(0, -0.45);
  chevron.lineTo(0.11, -0.29);
  chevron.lineTo(-0.11, -0.29);
  chevron.closePath();
  m.part(
    new ExtrudeGeometry(chevron, { depth: 0.024, bevelEnabled: false }),
    [0, 0.038, 0],
    trimTone,
    new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)),
    false,
  );

  // Legs, tactical torso, shoulder rig, helmet / visor.
  for (const side of [-1, 1]) m.rod([side * 0.13, 0.09, 0], [side * 0.1, 0.32, 0], 0.074, deep, 0.1);
  m.rod([0, 0.29, 0], [0, 0.6, 0], 0.165, suit, 0.225);
  m.box(0, 0.31, 0.165, 0.27, 0.27, 0.12, dark);
  m.rod([0, 0.59, 0], [0, 0.78, 0], 0.18, 0x243141, 0.19);
  m.part(new IcosahedronGeometry(0.205, 1).scale(1, 0.69, 1), [0, 0.78, 0], suit);
  // Subtle visor / bandana facing forward (-z).
  m.box(0, 0.68, -0.175, 0.24, 0.072, 0.06, attacking ? dark : 0x10283d);
  if (!attacking) m.box(0, 0.7, -0.202, 0.19, 0.032, 0.018, trimTone);

  // Arms and distinct weapon silhouettes (AK wood stock vs M4 suppressed matte).
  for (const side of [-1, 1]) m.rod([side * 0.17, 0.54, 0], [side * 0.1, 0.43, -0.22], 0.085, suit, 0.069);
  if (attacking) {
    m.box(0, 0.44, -0.14, 0.08, 0.085, 0.24, 0x8b4a26);
    m.box(0, 0.45, -0.34, 0.068, 0.068, 0.34, 0x2e2e2c);
    m.box(0, 0.36, -0.26, 0.044, 0.1, 0.06, 0x4b3526);
  } else {
    m.box(0, 0.44, -0.27, 0.08, 0.08, 0.48, 0x2c3238);
    m.box(0, 0.51, -0.22, 0.048, 0.038, 0.12, trimTone);
    m.rod([0, 0.48, -0.5], [0, 0.48, -0.63], 0.025, 0x1d2226, 0.025, 8);
  }

  // Optional C4 bomb pack strapped to carrier's back (+z).
  if (hasBomb) {
    m.box(0, 0.35, 0.245, 0.21, 0.15, 0.09, 0xc8a468);
    m.box(0, 0.415, 0.292, 0.11, 0.04, 0.015, 0x262626);
    m.box(0.06, 0.455, 0.292, 0.032, 0.032, 0.018, 0xff3b2f, 0, false);
  }

  return m.mesh(true);
}

// A single, soft contact layer keeps buildings and cover grounded even where
// direct sunlight never reaches. Generated once, independent of camera angle.
export function contactShadow() {
  const image = document.createElement('canvas');
  image.width = 768;
  image.height = 584;
  const ctx = image.getContext('2d')!;
  const scale = image.width / 12.1;
  ctx.translate(image.width / 2, image.height / 2);
  ctx.scale(scale, scale);
  for (const blur of [6, 23]) {
    ctx.filter = 'blur(' + blur + 'px)';
    ctx.fillStyle = 'rgba(0,0,0,.56)';
    for (const [x, z, w, d] of [
      [-4.66, -2.64, 2.74, 3.58],
      [-2.43, -3.61, 1.78, 1.8],
      [0.02, -4.02, 3.18, 0.9],
      [3.1, -3.56, 3.2, 2.04],
      [5.27, -3.15, 1.38, 2.81],
      [-5.72, 1.17, 0.46, 3.8],
      [-4.72, 0.3, 1.7, 1.8],
      [-2.32, 0.18, 0.51, 3.72],
      [1.47, 3.98, 3.61, 1.14],
      [-3.42, 4.24, 1.25, 0.5],
      [5.77, 0.48, 0.47, 4.41],
      [-1.13, -0.62, 1.74, 1],
      [3.91, -1.16, 1.95, 0.99],
      [4.84, 2.81, 0.89, 0.89],
      [5.54, 3.57, 0.71, 0.71],
      [-5.12, 3.63, 0.91, 0.91],
    ])
      ctx.fillRect(x - w / 2, z - d / 2, w, d);
  }
  const mat = new MeshBasicMaterial({
    map: new CanvasTexture(image),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const plane = new Mesh(new PlaneGeometry(12.1, 9.2), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.002;
  plane.renderOrder = -1;
  return plane;
}
