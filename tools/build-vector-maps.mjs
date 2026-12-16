import fs from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';

const MAPS_DIR = path.resolve('public/maps');
const OUT_DIR = path.resolve('public/maps/vector');

// Exact bombsite bounding boxes [minX, minY, maxX, maxY] matching CS_MAPS sites[]
const SITE_BOXES = {
  de_mirage: [
    [521, 742, 594, 809],
    [200, 250, 271, 327],
  ],
  de_inferno: [
    [794, 639, 867, 753],
    [451, 178, 543, 269],
  ],
  de_dust2: [
    [779, 138, 848, 207],
    [169, 81, 256, 175],
  ],
  de_ancient: [
    [271, 241, 348, 292],
    [720, 391, 811, 448],
  ],
  de_nuke: [[554, 466, 618, 538]],
  de_nuke_lower: [[548, 481, 617, 592]],
  de_anubis: [
    [716, 201, 830, 309],
    [300, 470, 372, 538],
  ],
  de_train: [
    [535, 455, 688, 575],
    [494, 754, 683, 892],
  ],
  de_train_lower: [
    [535, 455, 688, 575],
    [494, 754, 683, 892],
  ],
  de_overpass: [
    [426, 155, 586, 267],
    [686, 298, 744, 360],
  ],
  de_vertigo: [
    [666, 574, 776, 622],
    [194, 204, 260, 278],
  ],
  de_vertigo_lower: [],
};

// Verified official radar buyzone bounding boxes [minX, minY, maxX, maxY]
const SPAWN_BOXES = {
  de_mirage: { t: [865, 315, 938, 422], ct: [278, 652, 353, 775] },
  de_inferno: { t: [71, 623, 129, 739], ct: [889, 289, 944, 428] },
  de_dust2: { t: [291, 871, 491, 961], ct: [573, 152, 676, 260] },
  de_ancient: { t: [446, 838, 545, 935], ct: [462, 79, 575, 227] },
  de_nuke: { t: [157, 536, 256, 599], ct: [782, 452, 892, 508] },
  de_nuke_lower: {},
  de_anubis: { t: [377, 880, 587, 970], ct: [353, 176, 506, 275] },
  de_train: { t: [85, 130, 210, 215], ct: [860, 775, 965, 865] },
  de_train_lower: {},
  de_overpass: { t: [601, 889, 729, 1017], ct: [398, 56, 510, 148] },
  de_vertigo: { t: [318, 696, 489, 823], ct: [516, 189, 628, 303] },
  de_vertigo_lower: { t: [318, 696, 489, 823] },
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function inBox(x, y, box, margin = 0) {
  return (
    x >= box[0] - margin &&
    x <= box[2] + margin &&
    y >= box[1] - margin &&
    y <= box[3] + margin
  );
}

function boxCenter(box) {
  return [(box[0] + box[2]) * 0.5, (box[1] + box[3]) * 0.5];
}

function isCornerBracketPixel(x, y, box, len = 12) {
  const [x1, y1, x2, y2] = box;
  const nearLeft = x >= x1 && x <= x1 + 1;
  const nearRight = x >= x2 - 1 && x <= x2;
  const nearTop = y >= y1 && y <= y1 + 1;
  const nearBottom = y >= y2 - 1 && y <= y2;
  const inHorizArm = x <= x1 + len || x >= x2 - len;
  const inVertArm = y <= y1 + len || y >= y2 - len;
  return ((nearTop || nearBottom) && inHorizArm) || ((nearLeft || nearRight) && inVertArm);
}

/**
 * Converts an official CS2 radar PNG into a crisp, high-contrast architectural CAD vector
 * radar derived directly from alpha geometry, adaptive per-map elevation percentiles,
 * sharp 2px contours, interior Sobel cover lines, and razor-sharp T-Gold / CT-Blue /
 * Bombsite Red-Orange zones without glow bleed or synthetic double outlines.
 */
function transformToVector(png, mapKey) {
  const { width, height, data } = png;
  const total = width * height;
  const out = new PNG({ width, height });

  const rawMask = new Uint8Array(total);
  const lumArr = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    rawMask[i] = a >= 40 ? 1 : 0;
    lumArr[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // 1-pass majority speckle cleanup + remove tiny disconnected void crosshair islands (< 24 px)
  const mask = new Uint8Array(rawMask);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const cur = rawMask[i];
      let same = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (rawMask[(y + dy) * width + (x + dx)] === cur) same++;
        }
      }
      if (same <= 1) mask[i] = cur ^ 1;
    }
  }
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  for (let i = 0; i < total; i++) {
    if (mask[i] !== 1 || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % width;
      const cy = (cur - cx) / width;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= width) continue;
          const ni = ny * width + nx;
          if (mask[ni] === 1 && !visited[ni]) {
            visited[ni] = 1;
            queue[tail++] = ni;
          }
        }
      }
    }
    if (tail < 24) {
      for (let k = 0; k < tail; k++) mask[queue[k]] = 0;
    }
  }

  // Per-map adaptive luminance percentiles across playable neutral pixels
  const hist = new Uint32Array(256);
  let neutralCount = 0;
  for (let i = 0; i < total; i++) {
    if (mask[i] !== 1) continue;
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const isOrange = r > 135 && r - b > 55 && r > g + 25 && g >= 45 && g <= 165;
    const isGreen = g > 110 && g - r > 32 && g - b > 32;
    if (isOrange || isGreen) continue;
    hist[clamp(Math.round(lumArr[i]), 0, 255)]++;
    neutralCount++;
  }

  let p10 = 36;
  let p90 = 120;
  if (neutralCount > 100) {
    const target10 = neutralCount * 0.1;
    const target90 = neutralCount * 0.9;
    let cum = 0;
    for (let v = 0; v < 256; v++) {
      cum += hist[v];
      if (cum >= target10) {
        p10 = v;
        break;
      }
    }
    cum = 0;
    for (let v = 0; v < 256; v++) {
      cum += hist[v];
      if (cum >= target90) {
        p90 = v;
        break;
      }
    }
  }
  const lumSpan = Math.max(28, p90 - p10);

  // Smooth luminance strictly over playable non-spawn-green neighbors so void & green glow never bleed
  const sLum = new Float32Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (mask[i] !== 1) continue;
      let acc = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const ni = ny * width + nx;
          if (mask[ni] === 1) {
            acc += lumArr[ni];
            cnt++;
          }
        }
      }
      sLum[i] = cnt > 0 ? acc / cnt : lumArr[i];
    }
  }

  // Chebyshev distance fields
  const voidDist = new Uint8Array(total);
  const floorDist = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (mask[i] === 1) {
        let minD = 3;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) {
            minD = Math.min(minD, Math.abs(dy) || 1);
            continue;
          }
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            const d = Math.max(Math.abs(dx), Math.abs(dy));
            if (d === 0 || d >= minD) continue;
            if (nx < 0 || nx >= width || mask[ny * width + nx] === 0) {
              minD = d;
            }
          }
        }
        voidDist[i] = minD;
      } else {
        let minD = 4;
        for (let dy = -3; dy <= 3; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -3; dx <= 3; dx++) {
            const nx = x + dx;
            const d = Math.max(Math.abs(dx), Math.abs(dy));
            if (d === 0 || d >= minD || nx < 0 || nx >= width) continue;
            if (mask[ny * width + nx] === 1) {
              minD = d;
            }
          }
        }
        floorDist[i] = minD;
      }
    }
  }

  const siteBoxes = SITE_BOXES[mapKey] || [];
  const spawnBoxes = SPAWN_BOXES[mapKey] || {};
  const gradThreshold = p90 - p10 < 50 ? 34 : 42;

  // Per-spawn adaptive core buyzone detection to isolate crisp 2px outline and eliminate green glow bloat
  const spawnStats = {
    t: { maxGD: 0, coreThresh: 42, coreCount: 0, tightBox: null },
    ct: { maxGD: 0, coreThresh: 42, coreCount: 0, tightBox: null },
  };
  for (const side of ['t', 'ct']) {
    const box = spawnBoxes[side];
    if (!box) continue;
    let maxGD = 0;
    const minY = Math.max(0, box[1] - 10);
    const maxY = Math.min(height - 1, box[3] + 10);
    const minX = Math.max(0, box[0] - 10);
    const maxX = Math.min(width - 1, box[2] + 10);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = (y * width + x) * 4;
        if (data[idx + 3] <= 110) continue;
        const gd = Math.min(data[idx + 1] - data[idx], data[idx + 1] - data[idx + 2]);
        if (data[idx + 1] > 110 && gd > maxGD) maxGD = gd;
      }
    }
    const coreThresh = Math.max(42, maxGD * 0.56);
    let cnt = 0;
    let tx1 = width;
    let ty1 = height;
    let tx2 = 0;
    let ty2 = 0;
    if (maxGD >= 42) {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = (y * width + x) * 4;
          if (data[idx + 3] <= 110) continue;
          const gd = Math.min(data[idx + 1] - data[idx], data[idx + 1] - data[idx + 2]);
          if (data[idx + 1] > 110 && gd >= coreThresh) {
            cnt++;
            if (x < tx1) tx1 = x;
            if (y < ty1) ty1 = y;
            if (x > tx2) tx2 = x;
            if (y > ty2) ty2 = y;
          }
        }
      }
    }
    spawnStats[side] = {
      maxGD,
      coreThresh,
      coreCount: cnt,
      tightBox: cnt > 20 ? [tx1, ty1, tx2, ty2] : null,
    };
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const idx = i * 4;

      const isMajorGrid = x % 128 === 0 || y % 128 === 0;
      const isCrossTick =
        (x % 128 === 0 && (y % 128 <= 4 || y % 128 >= 124)) ||
        (y % 128 === 0 && (x % 128 <= 4 || x % 128 >= 124));

      let r = 10;
      let g = 15;
      let b = 23;

      if (mask[i] === 0) {
        const fd = floorDist[i];
        if (fd <= 3) {
          r = 5;
          g = 8;
          b = 13;
        }
        if (isCrossTick) {
          r = 34;
          g = 49;
          b = 71;
        } else if (isMajorGrid) {
          r = 17;
          g = 25;
          b = 37;
        }
      } else {
        const t = clamp((sLum[i] - p10) / lumSpan, 0, 1);
        if (t < 0.52) {
          const u = t / 0.52;
          r = 30 + u * 9;
          g = 43 + u * 12;
          b = 61 + u * 16;
        } else {
          const u = (t - 0.52) / 0.48;
          r = 46 + u * 14;
          g = 64 + u * 18;
          b = 89 + u * 23;
        }

        if (isMajorGrid) {
          r += 4;
          g += 5;
          b += 7;
        }

        const vd = voidDist[i];
        if (vd === 1) {
          r = 124;
          g = 155;
          b = 196;
        } else if (vd === 2) {
          r = 74;
          g = 100;
          b = 135;
        } else if (x > 1 && y > 1 && x < width - 2 && y < height - 2) {
          const tl = sLum[(y - 1) * width + (x - 1)];
          const tc = sLum[(y - 1) * width + x];
          const tr = sLum[(y - 1) * width + (x + 1)];
          const ml = sLum[y * width + (x - 1)];
          const mr = sLum[y * width + (x + 1)];
          const bl = sLum[(y + 1) * width + (x - 1)];
          const bc = sLum[(y + 1) * width + x];
          const br = sLum[(y + 1) * width + (x + 1)];
          const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
          const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
          const grad = Math.hypot(gx, gy);
          if (grad > gradThreshold) {
            const alpha = clamp((grad - gradThreshold) / 70, 0, 0.55);
            r = r * (1 - alpha) + 98 * alpha;
            g = g * (1 - alpha) + 127 * alpha;
            b = b * (1 - alpha) + 166 * alpha;
          }
        }

        // Subtle interior spawn tint strictly within tight real buyzone bounds (zero protruding double boxes)
        if (spawnBoxes.t) {
          const st = spawnStats.t;
          if (st.tightBox) {
            if (inBox(x, y, st.tightBox, -2)) {
              r = r * 0.91 + 240 * 0.09;
              g = g * 0.91 + 178 * 0.09;
              b = b * 0.91 + 50 * 0.09;
            }
          } else if (inBox(x, y, spawnBoxes.t, 0)) {
            if (isCornerBracketPixel(x, y, spawnBoxes.t, 14)) {
              r = r * 0.25 + 240 * 0.75;
              g = g * 0.25 + 178 * 0.75;
              b = b * 0.25 + 50 * 0.75;
            } else {
              r = r * 0.9 + 240 * 0.1;
              g = g * 0.9 + 178 * 0.1;
              b = b * 0.9 + 50 * 0.1;
            }
          }
        }
        if (spawnBoxes.ct) {
          const sc = spawnStats.ct;
          if (sc.tightBox) {
            if (inBox(x, y, sc.tightBox, -2)) {
              r = r * 0.91 + 77 * 0.09;
              g = g * 0.91 + 166 * 0.09;
              b = b * 0.91 + 255 * 0.09;
            }
          } else if (inBox(x, y, spawnBoxes.ct, 0)) {
            if (isCornerBracketPixel(x, y, spawnBoxes.ct, 14)) {
              r = r * 0.25 + 77 * 0.75;
              g = g * 0.25 + 166 * 0.75;
              b = b * 0.25 + 255 * 0.75;
            } else {
              r = r * 0.9 + 77 * 0.1;
              g = g * 0.9 + 166 * 0.1;
              b = b * 0.9 + 255 * 0.1;
            }
          }
        }
      }

      // Preserve semantic Valve bombsites & core 2px buyzone outlines ONLY within spatial bounds
      const origR = data[idx];
      const origG = data[idx + 1];
      const origB = data[idx + 2];
      const origA = data[idx + 3];
      if (origA > 110) {
        const isBombsiteOrange =
          origR > 165 && origR - origB > 100 && origR - origG > 60 && origG >= 55 && origG <= 155;
        const gd = Math.min(origG - origR, origG - origB);

        if (isBombsiteOrange && siteBoxes.some((box) => inBox(x, y, box, 18))) {
          // Hazard Red-Orange (#EF5C40) bombsite border
          r = r * 0.18 + 239 * 0.82;
          g = g * 0.18 + 92 * 0.82;
          b = b * 0.18 + 64 * 0.82;
        } else if (origG > 110 && gd >= 36 && mapKey !== 'de_nuke_lower') {
          let spawnSide = null;
          if (spawnBoxes.t && inBox(x, y, spawnBoxes.t, 12)) spawnSide = 't';
          else if (spawnBoxes.ct && inBox(x, y, spawnBoxes.ct, 12)) spawnSide = 'ct';
          else if (spawnBoxes.t && !spawnBoxes.ct) spawnSide = 't';
          else if (!spawnBoxes.t && spawnBoxes.ct) spawnSide = 'ct';
          else if (spawnBoxes.t && spawnBoxes.ct) {
            const [tx, ty] = boxCenter(spawnBoxes.t);
            const [cx, cy] = boxCenter(spawnBoxes.ct);
            spawnSide = Math.hypot(x - tx, y - ty) < Math.hypot(x - cx, y - cy) ? 't' : 'ct';
          }

          if (spawnSide) {
            const stat = spawnStats[spawnSide];
            if (stat && gd >= stat.coreThresh) {
              const norm = clamp(
                (gd - stat.coreThresh * 0.72) / Math.max(12, stat.maxGD - stat.coreThresh * 0.72),
                0.42,
                0.92
              );
              if (spawnSide === 't') {
                // Classic Terrorist Gold (#F0B232) crisp 2px outline
                r = r * (1 - norm) + 240 * norm;
                g = g * (1 - norm) + 178 * norm;
                b = b * (1 - norm) + 50 * norm;
              } else {
                // Classic CT Tactical Blue (#4DA6FF) crisp 2px outline
                r = r * (1 - norm) + 77 * norm;
                g = g * (1 - norm) + 166 * norm;
                b = b * (1 - norm) + 255 * norm;
              }
            }
          }
        }
      }

      out.data[idx] = clamp(Math.round(r), 0, 255);
      out.data[idx + 1] = clamp(Math.round(g), 0, 255);
      out.data[idx + 2] = clamp(Math.round(b), 0, 255);
      out.data[idx + 3] = 255;
    }
  }

  return out;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const files = (await fs.readdir(MAPS_DIR)).filter((f) => f.endsWith('_radar.png'));

  for (const file of files) {
    const srcPath = path.join(MAPS_DIR, file);
    const mapKey = file.replace(/_radar\.png$/, '');
    const destFile = `${mapKey}_vector.png`;
    const destPath = path.join(OUT_DIR, destFile);
    const buf = await fs.readFile(srcPath);
    const png = PNG.sync.read(buf);
    const vec = transformToVector(png, mapKey);
    const outBuf = PNG.sync.write(vec);
    await fs.writeFile(destPath, outBuf);
    console.log(
      `Generated clean CAD vector radar: ${destFile} (${vec.width}x${vec.height}, ${(outBuf.length / 1024).toFixed(1)} KB)`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
