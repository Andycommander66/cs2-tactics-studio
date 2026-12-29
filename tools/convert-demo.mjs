import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dp = require('@laihoe/demoparser2');

const MAPS_META = JSON.parse(await fs.readFile(path.resolve('public/maps/metadata.json'), 'utf8'));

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

function resolveBombsite(mapName, x, y, z) {
  const m = MAPS_META[mapName]?.info;
  const centers = SITE_RADAR_CENTERS[mapName];
  if (!m || !centers) return 'A';
  const lowerMaxZ = m.verticalsections?.lower?.AltitudeMax;
  const floor = lowerMaxZ !== undefined && z < lowerMaxZ ? 'lower' : 'upper';
  if (lowerMaxZ !== undefined) {
    const floorSites = centers.filter((s) => s.floor === floor);
    if (floorSites.length === 1) return floorSites[0].label;
  }
  const rx = (x - m.pos_x) / m.scale;
  const ry = (m.pos_y - y) / m.scale;
  const dA = Math.hypot(centers[0].rx - rx, centers[0].ry - ry);
  const dB = Math.hypot(centers[1].rx - rx, centers[1].ry - ry);
  return dA <= dB ? 'A' : 'B';
}

function normalizeWeaponName(raw) {
  if (!raw) return 'knife';
  const s = String(raw).trim();
  const map = {
    'AK-47': 'ak47',
    'M4A4': 'm4a1',
    'M4A1-S': 'm4a1_silencer',
    'AWP': 'awp',
    'SSG 08': 'ssg08',
    'SCAR-20': 'scar20',
    'G3SG1': 'g3sg1',
    'Desert Eagle': 'deagle',
    'USP-S': 'usp_silencer',
    'P2000': 'hkp2000',
    'Glock-18': 'glock',
    'P250': 'p250',
    'Five-SeveN': 'fiveseven',
    'Tec-9': 'tec9',
    'CZ75-Auto': 'cz75a',
    'Dual Berettas': 'elite',
    'R8 Revolver': 'revolver',
    'Galil AR': 'galilar',
    'FAMAS': 'famas',
    'MP9': 'mp9',
    'MAC-10': 'mac10',
    'UMP-45': 'ump45',
    'MP7': 'mp7',
    'MP5-SD': 'mp5sd',
    'P90': 'p90',
    'PP-Bizon': 'bizon',
    'AUG': 'aug',
    'SG 553': 'sg556',
    'XM1014': 'xm1014',
    'MAG-7': 'mag7',
    'Nova': 'nova',
    'Sawed-Off': 'sawedoff',
    'M249': 'm249',
    'Negev': 'negev',
    'Zeus x27': 'taser',
    'C4 Explosive': 'c4',
    'Smoke Grenade': 'smokegrenade',
    'Flashbang': 'flashbang',
    'Molotov': 'molotov',
    'Incendiary Grenade': 'incgrenade',
    'High Explosive Grenade': 'hegrenade',
    'Decoy Grenade': 'decoy',
  };
  if (map[s]) return map[s];
  const low = s.toLowerCase();
  if (low.includes('knife') || low.includes('bayonet') || low.includes('karambit') || low.includes('daggers')) {
    return 'knife';
  }
  return low.replace(/^weapon_/, '').replace(/[^a-z0-9_]/g, '_');
}

const WEAPON_TIER = {
  awp: 4, ssg08: 4, scar20: 4, g3sg1: 4,
  ak47: 3, m4a1: 3, m4a1_silencer: 3, aug: 3, sg556: 3, famas: 3, galilar: 3, m249: 3, negev: 3,
  mp9: 2, mac10: 2, mp7: 2, mp5sd: 2, ump45: 2, p90: 2, bizon: 2, xm1014: 2, mag7: 2, nova: 2, sawedoff: 2,
  deagle: 1, usp_silencer: 1, hkp2000: 1, p2000: 1, glock: 1, p250: 1, fiveseven: 1, tec9: 1, cz75a: 1, elite: 1, revolver: 1,
};

function resolvePrimaryWeapon(inventory, activeWep) {
  let best = '';
  let bestTier = 0;
  if (Array.isArray(inventory)) {
    for (const item of inventory) {
      const n = normalizeWeaponName(item);
      const tier = WEAPON_TIER[n] || 0;
      if (tier > bestTier) {
        bestTier = tier;
        best = n;
      }
    }
  }
  if (!best && WEAPON_TIER[activeWep]) best = activeWep;
  return best;
}

function mapRoundReason(raw) {
  const r = String(raw || '').toLowerCase();
  if (r.includes('exploded') || r.includes('target_bombed')) return 'bomb_exploded';
  if (r.includes('defused')) return 'bomb_defused';
  if (r.includes('time') || r.includes('saved')) return 'time';
  return 'elimination';
}

function mapGrenadeClass(cls) {
  const s = String(cls || '').toLowerCase();
  if (s.includes('smoke')) return 'smoke';
  if (s.includes('flash')) return 'flash';
  if (s.includes('molotov')) return 'molotov';
  if (s.includes('incendiary') || s.includes('incgrenade')) return 'incendiary';
  if (s.includes('hegrenade')) return 'he';
  if (s.includes('decoy')) return 'decoy';
  return null;
}

function encodeUtilMask(inventory) {
  if (!Array.isArray(inventory)) return 0;
  let mask = 0;
  let flashes = 0;
  for (const item of inventory) {
    const s = String(item || '').toLowerCase();
    if (s.includes('smoke')) mask |= 1;
    else if (s.includes('flash')) {
      flashes++;
      mask |= flashes >= 2 ? 4 : 2;
    } else if (s.includes('molotov') || s.includes('incendiary') || s.includes('incgrenade')) mask |= 8;
    else if (s.includes('high explosive') || s.includes('hegrenade')) mask |= 16;
    else if (s.includes('decoy')) mask |= 32;
  }
  return mask;
}

function roundNum(n, dec = 1) {
  const f = 10 ** dec;
  return Math.round((Number(n) || 0) * f) / f;
}

function safeParseEvent(absDem, name, playerProps = [], otherProps = []) {
  try {
    return dp.parseEvent(absDem, name, playerProps, otherProps) || [];
  } catch {
    return [];
  }
}

async function main() {
  const args = process.argv.slice(2);
  const demPath = args.find((a) => !a.startsWith('--'));
  if (!demPath) {
    console.error('Usage: node tools/convert-demo.mjs <path-to.dem> [--out=out.cstec.json] [--rounds=1,3,5] [--max-rounds=12] [--sample=16] [--gzip] [--keep-steamid]');
    process.exit(1);
  }

  let outPath = null;
  let filterRounds = null;
  let maxRounds = 12;
  let sampleRate = 16;
  let alsoGzip = false;
  let keepSteamId = false;

  for (const a of args) {
    if (a.startsWith('--out=')) outPath = a.slice(6);
    else if (a.startsWith('--rounds=')) {
      filterRounds = new Set(a.slice(9).split(',').map((x) => Number(x.trim())).filter(Boolean));
    } else if (a.startsWith('--max-rounds=')) {
      maxRounds = Math.max(1, Number(a.slice(13)) || 12);
    } else if (a.startsWith('--sample=')) {
      sampleRate = Math.max(4, Math.min(64, Number(a.slice(9)) || 16));
    } else if (a === '--gzip') {
      alsoGzip = true;
    } else if (a === '--keep-steamid') {
      keepSteamId = true;
    }
  }

  const absDem = path.resolve(demPath);
  const fh = await fs.open(absDem, 'r');
  const magicBuf = Buffer.alloc(8);
  await fh.read(magicBuf, 0, 8, 0);
  await fh.close();
  const magic = magicBuf.toString('utf8');
  if (magic.startsWith('HL2DEMO')) {
    throw new Error('检测到旧版 CS:GO Demo (HL2DEMO)，仅支持 Source 2 CS2 Demo (PBDEMS2)');
  }
  if (!magic.startsWith('PBDEMS2')) {
    throw new Error(`无效的 Demo 文件头 (${JSON.stringify(magic)})，请确认文件未损坏`);
  }

  const header = dp.parseHeader(absDem);
  const tickRate = 64;
  console.log(`Parsing ${path.basename(absDem)} | Map: ${header.map_name} | Server: ${header.server_name}`);

  const playerInfos = dp.parsePlayerInfo(absDem);
  const players = [];
  const steamToId = new Map();
  let ctSlot = 1;
  let tSlot = 1;

  const ensurePlayer = (steamId, name, teamNum) => {
    const key = String(steamId || '');
    if (!key) return null;
    if (steamToId.has(key)) return steamToId.get(key);
    const isCT = teamNum === 3;
    const initialSide = isCT ? 'CT' : 'T';
    const id = players.length + 1;
    const slot = isCT ? ctSlot++ : tSlot++;
    steamToId.set(key, id);
    const playerEntry = {
      id,
      name: String(name || `Player ${id}`).trim(),
      slot,
      initialSide,
    };
    if (keepSteamId) playerEntry.steamId = key;
    players.push(playerEntry);
    return id;
  };

  for (const p of playerInfos) {
    ensurePlayer(p.steamid, p.name, p.team_number);
  }

  const roundStarts = safeParseEvent(absDem, 'round_start', [], ['total_rounds_played', 'is_warmup_period']);
  const freezeEnds = safeParseEvent(absDem, 'round_freeze_end', [], ['total_rounds_played', 'is_warmup_period']);
  const roundEndsAll = safeParseEvent(absDem, 'round_end', [], ['total_rounds_played', 'is_warmup_period']);
  const matchStarts = safeParseEvent(absDem, 'round_announce_match_start', [], []);
  const matchStartTick = matchStarts.length ? matchStarts[matchStarts.length - 1].tick : 0;

  // Filter out warmup & duplicate rounds cleanly
  const roundEnds = [];
  const seenRoundTicks = new Set();
  for (const ev of roundEndsAll) {
    if (ev.is_warmup_period) continue;
    if (ev.winner == null || !ev.reason) continue;
    if (matchStartTick > 0 && ev.tick < matchStartTick) continue;
    if (seenRoundTicks.has(ev.tick)) continue;
    seenRoundTicks.add(ev.tick);
    roundEnds.push(ev);
  }

  const roundsRaw = [];
  let ctScore = 0;
  let tScore = 0;

  for (let i = 0; i < roundEnds.length; i++) {
    const endEv = roundEnds[i];
    const rNum = i + 1;
    const prevEndTick = i > 0 ? roundEnds[i - 1].tick + 64 : matchStartTick;
    const startEv =
      [...roundStarts].reverse().find((s) => s.tick <= endEv.tick && s.tick >= prevEndTick) ||
      { tick: Math.max(0, endEv.tick - 64 * 120) };
    const freezeEv =
      freezeEnds.find((f) => f.tick >= startEv.tick && f.tick <= endEv.tick && !f.is_warmup_period) ||
      { tick: startEv.tick + 64 * 15 };

    const winner = String(endEv.winner).toUpperCase() === 'CT' || endEv.winner === 3 ? 'CT' : 'T';
    if (winner === 'CT') ctScore++;
    else tScore++;

    roundsRaw.push({
      number: rNum,
      score: [ctScore, tScore],
      winner,
      reason: mapRoundReason(endEv.reason),
      startTick: Math.max(0, freezeEv.tick - 64 * 3),
      freezeEndTick: freezeEv.tick,
      roundEndTick: endEv.tick,
      endTick: Math.min(endEv.tick + 64 * 3, (roundEnds[i + 1]?.tick || endEv.tick + 64 * 5) - 1),
    });
  }

  // Parse all combat, bomb lifecycle, and utility events
  const deaths = safeParseEvent(absDem, 'player_death', ['X', 'Y', 'Z', 'yaw', 'team_num'], ['total_rounds_played']);
  const fires = safeParseEvent(absDem, 'weapon_fire', ['X', 'Y', 'Z', 'yaw'], []);
  const hurts = safeParseEvent(absDem, 'player_hurt', ['X', 'Y', 'Z'], []);

  const beginPlant = safeParseEvent(absDem, 'bomb_beginplant', ['X', 'Y', 'Z'], []);
  const abortPlant = safeParseEvent(absDem, 'bomb_abortplant', ['X', 'Y', 'Z'], []);
  const plants = safeParseEvent(absDem, 'bomb_planted', ['X', 'Y', 'Z'], []);
  const beginDefuse = safeParseEvent(absDem, 'bomb_begindefuse', ['X', 'Y', 'Z', 'has_defuser'], []);
  const abortDefuse = safeParseEvent(absDem, 'bomb_abortdefuse', ['X', 'Y', 'Z'], []);
  const defused = safeParseEvent(absDem, 'bomb_defused', ['X', 'Y', 'Z'], []);
  const exploded = safeParseEvent(absDem, 'bomb_exploded', ['X', 'Y', 'Z'], []);
  const bombDropped = safeParseEvent(absDem, 'bomb_dropped', ['X', 'Y', 'Z'], []);
  const bombPickup = safeParseEvent(absDem, 'bomb_pickup', ['X', 'Y', 'Z'], []);
  const blinds = safeParseEvent(absDem, 'player_blind', [], []);

  const smokeDet = safeParseEvent(absDem, 'smokegrenade_detonate', [], []);
  const smokeExp = safeParseEvent(absDem, 'smokegrenade_expired', [], []);
  const flashDet = safeParseEvent(absDem, 'flashbang_detonate', [], []);
  const heDet = safeParseEvent(absDem, 'hegrenade_detonate', [], []);
  const infernoStart = safeParseEvent(absDem, 'inferno_startburn', [], []);
  const infernoExpire = safeParseEvent(absDem, 'inferno_expire', [], []);
  const infernoExtinguish = safeParseEvent(absDem, 'inferno_extinguish', [], []);

  console.log('Extracting projectile trajectories...');
  const rawGrenades = dp.parseGrenades(absDem) || [];
  const projByEnt = new Map();
  for (const row of rawGrenades) {
    if (row.x == null || row.y == null || row.z == null) continue;
    if (!String(row.grenade_type || '').endsWith('Projectile')) continue;
    const gType = mapGrenadeClass(row.grenade_type);
    if (!gType) continue;
    let arr = projByEnt.get(row.grenade_entity_id);
    if (!arr) {
      arr = [];
      projByEnt.set(row.grenade_entity_id, arr);
    }
    arr.push(row);
  }

  const projectileFlights = [];
  for (const [eid, rows] of projByEnt) {
    rows.sort((a, b) => a.tick - b.tick);
    let cur = null;
    for (const r of rows) {
      const gType = mapGrenadeClass(r.grenade_type);
      const steamid = String(r.steamid || '');
      if (!cur || r.tick - cur.endTick > 32 || gType !== cur.type || steamid !== cur.steamid) {
        if (cur && cur.rawPts.length >= 2) projectileFlights.push(cur);
        cur = {
          eid,
          type: gType,
          steamid,
          startTick: r.tick,
          endTick: r.tick,
          used: false,
          rawPts: [[r.tick, roundNum(r.x), roundNum(r.y), roundNum(r.z)]],
        };
      } else {
        const last = cur.rawPts[cur.rawPts.length - 1];
        if (r.tick !== last[0]) {
          cur.endTick = r.tick;
          cur.rawPts.push([r.tick, roundNum(r.x), roundNum(r.y), roundNum(r.z)]);
        }
      }
    }
    if (cur && cur.rawPts.length >= 2) projectileFlights.push(cur);
  }

  function downsampleTrajectoryWithBounces(pts) {
    if (pts.length <= 2) return { sampled: pts, bounces: [] };
    const bounceIndices = new Set();
    const bounces = [];
    for (let i = 2; i < pts.length - 2; i++) {
      const a = pts[i - 2];
      const b = pts[i];
      const c = pts[i + 2];
      const dx1 = b[1] - a[1];
      const dy1 = b[2] - a[2];
      const dx2 = c[1] - b[1];
      const dy2 = c[2] - b[2];
      const l1 = Math.hypot(dx1, dy1);
      const l2 = Math.hypot(dx2, dy2);
      if (l1 < 5 || l2 < 5) continue;
      const dot = (dx1 * dx2 + dy1 * dy2) / (l1 * l2);
      if (dot < 0.927) {
        const prevB = bounces[bounces.length - 1];
        if (!prevB || Math.hypot(prevB[0] - b[1], prevB[1] - b[2]) > 28) {
          bounceIndices.add(i);
          bounces.push([b[1], b[2], b[3]]);
        }
      }
    }
    const sampled = [];
    for (let i = 0; i < pts.length; i++) {
      if (i === 0 || i === pts.length - 1 || i % 4 === 0 || bounceIndices.has(i)) {
        sampled.push(pts[i]);
      }
    }
    return { sampled, bounces };
  }

  let selectedRounds = filterRounds
    ? roundsRaw.filter((r) => filterRounds.has(r.number))
    : roundsRaw;
  if (!filterRounds && selectedRounds.length > maxRounds) {
    const step = selectedRounds.length / maxRounds;
    const picked = [];
    for (let k = 0; k < maxRounds; k++) {
      picked.push(selectedRounds[Math.min(selectedRounds.length - 1, Math.floor(k * step))]);
    }
    selectedRounds = picked;
  }

  const stepTicks = Math.max(1, Math.round(tickRate / sampleRate));
  const wantedTicks = [];
  for (const r of selectedRounds) {
    for (let t = r.startTick; t <= r.endTick; t += stepTicks) {
      wantedTicks.push(t);
    }
  }

  console.log(`Sampling ${wantedTicks.length} ticks across ${selectedRounds.length} rounds (${projectileFlights.length} projectile flights)...`);
  let tickRows = [];
  try {
    tickRows = dp.parseTicks(
      absDem,
      [
        'X',
        'Y',
        'Z',
        'yaw',
        'health',
        'armor_value',
        'has_helmet',
        'has_defuser',
        'active_weapon_name',
        'inventory',
        'is_alive',
        'balance',
        'is_scoped',
        'is_defusing',
        'ducking',
        'is_walking',
        'flash_duration',
        'current_equip_value',
        'team_num',
      ],
      wantedTicks
    );
  } catch {
    tickRows = dp.parseTicks(
      absDem,
      [
        'X',
        'Y',
        'Z',
        'yaw',
        'health',
        'armor_value',
        'has_helmet',
        'has_defuser',
        'active_weapon_name',
        'is_alive',
        'balance',
        'is_scoped',
        'is_defusing',
        'flash_duration',
        'current_equip_value',
        'team_num',
      ],
      wantedTicks
    );
  }

  const rowsByTick = new Map();
  for (const row of tickRows) {
    if ((row.team_num === 2 || row.team_num === 3) && row.steamid) {
      ensurePlayer(row.steamid, row.name, row.team_num);
    }
    let arr = rowsByTick.get(row.tick);
    if (!arr) {
      arr = [];
      rowsByTick.set(row.tick, arr);
    }
    arr.push(row);
  }

  const finalRounds = [];
  for (const r of selectedRounds) {
    const frames = [];
    let ctEquip = 0;
    let tEquip = 0;

    for (let t = r.startTick; t <= r.endTick; t += stepTicks) {
      const rows = rowsByTick.get(t);
      if (!rows || !rows.length) continue;

      if (t >= r.freezeEndTick && ctEquip === 0 && tEquip === 0) {
        for (const row of rows) {
          if (row.team_num === 3) ctEquip += row.current_equip_value || 0;
          else if (row.team_num === 2) tEquip += row.current_equip_value || 0;
        }
      }

      const compactPlayers = [];
      for (const row of rows) {
        if (row.team_num !== 2 && row.team_num !== 3) continue;
        const pid = steamToId.get(String(row.steamid));
        if (!pid) continue;
        let flags = 256; // explicit per-frame team bit present
        if (row.team_num === 3) flags |= 128;
        if (row.is_alive) flags |= 1;
        if (row.is_scoped) flags |= 2;
        if (row.ducking) flags |= 4;
        if (row.is_defusing) flags |= 32;
        if (row.is_walking) flags |= 512;
        const wep = normalizeWeaponName(row.active_weapon_name);
        const inv = Array.isArray(row.inventory) ? row.inventory : [];
        if (wep === 'c4' || inv.some((item) => String(item).toLowerCase().includes('c4'))) {
          flags |= 8;
        }
        const primaryWep = resolvePrimaryWeapon(inv, wep);

        compactPlayers.push([
          pid,
          roundNum(row.X),
          roundNum(row.Y),
          roundNum(row.Z),
          roundNum(row.yaw),
          Math.max(0, Math.round(row.health || 0)),
          Math.max(0, Math.round(row.armor_value || 0)),
          row.has_helmet ? 1 : 0,
          row.has_defuser ? 1 : 0,
          wep,
          roundNum(Math.min(1, (row.flash_duration || 0) / 4), 2),
          flags,
          Math.round(row.balance || 0),
          encodeUtilMask(inv),
          primaryWep || '',
          Math.round(row.current_equip_value || 0),
        ]);
      }
      frames.push([t, compactPlayers]);
    }

    const events = [];
    const inRange = (tick) => tick >= r.startTick && tick <= r.endTick;

    // Resolve player side lookup around round freezeEnd
    const sideByPid = new Map();
    const refRows = rowsByTick.get(frames[Math.min(10, frames.length - 1)]?.[0]);
    if (refRows) {
      for (const row of refRows) {
        const pid = steamToId.get(String(row.steamid));
        if (pid) sideByPid.set(pid, row.team_num === 3 ? 'CT' : 'T');
      }
    }

    // Helper: resolve real coordinates & bombsite when early CS2 demos emit user_X=null on bomb events
    const siteEntityCache = new Map();
    const resolveBombEventPos = (b, tick) => {
      if (b.user_X != null && b.user_Y != null) {
        const x = roundNum(b.user_X);
        const y = roundNum(b.user_Y);
        const z = roundNum(b.user_Z ?? 0);
        const site = resolveBombsite(header.map_name, x, y, z);
        if (b.site != null) siteEntityCache.set(b.site, site);
        return { x, y, z, site };
      }
      if (b.site != null && siteEntityCache.has(b.site)) {
        const cachedSite = siteEntityCache.get(b.site);
        const center = SITE_RADAR_CENTERS[header.map_name]?.find((s) => s.label === cachedSite);
        const m = MAPS_META[header.map_name]?.info;
        if (center && m) {
          return {
            x: roundNum(center.rx * m.scale + m.pos_x),
            y: roundNum(m.pos_y - center.ry * m.scale),
            z: center.floor === 'lower' && m.verticalsections?.lower?.AltitudeMax ? m.verticalsections.lower.AltitudeMax - 120 : 0,
            site: cachedSite,
          };
        }
      }
      // Fallback: inspect alive T players at nearest sampled frame to find planter inside site
      const m = MAPS_META[header.map_name]?.info;
      const centers = SITE_RADAR_CENTERS[header.map_name];
      let bestFrame = frames[0];
      let bestDiff = Infinity;
      for (const fr of frames) {
        const d = Math.abs(fr[0] - tick);
        if (d < bestDiff) {
          bestDiff = d;
          bestFrame = fr;
        }
      }
      if (bestFrame && m && centers) {
        let closestDist = Infinity;
        let closestPos = null;
        for (const pf of bestFrame[1]) {
          if ((pf[11] & 1) === 0 || (pf[11] & 128) !== 0) continue; // alive T only
          const rx = (pf[1] - m.pos_x) / m.scale;
          const ry = (m.pos_y - pf[2]) / m.scale;
          for (const c of centers) {
            const dist = Math.hypot(c.rx - rx, c.ry - ry);
            if (dist < closestDist) {
              closestDist = dist;
              closestPos = { x: pf[1], y: pf[2], z: pf[3], site: c.label };
            }
          }
        }
        if (closestPos) {
          if (b.site != null) siteEntityCache.set(b.site, closestPos.site);
          return closestPos;
        }
      }
      return { x: 0, y: 0, z: 0, site: 'A' };
    };

    for (const d of deaths) {
      if (!inRange(d.tick)) continue;
      const vid = steamToId.get(String(d.user_steamid)) || 0;
      const aid = steamToId.get(String(d.attacker_steamid)) || 0;
      const asid = d.assister_steamid ? steamToId.get(String(d.assister_steamid)) : undefined;
      events.push({
        type: 'kill',
        tick: d.tick,
        attackerId: aid,
        victimId: vid,
        assisterId: asid,
        attackerSide: d.attacker_team_num === 3 ? 'CT' : d.attacker_team_num === 2 ? 'T' : sideByPid.get(aid) || 'T',
        victimSide: d.user_team_num === 3 ? 'CT' : d.user_team_num === 2 ? 'T' : sideByPid.get(vid) || 'CT',
        weapon: normalizeWeaponName(d.weapon),
        headshot: Boolean(d.headshot),
        wallbang: Number(d.penetrated || 0) > 0,
        throughSmoke: Boolean(d.thrusmoke),
        noScope: Boolean(d.noscope),
        blindKill: Boolean(d.attackerblind),
        flashAssist: Boolean(d.assistedflash),
        ax: d.attacker_X != null ? roundNum(d.attacker_X) : undefined,
        ay: d.attacker_Y != null ? roundNum(d.attacker_Y) : undefined,
        az: d.attacker_Z != null ? roundNum(d.attacker_Z) : undefined,
        vx: roundNum(d.user_X),
        vy: roundNum(d.user_Y),
        vz: roundNum(d.user_Z),
      });
    }

    for (const f of fires) {
      if (!inRange(f.tick)) continue;
      const wep = normalizeWeaponName(f.weapon);
      if (wep.includes('knife') || wep.includes('grenade') || wep === 'flashbang' || wep === 'molotov') continue;
      const pid = steamToId.get(String(f.user_steamid));
      if (!pid) continue;
      events.push({
        type: 'shot',
        tick: f.tick,
        playerId: pid,
        weapon: wep,
        x: roundNum(f.user_X),
        y: roundNum(f.user_Y),
        z: roundNum(f.user_Z),
        yaw: roundNum(f.user_yaw),
      });
    }

    for (const h of hurts) {
      if (!inRange(h.tick)) continue;
      const vid = steamToId.get(String(h.user_steamid));
      if (!vid) continue;
      events.push({
        type: 'hurt',
        tick: h.tick,
        attackerId: h.attacker_steamid ? steamToId.get(String(h.attacker_steamid)) : undefined,
        victimId: vid,
        damage: Math.round(h.dmg_health || 0),
        vx: roundNum(h.user_X ?? 0),
        vy: roundNum(h.user_Y ?? 0),
        vz: roundNum(h.user_Z ?? 0),
      });
    }

    const addBombEv = (arr, type, includeSite = false) => {
      for (const b of arr) {
        if (!inRange(b.tick)) continue;
        const resolved = resolveBombEventPos(b, b.tick);
        const item = {
          type,
          tick: b.tick,
          playerId: b.user_steamid ? steamToId.get(String(b.user_steamid)) : undefined,
          x: resolved.x,
          y: resolved.y,
          z: resolved.z,
        };
        if (includeSite) item.site = resolved.site;
        if (type === 'bomb_defuse_start' && b.user_has_defuser !== undefined) {
          item.hasKit = Boolean(b.user_has_defuser);
        }
        events.push(item);
      }
    };

    addBombEv(beginPlant, 'bomb_plant_start', true);
    addBombEv(abortPlant, 'bomb_plant_abort');
    addBombEv(plants, 'bomb_planted', true);
    addBombEv(beginDefuse, 'bomb_defuse_start');
    addBombEv(abortDefuse, 'bomb_defuse_abort');
    addBombEv(defused, 'bomb_defused', true);
    addBombEv(exploded, 'bomb_exploded', true);
    addBombEv(bombDropped, 'bomb_dropped');
    addBombEv(bombPickup, 'bomb_pickup');

    // Synthesize missing bomb_planted for MatchZy/community demos that omit bomb_planted
    const plantDurTicks = Math.round(3.15 * tickRate);
    for (const ps of events) {
      if (ps.type !== 'bomb_plant_start') continue;
      const hasExplicitPlant = events.some(
        (ev) => ev.type === 'bomb_planted' && ev.tick >= ps.tick && ev.tick <= ps.tick + Math.round(4.5 * tickRate)
      );
      if (hasExplicitPlant) continue;
      const aborted = events.some(
        (ev) => ev.type === 'bomb_plant_abort' && ev.tick >= ps.tick && ev.tick <= ps.tick + plantDurTicks
      );
      if (aborted) continue;
      const planterDied = events.some(
        (ev) =>
          ev.type === 'kill' &&
          ps.playerId !== undefined &&
          ev.victimId === ps.playerId &&
          ev.tick >= ps.tick &&
          ev.tick <= ps.tick + plantDurTicks
      );
      if (planterDied) continue;
      const hasSubsequentOutcome = events.some(
        (ev) =>
          (ev.type === 'bomb_defuse_start' || ev.type === 'bomb_defused' || ev.type === 'bomb_exploded') &&
          ev.tick >= ps.tick
      );
      const hasLaterPlantStart = events.some(
        (ev) => ev.type === 'bomb_plant_start' && ev.tick > ps.tick && ev.tick <= ps.tick + plantDurTicks
      );
      if (
        ps.tick + plantDurTicks <= r.endTick &&
        (hasSubsequentOutcome || r.reason === 'bomb_exploded' || r.reason === 'bomb_defused' || !hasLaterPlantStart)
      ) {
        events.push({
          type: 'bomb_planted',
          tick: Math.min(r.endTick - 1, ps.tick + plantDurTicks),
          playerId: ps.playerId,
          site: ps.site,
          x: ps.x,
          y: ps.y,
          z: ps.z,
        });
      }
    }

    for (const bl of blinds) {
      if (!inRange(bl.tick)) continue;
      const vid = steamToId.get(String(bl.user_steamid));
      const aid = steamToId.get(String(bl.attacker_steamid));
      if (!vid || !aid) continue;
      events.push({
        type: 'blind',
        tick: bl.tick,
        attackerId: aid,
        victimId: vid,
        duration: roundNum(bl.blind_duration || 1.5, 2),
      });
    }

    const attachDetonate = (detList, matchType, defaultDurationSec, expList = null, extList = null) => {
      for (const ev of detList) {
        if (!inRange(ev.tick)) continue;
        const pid = steamToId.get(String(ev.user_steamid)) || 1;
        const side = sideByPid.get(pid) || (players.find((p) => p.id === pid)?.initialSide || 'T');
        const gType = matchType === 'molotov' && side === 'CT' ? 'incendiary' : matchType;
        const durSec = gType === 'incendiary' ? 5.5 : defaultDurationSec;

        let bestFlight = null;
        let bestScore = Infinity;
        for (const f of projectileFlights) {
          if (f.used) continue;
          if (f.type !== matchType && !(matchType === 'molotov' && (f.type === 'molotov' || f.type === 'incendiary'))) {
            continue;
          }
          if (f.startTick > ev.tick + 4 || f.endTick < ev.tick - 90) continue;
          const lastPt = f.rawPts[f.rawPts.length - 1];
          const dist = Math.hypot(lastPt[1] - ev.x, lastPt[2] - ev.y);
          if (dist >= 420) continue;
          const dt = Math.abs(f.endTick - ev.tick);
          const sameOwner = String(ev.user_steamid || '') === f.steamid ? 0 : 300;
          const score = dist + dt * 6 + sameOwner;
          if (score < bestScore) {
            bestScore = score;
            bestFlight = f;
          }
        }
        if (bestFlight) bestFlight.used = true;

        const pts = bestFlight ? bestFlight.rawPts.filter((pt) => pt[0] <= ev.tick + 8) : [];
        const { sampled: sampledPath, bounces } = downsampleTrajectoryWithBounces(pts);
        const from = sampledPath[0]
          ? [sampledPath[0][1], sampledPath[0][2], sampledPath[0][3]]
          : [roundNum(ev.x), roundNum(ev.y), roundNum(ev.z)];
        const to = [roundNum(ev.x), roundNum(ev.y), roundNum(ev.z)];
        const throwTick = sampledPath[0] ? sampledPath[0][0] : Math.max(r.startTick, ev.tick - 64);

        let expireTick = ev.tick + Math.round(durSec * tickRate);
        let extinguishedTick;
        if (expList && ev.entityid) {
          const exp = expList.find((x) => x.entityid === ev.entityid && x.tick > ev.tick);
          if (exp) expireTick = Math.min(exp.tick, r.endTick);
        }
        if (extList && ev.entityid) {
          const ext = extList.find((x) => x.entityid === ev.entityid && x.tick > ev.tick);
          if (ext) {
            extinguishedTick = Math.min(ext.tick, r.endTick);
            expireTick = Math.min(expireTick, extinguishedTick + Math.round(1.0 * tickRate));
          }
        }
        expireTick = Math.min(expireTick, r.endTick);

        const outEv = {
          type: 'grenade',
          id: `${gType}_${ev.tick}_${ev.entityid || Math.random().toString(36).slice(2, 6)}`,
          grenadeType: gType,
          throwerId: pid,
          throwerSide: side,
          throwTick,
          detonateTick: ev.tick,
          expireTick,
          from,
          to,
        };
        if (sampledPath.length >= 2) outEv.path = sampledPath;
        if (bounces.length > 0) outEv.bounces = bounces;
        if (extinguishedTick !== undefined) outEv.extinguishedTick = extinguishedTick;
        events.push(outEv);
      }
    };

    attachDetonate(smokeDet, 'smoke', 20, smokeExp);
    attachDetonate(flashDet, 'flash', 0.55);
    attachDetonate(heDet, 'he', 0.7);
    attachDetonate(infernoStart, 'molotov', 7, infernoExpire, infernoExtinguish);

    events.sort((a, b) => (a.tick ?? a.throwTick ?? 0) - (b.tick ?? b.throwTick ?? 0));

    finalRounds.push({
      number: r.number,
      score: r.score,
      winner: r.winner,
      reason: r.reason,
      startTick: r.startTick,
      freezeEndTick: r.freezeEndTick,
      roundEndTick: r.roundEndTick,
      endTick: r.endTick,
      economy: { ctEquip, tEquip },
      frames,
      events,
    });
  }

  const output = {
    version: 1,
    id: path.basename(absDem, '.dem'),
    title: `${header.map_name} — ${header.server_name || 'CS2 Match'}`,
    source: header.server_name || 'CS2 Demo',
    meta: {
      map: header.map_name,
      tickRate,
      sampleRate,
      teams: { ct: 'CT', t: 'T' },
      players,
    },
    rounds: finalRounds,
  };

  const dest = path.resolve(outPath || `${path.basename(absDem, '.dem')}.cstec.json`);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const jsonStr = JSON.stringify(output);
  await fs.writeFile(dest, jsonStr);
  console.log(`Wrote ${dest} (${(jsonStr.length / 1024).toFixed(1)} KB, ${finalRounds.length} rounds)`);

  if (alsoGzip) {
    const gz = zlib.gzipSync(Buffer.from(jsonStr), { level: 9 });
    await fs.writeFile(`${dest}.gz`, gz);
    console.log(`Wrote ${dest}.gz (${(gz.length / 1024).toFixed(1)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
