import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PNG } from 'pngjs';

const require = createRequire(import.meta.url);
const dp = require('@laihoe/demoparser2');

const TEST_DIR = path.resolve('test-demos');
const MAPS_META = JSON.parse(await fs.readFile(path.resolve('public/maps/metadata.json'), 'utf8'));

// Calibrated bombsite radar pixel centers matching src/data/maps.ts
const SITE_RADAR_CENTERS = {
  de_mirage: [
    { label: 'A', rx: 557, ry: 772 },
    { label: 'B', rx: 236, ry: 289 },
  ],
  de_inferno: [
    { label: 'A', rx: 831, ry: 696 },
    { label: 'B', rx: 497, ry: 224 },
  ],
  de_dust2: [
    { label: 'A', rx: 814, ry: 173 },
    { label: 'B', rx: 213, ry: 136 },
  ],
  de_ancient: [
    { label: 'A', rx: 310, ry: 267 },
    { label: 'B', rx: 766, ry: 420 },
  ],
  de_nuke: [
    { label: 'A', rx: 588, ry: 504, floor: 'upper' },
    { label: 'B', rx: 584, ry: 537, floor: 'lower' },
  ],
  de_anubis: [
    { label: 'A', rx: 773, ry: 255 },
    { label: 'B', rx: 336, ry: 504 },
  ],
  de_train: [
    { label: 'A', rx: 605, ry: 515 },
    { label: 'B', rx: 605, ry: 818 },
  ],
  de_overpass: [
    { label: 'A', rx: 506, ry: 211 },
    { label: 'B', rx: 715, ry: 329 },
  ],
  de_vertigo: [
    { label: 'A', rx: 721, ry: 598, floor: 'upper' },
    { label: 'B', rx: 227, ry: 241, floor: 'upper' },
  ],
};

async function walkDems(dir) {
  const out = [];
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walkDems(p)));
    else if (ent.name.toLowerCase().endsWith('.dem')) out.push(p);
  }
  return out;
}

function normAngleDeg(deg) {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

async function auditDemo(demPath) {
  const rel = path.relative(TEST_DIR, demPath);
  const fh = await fs.open(demPath, 'r');
  const magicBuf = Buffer.alloc(8);
  await fh.read(magicBuf, 0, 8, 0);
  await fh.close();
  const magic = magicBuf.toString('utf8');
  if (magic.startsWith('HL2DEMO')) {
    console.log(`\n==================== ${rel} (CS:GO HL2DEMO) ====================`);
    console.log('Legacy CS:GO detection: PASS (correctly identified HL2DEMO header for rejection)');
    return;
  }
  if (!magic.startsWith('PBDEMS2')) {
    throw new Error(`Invalid magic header: ${JSON.stringify(magic)}`);
  }

  const header = dp.parseHeader(demPath);
  const map = header.map_name;
  const metaEntry = MAPS_META[map];
  console.log(`\n==================== ${rel} (${map}) ====================`);
  console.log(`Server: ${header.server_name} | Patch: ${header.patch_version}`);

  if (!metaEntry?.info) {
    console.log(`WARNING: No radar metadata for ${map}`);
    return;
  }
  const { pos_x, pos_y, scale, verticalsections } = metaEntry.info;
  const lowerMaxZ = verticalsections?.lower?.AltitudeMax;

  let upperPng;
  try {
    upperPng = PNG.sync.read(await fs.readFile(path.resolve(`public/maps/${map}_radar.png`)));
  } catch {
    upperPng = PNG.sync.read(await fs.readFile(path.resolve(`public/maps/vector/${map}_vector.png`)));
  }
  const lowerPng = metaEntry.hasLower
    ? PNG.sync.read(await fs.readFile(path.resolve(`public/maps/${map}_lower_radar.png`)))
    : null;

  const roundEnds = dp.parseEvent(demPath, 'round_end', [], ['total_rounds_played', 'is_warmup_period']);
  const freezeEnds = dp.parseEvent(demPath, 'round_freeze_end', [], ['total_rounds_played', 'is_warmup_period']);
  const plants = dp.parseEvent(demPath, 'bomb_planted', ['X', 'Y', 'Z'], []);
  const beginPlants = dp.parseEvent(demPath, 'bomb_beginplant', ['X', 'Y', 'Z'], []);
  const defuses = dp.parseEvent(demPath, 'bomb_defused', ['X', 'Y', 'Z'], []);
  const beginDefuses = dp.parseEvent(demPath, 'bomb_begindefuse', ['X', 'Y', 'Z', 'has_defuser'], []);
  const deaths = dp.parseEvent(demPath, 'player_death', ['X', 'Y', 'Z', 'yaw', 'team_num'], []);
  const smokes = dp.parseEvent(demPath, 'smokegrenade_detonate', [], []);
  const infernos = dp.parseEvent(demPath, 'inferno_startburn', [], []);

  const warmupEnds = roundEnds.filter((r) => r.is_warmup_period);
  console.log(
    `Rounds: total round_end=${roundEnds.length}, warmup=${warmupEnds.length}, freeze_end=${freezeEnds.length}`
  );
  console.log(
    `Events: deaths=${deaths.length}, plants=${plants.length}, beginPlants=${beginPlants.length}, beginDefuses=${beginDefuses.length}, defuses=${defuses.length}, smokes=${smokes.length}, infernos=${infernos.length}`
  );

  // Sample 120 ticks across match for radar walkable alignment
  const minTick = freezeEnds[0]?.tick || 2000;
  const maxTick = roundEnds[roundEnds.length - 1]?.tick || minTick + 50000;
  const sampleTicks = [];
  for (let i = 0; i < 60; i++) {
    sampleTicks.push(Math.round(minTick + ((maxTick - minTick) * i) / 60));
  }

  const tickRows = dp.parseTicks(demPath, ['X', 'Y', 'Z', 'yaw', 'is_alive', 'team_num'], sampleTicks);
  let aliveCount = 0;
  let inBounds = 0;
  let onWalkablePixel = 0;
  let lowerCount = 0;
  let upperCount = 0;

  for (const r of tickRows) {
    if (!r.is_alive || (r.team_num !== 2 && r.team_num !== 3)) continue;
    aliveCount++;
    const rx = Math.round((r.X - pos_x) / scale);
    const ry = Math.round((pos_y - r.Y) / scale);
    if (rx >= 0 && rx < 1024 && ry >= 0 && ry < 1024) {
      inBounds++;
      const isLower = lowerMaxZ !== undefined && r.Z < lowerMaxZ;
      if (isLower) lowerCount++;
      else upperCount++;
      const png = isLower && lowerPng ? lowerPng : upperPng;
      // Check 5px neighborhood alpha to allow edge hugging / slight box corners
      let foundAlpha = false;
      for (let dy = -4; dy <= 4 && !foundAlpha; dy++) {
        for (let dx = -4; dx <= 4 && !foundAlpha; dx++) {
          const px = rx + dx;
          const py = ry + dy;
          if (px >= 0 && px < 1024 && py >= 0 && py < 1024) {
            if (png.data[(py * 1024 + px) * 4 + 3] > 20) foundAlpha = true;
          }
        }
      }
      if (foundAlpha) onWalkablePixel++;
    }
  }

  console.log(
    `Radar Alignment: aliveSamples=${aliveCount}, inBounds=${inBounds}/${aliveCount} (${((inBounds / Math.max(1, aliveCount)) * 100).toFixed(1)}%), onRadarGeo=${onWalkablePixel}/${aliveCount} (${((onWalkablePixel / Math.max(1, aliveCount)) * 100).toFixed(1)}%)`
  );
  if (lowerMaxZ !== undefined) {
    console.log(`Multi-level Z split (cutoff=${lowerMaxZ}): upper=${upperCount}, lower=${lowerCount}`);
  }

  // Yaw alignment verification against killer -> victim vector
  const yawErrors = [];
  for (const d of deaths) {
    if (d.attacker_X == null || d.user_X == null || d.attacker_yaw == null) continue;
    const dx = d.user_X - d.attacker_X;
    const dy = d.user_Y - d.attacker_Y;
    if (Math.hypot(dx, dy) < 80) continue; // ignore knife/point-blank
    const expectedYaw = (Math.atan2(dy, dx) * 180) / Math.PI;
    const err = Math.abs(normAngleDeg(d.attacker_yaw - expectedYaw));
    yawErrors.push(err);
  }
  yawErrors.sort((a, b) => a - b);
  const medianYawErr = yawErrors.length ? yawErrors[Math.floor(yawErrors.length / 2)] : 0;
  console.log(`Yaw Alignment (${yawErrors.length} ranged kills): medianErr=${medianYawErr.toFixed(2)} deg`);

  // Bombsite attribution audit (mirroring convert-demo.mjs siteEntityCache + alive planter lookup)
  const siteCenters = SITE_RADAR_CENTERS[map] || [];
  const resolveSite = (px, py, pz) => {
    const rx = (px - pos_x) / scale;
    const ry = (pos_y - py) / scale;
    const floor = lowerMaxZ !== undefined && pz < lowerMaxZ ? 'lower' : 'upper';
    if (lowerMaxZ !== undefined) {
      const floorSites = siteCenters.filter((s) => s.floor === floor);
      if (floorSites.length === 1) {
        return { site: floorSites[0].label, sep: Infinity };
      }
    }
    if (siteCenters.length === 2) {
      const dA = Math.hypot(siteCenters[0].rx - rx, siteCenters[0].ry - ry);
      const dB = Math.hypot(siteCenters[1].rx - rx, siteCenters[1].ry - ry);
      return { site: dA <= dB ? 'A' : 'B', sep: Math.abs(dA - dB) };
    }
    return { site: 'A', sep: Infinity };
  };

  const plantCoordTicks = plants.filter((p) => p.user_X == null).map((p) => p.tick);
  const plantFallbackRows = plantCoordTicks.length
    ? dp.parseTicks(demPath, ['X', 'Y', 'Z', 'is_alive', 'team_num'], plantCoordTicks)
    : [];
  const siteEntityCache = new Map();
  for (const p of beginPlants) {
    if (p.site != null && p.user_X != null) {
      siteEntityCache.set(p.site, resolveSite(p.user_X, p.user_Y, p.user_Z ?? 0).site);
    }
  }

  let siteA = 0;
  let siteB = 0;
  let minSiteSep = Infinity;
  for (const p of plants) {
    let px = p.user_X ?? p.x;
    let py = p.user_Y ?? p.y;
    let pz = p.user_Z ?? p.z ?? 0;
    let chosen;
    if (px != null && py != null) {
      const res = resolveSite(px, py, pz);
      chosen = res.site;
      minSiteSep = Math.min(minSiteSep, res.sep);
      if (p.site != null) siteEntityCache.set(p.site, chosen);
    } else if (p.site != null && siteEntityCache.has(p.site)) {
      chosen = siteEntityCache.get(p.site);
    } else {
      const candidates = plantFallbackRows.filter((r) => r.tick === p.tick && r.is_alive && r.team_num === 2 && r.X != null);
      let bestDist = Infinity;
      let bestSite = 'A';
      for (const c of candidates) {
        const rx = (c.X - pos_x) / scale;
        const ry = (pos_y - c.Y) / scale;
        const floor = lowerMaxZ !== undefined && c.Z < lowerMaxZ ? 'lower' : 'upper';
        const fSites = siteCenters.filter((s) => s.floor === floor);
        if (fSites.length === 1) {
          bestSite = fSites[0].label;
          break;
        }
        for (const sc of siteCenters) {
          const d = Math.hypot(sc.rx - rx, sc.ry - ry);
          if (d < bestDist) {
            bestDist = d;
            bestSite = sc.label;
          }
        }
      }
      chosen = bestSite;
      if (p.site != null) siteEntityCache.set(p.site, chosen);
    }
    if (chosen === 'A') siteA++;
    else siteB++;
  }
  if (plants.length === 0 && beginPlants.length > 0) {
    let infA = 0;
    let infB = 0;
    for (let i = 0; i < beginPlants.length; i++) {
      const bp = beginPlants[i];
      const next = beginPlants[i + 1];
      if (next && next.tick - bp.tick < 256) continue;
      if (bp.user_X == null) continue;
      const chosen = resolveSite(bp.user_X, bp.user_Y, bp.user_Z ?? 0).site;
      if (chosen === 'A') infA++;
      else infB++;
    }
    console.log(
      `Bombsite Attribution: plants=0 (inferredFromBeginPlant=${infA + infB}: A=${infA}, B=${infB})`
    );
  } else {
    console.log(
      `Bombsite Attribution: plants=${plants.length} (A=${siteA}, B=${siteB})${minSiteSep < Infinity ? `, minSiteMargin=${minSiteSep.toFixed(1)}px` : ''}`
    );
  }
}

async function main() {
  const dems = await walkDems(TEST_DIR);
  for (const d of dems) {
    try {
      await auditDemo(d);
    } catch (e) {
      console.error(`FAILED auditing ${d}:`, e.message);
    }
  }
}

main();
