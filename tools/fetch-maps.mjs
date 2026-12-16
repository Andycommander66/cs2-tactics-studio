import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { PNG } from 'pngjs';

const execFileAsync = promisify(execFile);

const CDN_BASES = [
  'https://fastly.jsdelivr.net/gh/MurkyYT/cs2-map-icons@main',
  'https://cdn.jsdelivr.net/gh/MurkyYT/cs2-map-icons@main',
  'https://gcore.jsdelivr.net/gh/MurkyYT/cs2-map-icons@main',
];
const BASE = CDN_BASES[0];
const FORCE_DOWNLOAD = process.argv.includes('--force');

const MAPS = [
  'de_mirage',
  'de_inferno',
  'de_dust2',
  'de_ancient',
  'de_nuke',
  'de_anubis',
  'de_train',
  'de_overpass',
  'de_vertigo',
];

const OUT_DIR = path.resolve('public/maps');
const ICONS_DIR = path.resolve('public/maps/icons');

function rewriteCdnUrl(rawUrl, base = BASE) {
  if (!rawUrl) return rawUrl;
  return rawUrl
    .replace('https://raw.githubusercontent.com/MurkyYT/cs2-map-icons/main', base)
    .replace(/^\/+/, '');
}

async function fileExists(p) {
  try {
    const buf = await fs.readFile(p);
    if (buf.length <= 100 || !buf.includes(Buffer.from('IEND'))) return false;
    const png = PNG.sync.read(buf);
    return png.width >= 512 && png.height >= 512;
  } catch {
    return false;
  }
}

async function fetchJson(relOrUrl) {
  for (const b of CDN_BASES) {
    const url = relOrUrl.startsWith('http') ? rewriteCdnUrl(relOrUrl, b) : `${b}/${relOrUrl}`;
    try {
      const { stdout } = await execFileAsync('curl.exe', ['-4', '-sfL', '--connect-timeout', '6', '--max-time', '15', url], {
        maxBuffer: 16 * 1024 * 1024,
      });
      return JSON.parse(stdout);
    } catch {
      // Try next CDN mirror
    }
  }
  throw new Error(`All CDN mirrors failed for ${relOrUrl}`);
}

async function fetchText(relOrUrl) {
  for (const b of CDN_BASES) {
    const url = relOrUrl.startsWith('http') ? rewriteCdnUrl(relOrUrl, b) : `${b}/${relOrUrl}`;
    try {
      const { stdout } = await execFileAsync('curl.exe', ['-4', '-sfL', '--connect-timeout', '6', '--max-time', '12', url]);
      return stdout;
    } catch {
      // Try next mirror
    }
  }
  return null;
}

async function downloadBinary(relOrUrl, destPath) {
  if (!FORCE_DOWNLOAD && (await fileExists(destPath))) {
    const st = await fs.stat(destPath);
    return st.size;
  }
  for (const b of CDN_BASES) {
    const url = relOrUrl.startsWith('http') ? rewriteCdnUrl(relOrUrl, b) : `${b}/${relOrUrl}`;
    try {
      await execFileAsync('curl.exe', ['-4', '-sfL', '--connect-timeout', '6', '--max-time', '20', '-o', destPath, url]);
      const st = await fs.stat(destPath);
      if (st.size > 100) return st.size;
    } catch {
      // Try next mirror
    }
  }
  throw new Error(`All CDN mirrors failed downloading ${relOrUrl}`);
}

function parseVdfRadarInfo(text) {
  const info = {};
  const lines = text.split(/\r?\n/);
  let inVertical = false;
  let currentSection = null;
  info.verticalsections = {};

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) continue;

    if (line.toLowerCase().includes('"verticalsections"')) {
      inVertical = true;
      continue;
    }
    if (inVertical) {
      if (line === '}') {
        if (currentSection) {
          currentSection = null;
        } else {
          inVertical = false;
        }
        continue;
      }
      const secMatch = line.match(/^"([^"]+)"$/);
      if (secMatch) {
        currentSection = secMatch[1];
        info.verticalsections[currentSection] = {};
        continue;
      }
      const kv = line.match(/^"([^"]+)"\s+"([^"]+)"$/);
      if (kv && currentSection) {
        const num = Number(kv[2]);
        info.verticalsections[currentSection][kv[1]] = Number.isNaN(num) ? kv[2] : num;
      }
      continue;
    }

    const kv = line.match(/^"([^"]+)"\s+"([^"]+)"$/);
    if (kv) {
      const num = Number(kv[2]);
      info[kv[1]] = Number.isNaN(num) ? kv[2] : num;
    }
  }
  return info;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(ICONS_DIR, { recursive: true });
  console.log('Fetching MurkyYT/cs2-map-icons data/available.json...');
  const available = await fetchJson('data/available.json');
  const mapsObj = available.maps || available;

  const metadata = {};

  for (const mapName of MAPS) {
    const entry = mapsObj[mapName];
    if (!entry) {
      console.warn(`WARNING: ${mapName} not found in available.json!`);
      continue;
    }

    console.log(`\nProcessing ${mapName}...`);
    const radarPaths = entry.radar_paths || entry.radars || [];
    const pathList = Array.isArray(radarPaths) ? radarPaths : Object.values(radarPaths);

    const upperRel =
      pathList.find((p) => typeof p === 'string' && !p.includes('lower') && p.endsWith('.png')) ||
      `images/radars/${mapName}_radar_psd.png`;
    const lowerRel = pathList.find(
      (p) => typeof p === 'string' && p.includes('lower') && p.endsWith('.png')
    );

    const upperSize = await downloadBinary(upperRel, path.join(OUT_DIR, `${mapName}_radar.png`));
    console.log(`  Radar ${mapName}_radar.png (${(upperSize / 1024).toFixed(1)} KB)`);

    let hasLower = false;
    if (lowerRel) {
      const lowerSize = await downloadBinary(lowerRel, path.join(OUT_DIR, `${mapName}_lower_radar.png`));
      console.log(`  Lower radar ${mapName}_lower_radar.png (${(lowerSize / 1024).toFixed(1)} KB)`);
      hasLower = true;
    }

    if (entry.path) {
      try {
        const iconSize = await downloadBinary(entry.path, path.join(ICONS_DIR, `${mapName}.png`));
        console.log(`  Icon icons/${mapName}.png (${(iconSize / 1024).toFixed(1)} KB)`);
      } catch (e) {
        console.warn(`  Icon skipped for ${mapName}: ${e.message}`);
      }
    }

    let info = entry.radar_info || entry.overview || null;
    if (!info || info.pos_x === undefined) {
      const txt =
        (await fetchText(`data/radar_info/${mapName}.txt`)) ||
        (await fetchText(`data/overviews/${mapName}.txt`));
      if (txt) {
        info = parseVdfRadarInfo(txt);
      }
    }

    metadata[mapName] = {
      entryKeys: Object.keys(entry),
      radarPaths: pathList,
      hasLower,
      info,
    };
    console.log(`  Metadata: pos_x=${info?.pos_x}, pos_y=${info?.pos_y}, scale=${info?.scale}`);
  }

  await fs.writeFile(path.join(OUT_DIR, 'metadata.json'), JSON.stringify(metadata, null, 2));
  console.log('\nSaved public/maps/metadata.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
