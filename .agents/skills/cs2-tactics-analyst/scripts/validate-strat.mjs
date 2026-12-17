import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_ROOT = path.resolve(__dirname, '..');

export function resolveMapsMetaPath() {
  const envRoot = process.env.CS2_STUDIO_ROOT;
  if (envRoot && fsSync.existsSync(path.join(envRoot, 'public/maps/metadata.json'))) {
    return path.join(path.resolve(envRoot), 'public/maps/metadata.json');
  }
  for (const start of [process.cwd(), __dirname]) {
    let dir = path.resolve(start);
    while (true) {
      const candidate = path.join(dir, 'public/maps/metadata.json');
      if (fsSync.existsSync(candidate)) return candidate;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  const bundled = path.join(SKILL_ROOT, 'references/maps-meta.json');
  if (fsSync.existsSync(bundled)) return bundled;
  return path.resolve(__dirname, '../../../../public/maps/metadata.json');
}

const VALID_MAPS = new Set([
  'de_mirage',
  'de_dust2',
  'de_inferno',
  'de_nuke',
  'de_ancient',
  'de_anubis',
  'de_train',
  'de_overpass',
  'de_vertigo',
]);

const VALID_UTILS = new Set(['smoke', 'flash', 'molotov', 'incendiary', 'he', 'decoy']);

export async function validateStratDocument(doc, mapsMeta) {
  const errors = [];
  if (!doc || typeof doc !== 'object') return ['Strat JSON must be a non-null object'];
  if (doc.version !== 1) errors.push(`Expected version=1, got ${JSON.stringify(doc.version)}`);
  if (typeof doc.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,79}$/.test(doc.id)) {
    errors.push(`Invalid id: ${JSON.stringify(doc.id)}`);
  }
  if (typeof doc.title !== 'string' || !doc.title.trim()) errors.push('Missing non-empty title');
  if (!VALID_MAPS.has(doc.map)) errors.push(`Unsupported map: ${JSON.stringify(doc.map)}`);
  if (doc.side !== 'T' && doc.side !== 'CT') errors.push(`side must be 'T' or 'CT'`);
  if (typeof doc.duration !== 'number' || doc.duration <= 0 || doc.duration > 180) {
    errors.push(`duration must be between 1 and 180, got ${doc.duration}`);
  }

  const mInfo = mapsMeta?.[doc.map]?.info;
  const toRadar = (pt) => {
    if (!mInfo || !Array.isArray(pt) || pt.length < 2) return null;
    return [(pt[0] - mInfo.pos_x) / mInfo.scale, (mInfo.pos_y - pt[1]) / mInfo.scale];
  };
  const checkPointBounds = (pt, label) => {
    if (!Array.isArray(pt) || pt.length < 2 || pt.some((v) => typeof v !== 'number' || Number.isNaN(v))) {
      errors.push(`${label}: invalid coordinate tuple`);
      return;
    }
    const r = toRadar(pt);
    if (r && (r[0] < 0 || r[0] > 1024 || r[1] < 0 || r[1] > 1024)) {
      errors.push(`${label}: out of 1024x1024 radar bounds (rx=${r[0].toFixed(1)}, ry=${r[1].toFixed(1)})`);
    }
  };

  if (!Array.isArray(doc.phases) || doc.phases.length < 1) {
    errors.push('phases must contain at least 1 phase');
  } else {
    for (const ph of doc.phases) {
      if (typeof ph.start !== 'number' || typeof ph.end !== 'number' || ph.end < ph.start) {
        errors.push(`Phase "${ph.title || ph.id}" has invalid start/end (${ph.start}..${ph.end})`);
      }
    }
  }

  if (!Array.isArray(doc.actors) || doc.actors.length < 1 || doc.actors.length > 10) {
    errors.push('actors must have between 1 and 10 entries');
  } else {
    for (const a of doc.actors) {
      if (!Array.isArray(a.keyframes) || a.keyframes.length < 1) {
        errors.push(`Actor "${a.id}" missing keyframes`);
        continue;
      }
      let prevT = -Infinity;
      for (const kf of a.keyframes) {
        if (typeof kf.t !== 'number' || kf.t < prevT) {
          errors.push(`Actor "${a.id}" keyframe times are not monotonic`);
        }
        prevT = kf.t;
        checkPointBounds([kf.x, kf.y, kf.z ?? 0], `Actor ${a.id} @ t=${kf.t}`);
      }
    }
  }

  for (const u of doc.utilities || []) {
    if (!VALID_UTILS.has(u.type)) errors.push(`Utility "${u.id}" invalid type ${u.type}`);
    checkPointBounds(u.from, `Utility ${u.id}.from`);
    checkPointBounds(u.to, `Utility ${u.id}.to`);
  }

  for (const l of doc.lineups || []) {
    if (!VALID_UTILS.has(l.type)) errors.push(`Lineup "${l.id}" invalid type ${l.type}`);
    checkPointBounds(l.from, `Lineup ${l.id}.from`);
    checkPointBounds(l.to, `Lineup ${l.id}.to`);
  }

  return errors;
}

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node validate-strat.mjs <path-to.strat.json>');
    process.exit(1);
  }
  const [rawDoc, rawMeta] = await Promise.all([
    fs.readFile(path.resolve(filePath), 'utf8'),
    fs.readFile(resolveMapsMetaPath(), 'utf8'),
  ]);
  const doc = JSON.parse(rawDoc);
  const mapsMeta = JSON.parse(rawMeta);
  const errors = await validateStratDocument(doc, mapsMeta);
  if (errors.length) {
    console.error('STRAT VALIDATION FAILED:\n- ' + errors.join('\n- '));
    process.exit(1);
  }
  console.log(`STRAT VALIDATED OK: ${doc.id} (${doc.map}, ${doc.actors.length} actors, ${(doc.utilities || []).length} utilities, ${doc.phases.length} phases)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
