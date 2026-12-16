import fs from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';

const GRID_SIZE = 160;
const RADAR_SIZE = 1024;
const MAPS_DIR = path.resolve('public/maps');
const OUT_FILE = path.resolve('src/data/navGrids.ts');

const GRID_KEYS = [
  { key: 'de_mirage', file: 'de_mirage_radar.png', alphaThresh: 115 },
  { key: 'de_inferno', file: 'de_inferno_radar.png', alphaThresh: 115 },
  { key: 'de_dust2', file: 'de_dust2_radar.png', alphaThresh: 115 },
  { key: 'de_ancient', file: 'de_ancient_radar.png', alphaThresh: 115 },
  { key: 'de_nuke', file: 'de_nuke_radar.png', alphaThresh: 115 },
  { key: 'de_nuke_lower', file: 'de_nuke_lower_radar.png', alphaThresh: 160 },
  { key: 'de_anubis', file: 'de_anubis_radar.png', alphaThresh: 115 },
  { key: 'de_train', file: 'de_train_radar.png', alphaThresh: 115 },
  { key: 'de_train_lower', file: 'de_train_lower_radar.png', alphaThresh: 145 },
  { key: 'de_overpass', file: 'de_overpass_radar.png', alphaThresh: 115 },
  { key: 'de_vertigo', file: 'de_vertigo_radar.png', alphaThresh: 115 },
  { key: 'de_vertigo_lower', file: 'de_vertigo_lower_radar.png', alphaThresh: 160 },
];

const CONNECTIVITY_PROBES = {
  de_mirage: [
    ['T Spawn', 892, 590],
    ['A Site', 557, 772],
    ['B Site', 236, 289],
    ['CT Spawn', 326, 676],
  ],
  de_inferno: [
    ['T Spawn', 100, 681],
    ['A Site', 831, 696],
    ['B Site', 497, 250],
    ['CT Spawn', 917, 359],
  ],
  de_dust2: [
    ['T Spawn', 332, 912],
    ['A Site', 814, 173],
    ['B Site', 213, 136],
    ['CT Spawn', 622, 186],
  ],
  de_ancient: [
    ['T Spawn', 532, 856],
    ['A Site', 310, 267],
    ['B Site', 766, 420],
    ['CT Spawn', 468, 176],
  ],
  de_nuke: [
    ['T Spawn', 220, 564],
    ['A Site', 588, 504],
    ['Secret', 696, 680],
    ['CT Spawn', 834, 502],
  ],
  de_nuke_lower: [
    ['Secret Lower', 678, 656],
    ['B Site', 584, 537],
    ['Ramp Lower', 582, 376],
  ],
  de_anubis: [
    ['T Spawn', 534, 904],
    ['A Site', 773, 255],
    ['B Site', 336, 504],
    ['CT Spawn', 468, 122],
  ],
  de_train: [
    ['T Spawn', 146, 142],
    ['A Site', 605, 515],
    ['B Site', 605, 818],
    ['CT Spawn', 882, 742],
  ],
  de_train_lower: [
    ['A Site', 605, 515],
    ['B Site', 605, 818],
  ],
  de_overpass: [
    ['T Spawn', 658, 916],
    ['A Site', 506, 211],
    ['B Site', 715, 329],
    ['CT Spawn', 442, 64],
  ],
  de_vertigo: [
    ['A Site', 721, 598],
    ['B Site', 227, 241],
    ['CT Spawn', 560, 240],
    ['Mid', 448, 328],
  ],
  de_vertigo_lower: [
    ['T Spawn', 412, 746],
    ['Mid Stairs', 332, 397],
    ['B Stairs', 192, 458],
  ],
};

function buildBitGrid(png, alphaThresh) {
  const cellPx = RADAR_SIZE / GRID_SIZE; // 6.4
  const grid = new Uint8Array(GRID_SIZE * GRID_SIZE);

  for (let cy = 0; cy < GRID_SIZE; cy++) {
    const yStart = Math.floor(cy * cellPx);
    const yEnd = Math.min(RADAR_SIZE - 1, Math.floor((cy + 1) * cellPx));
    for (let cx = 0; cx < GRID_SIZE; cx++) {
      const xStart = Math.floor(cx * cellPx);
      const xEnd = Math.min(RADAR_SIZE - 1, Math.floor((cx + 1) * cellPx));
      let total = 0;
      let walkable = 0;
      for (let py = yStart; py <= yEnd; py++) {
        for (let px = xStart; px <= xEnd; px++) {
          total++;
          const idx = (py * RADAR_SIZE + px) * 4;
          if (png.data[idx + 3] >= alphaThresh) {
            walkable++;
          }
        }
      }
      if (total > 0 && walkable / total >= 0.36) {
        grid[cy * GRID_SIZE + cx] = 1;
      }
    }
  }

  // Light 1-cell diagonal/pinch bridge closure so narrow doorways stay traversable
  const bridged = new Uint8Array(grid);
  for (let cy = 1; cy < GRID_SIZE - 1; cy++) {
    for (let cx = 1; cx < GRID_SIZE - 1; cx++) {
      const i = cy * GRID_SIZE + cx;
      if (grid[i] === 1) continue;
      const lr = grid[i - 1] && grid[i + 1];
      const ud = grid[i - GRID_SIZE] && grid[i + GRID_SIZE];
      if (lr || ud) {
        bridged[i] = 1;
      }
    }
  }
  return bridged;
}

function snapWalkableCell(grid, rx, ry) {
  const cx0 = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor((rx / RADAR_SIZE) * GRID_SIZE)));
  const cy0 = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor((ry / RADAR_SIZE) * GRID_SIZE)));
  if (grid[cy0 * GRID_SIZE + cx0]) return [cx0, cy0];
  for (let rad = 1; rad <= 10; rad++) {
    let best = null;
    let bestD = Infinity;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const cx = cx0 + dx;
        const cy = cy0 + dy;
        if (cx < 0 || cx >= GRID_SIZE || cy < 0 || cy >= GRID_SIZE) continue;
        if (grid[cy * GRID_SIZE + cx]) {
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = [cx, cy];
          }
        }
      }
    }
    if (best) return best;
  }
  return [cx0, cy0];
}

function bfsReachable(grid, startCell) {
  const vis = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const q = [startCell[1] * GRID_SIZE + startCell[0]];
  vis[q[0]] = 1;
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    const cx = cur % GRID_SIZE;
    const cy = Math.floor(cur / GRID_SIZE);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
        const ni = ny * GRID_SIZE + nx;
        if (!vis[ni] && grid[ni]) {
          vis[ni] = 1;
          q.push(ni);
        }
      }
    }
  }
  return vis;
}

function encodeBitset(grid) {
  const bytes = new Uint8Array(Math.ceil(grid.length / 8));
  for (let i = 0; i < grid.length; i++) {
    if (grid[i]) {
      bytes[i >> 3] |= 1 << (i & 7);
    }
  }
  return Buffer.from(bytes).toString('base64');
}

async function main() {
  const out = {};
  let failures = 0;

  for (const item of GRID_KEYS) {
    const buf = await fs.readFile(path.join(MAPS_DIR, item.file));
    const png = PNG.sync.read(buf);
    const grid = buildBitGrid(png, item.alphaThresh);
    out[item.key] = encodeBitset(grid);

    const probes = CONNECTIVITY_PROBES[item.key] || [];
    if (probes.length >= 2) {
      const s0 = snapWalkableCell(grid, probes[0][1], probes[0][2]);
      const vis = bfsReachable(grid, s0);
      const missing = [];
      for (let i = 1; i < probes.length; i++) {
        const sc = snapWalkableCell(grid, probes[i][1], probes[i][2]);
        if (!vis[sc[1] * GRID_SIZE + sc[0]]) {
          missing.push(probes[i][0]);
        }
      }
      if (missing.length) {
        failures++;
        console.warn(`DISCONNECTED ${item.key}: unreachable from ${probes[0][0]} -> ${missing.join(', ')}`);
      } else {
        let walkCells = 0;
        for (let k = 0; k < grid.length; k++) walkCells += grid[k];
        console.log(`OK ${item.key.padEnd(18)} walkable=${walkCells}/${grid.length} (${((walkCells / grid.length) * 100).toFixed(1)}%) | all ${probes.length} landmarks connected`);
      }
    }
  }

  const ts = `// Auto-generated by tools/build-nav-grids.mjs — do not edit manually\nexport const NAV_GRID_SIZE = ${GRID_SIZE};\n\nexport const MAP_NAV_GRIDS: Record<string, string> = ${JSON.stringify(out, null, 2)};\n`;
  await fs.writeFile(OUT_FILE, ts, 'utf8');
  console.log(`Wrote ${OUT_FILE}`);
  if (failures > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
