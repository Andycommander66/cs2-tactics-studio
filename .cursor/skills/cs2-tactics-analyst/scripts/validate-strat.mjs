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

export async function validateStratDocument(doc, mapsMeta, { teaching = false } = {}) {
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

  if (!Array.isArray(doc.phases) || (doc.review && !doc.phases.length)) {
    errors.push('phases must be an array and reviews need a phase');
  } else {
    for (const ph of doc.phases) {
      if (typeof ph.start !== 'number' || typeof ph.end !== 'number' || ph.end < ph.start) {
        errors.push(`Phase "${ph.title || ph.id}" has invalid start/end (${ph.start}..${ph.end})`);
      }
    }
  }

  const r = doc.review;
  if (teaching && !r) errors.push('Demo teaching boards require review evidence from tools/create-round-board.mjs');
  const other = Array.isArray(r?.opponents) ? r.opponents : [];
  const actors = [...(Array.isArray(doc.actors) ? doc.actors : []), ...other];
  const ids = new Set(actors.map(a => a.id));
  if (ids.size !== actors.length || actors.some(a => !a.id || !['T','CT'].includes(a.side)) ||
      ['T','CT'].some(s => actors.filter(a => a.side === s).length > 5)) errors.push('Invalid actor IDs, team or roster size');
  if (!Array.isArray(doc.actors) || actors.length > 10) {
    errors.push('actors must have at most five players per team');
  } else {
    for (const a of actors) {
      if (!Array.isArray(a.keyframes) || a.keyframes.length < 1) {
        errors.push(`Actor "${a.id}" missing keyframes`);
        continue;
      }
      let prevT = -Infinity;
      for (const kf of a.keyframes) {
        if (typeof kf.t !== 'number' || kf.t < prevT) {
          errors.push(`Actor "${a.id}" keyframe times are not monotonic`);
        }
        if (kf.holdSec !== undefined && (typeof kf.holdSec !== 'number' || !Number.isFinite(kf.holdSec) || kf.holdSec < 0 || kf.holdSec > 120)) {
          errors.push(`Actor "${a.id}" keyframe @ t=${kf.t} has invalid holdSec (${kf.holdSec})`);
        }
        prevT = kf.t;
        checkPointBounds([kf.x, kf.y, kf.z ?? 0], `Actor ${a.id} @ t=${kf.t}`);
      }
      if (a.loadout?.utilities !== undefined) {
        if (!Array.isArray(a.loadout.utilities) || a.loadout.utilities.length > 4 || a.loadout.utilities.some((g) => !VALID_UTILS.has(g))) {
          errors.push(`Actor "${a.id}" has invalid loadout.utilities (max 4 valid grenade types)`);
        }
      }
    }
  }

  if (r) {
    if (r.version !== 1 || !['replay','legacy-pair'].includes(r.source) ||
        !Number.isInteger(r.round) || r.round < 1 || !Array.isArray(r.caveats) ||
        !Array.isArray(r.opposingUtilities) || !other.length || !doc.actors?.length ||
        doc.actors.some(a => a.side !== doc.side) || other.some(a => a.side === doc.side)) {
      errors.push('Review requires two separate teams, opposing utilities and a round number');
    }
    if (/7656119\d{10}/.test(JSON.stringify(doc))) errors.push('Remove Steam64 IDs from review');
    const moments = Array.isArray(r.moments) ? r.moments : [];
    if (!moments.length || new Set(moments.map(m => m.id)).size !== moments.length)
      errors.push('Missing or duplicate review moments');
    const nonempty = t => typeof t === 'string' && !!t.trim();
    const byId = id => actors.find(a => a.id === id);
    const kills = moments.filter(m => m.kind === 'kill');
    for (const actor of actors) {
      const track = actor.recording;
      if (!track || !Number.isFinite(track.from) || track.from < 0 || track.from > doc.duration ||
          (track.until !== undefined && (!Number.isFinite(track.until) || track.until <= track.from ||
          track.until > doc.duration || !['kill','hp','track-end'].includes(track.reason))) ||
          actor.keyframes?.some(k => k.t < track.from || k.t > doc.duration || k.t >= track.until)) {
        errors.push('Invalid recorded lifetime · ' + actor.id);
      }
      if (track?.reason === 'kill' && !kills.some(m => m.at === track.until && m.victim === actor.id))
        errors.push('Missing death event · ' + actor.id);
    }
    for (const [i,m] of moments.entries()) {
      if (!m.id || !Number.isFinite(m.at) || m.at < 0 || m.at > doc.duration || (i && m.at < moments[i-1].at) ||
          ![m.title,m.fact,m.opponent,m.prompt].every(nonempty) || [m.killer,m.victim,m.support?.actor,m.trade?.actor].some(id => id && !ids.has(id)))
        errors.push('Invalid moment evidence · ' + m.id);
      if (m.kind === 'kill' && m.victim && byId(m.victim)?.recording?.until !== m.at)
        errors.push('Death time mismatch · ' + m.id);
      if (m.trade && (!(m.trade.delay > 0 && m.trade.delay <= 5) ||
          !kills.some(n => n.victim === m.killer && n.killer === m.trade.actor && Math.abs(n.at-m.at-m.trade.delay)<1e-6) ||
          byId(m.trade.actor)?.side !== byId(m.victim)?.side))
        errors.push('Unsupported trade · ' + m.id);
    }
    if (teaching) {
      const explained = m => nonempty(m.reading) && nonempty(m.call);
      if (!/^[a-f0-9]{64}$/.test(r.sourceDigest || '') || !Number.isInteger(r.freezeTick) || !(r.tickRate > 0))
        errors.push('Include the source SHA256, freeze tick and tick rate');
      if (!doc.actors?.every(a => nonempty(r.roles?.[a.id]))) errors.push('Explain each allied role');
      if (!moments.some(m => m.kind === 'opening' && explained(m))) errors.push('Explain the opening and give a call');
      const decision = kills.filter(m => byId(m.victim)?.side === doc.side);
      if (!(decision.length ? decision : moments.filter(m => m.kind !== 'opening')).some(explained))
        errors.push('Explain an allied death or key decision, including the next call and fallback');
    }
  }

  for (const u of [...(doc.utilities || []), ...(r?.opposingUtilities || [])]) {
    if (r && (!ids.has(u.actorId) || !Number.isFinite(u.tThrow) || u.tThrow < 0 || u.tThrow > doc.duration ||
        !(u.flightSec >= 0 && u.durationSec >= 0) || u.samples?.some((p,i) => p.length !== 4 ||
          !p.every(Number.isFinite) || p[0] < u.tThrow || p[0] > u.tThrow+u.flightSec || (i && p[0] <= u.samples[i-1][0]))))
      errors.push('Invalid recorded throw · ' + u.id);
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
    console.error('Usage: node validate-strat.mjs <path-to.strat.json> [--teaching]');
    process.exit(1);
  }
  const [rawDoc, rawMeta] = await Promise.all([
    fs.readFile(path.resolve(filePath), 'utf8'),
    fs.readFile(resolveMapsMetaPath(), 'utf8'),
  ]);
  const doc = JSON.parse(rawDoc);
  const mapsMeta = JSON.parse(rawMeta);
  const errors = await validateStratDocument(doc, mapsMeta, {teaching:process.argv.includes('--teaching')});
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
