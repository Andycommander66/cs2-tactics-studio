import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dp = require('@laihoe/demoparser2');

const TEST_DIR = path.resolve('test-demos');
const S2_URL = 'https://gitlab.com/markus-wa/cs-demos-2/-/raw/master/s2.7z';

async function downloadFile(url, dest) {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'cs-tec-test-fetcher/1.0' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const total = Number(res.headers.get('content-length') || 0);
  let loaded = 0;
  let lastLog = 0;
  const out = fs.createWriteStream(dest);
  const readable = Readable.fromWeb(res.body);
  readable.on('data', (chunk) => {
    loaded += chunk.length;
    if (loaded - lastLog >= 25 * 1024 * 1024) {
      lastLog = loaded;
      const mb = (loaded / 1024 / 1024).toFixed(0);
      const totMb = total ? (total / 1024 / 1024).toFixed(0) : '?';
      console.log(`  ... ${mb} / ${totMb} MB`);
    }
  });
  await pipeline(readable, out);
}

async function main() {
  await fsp.mkdir(TEST_DIR, { recursive: true });

  const s2Archive = path.join(TEST_DIR, 's2.7z');
  const s2Dir = path.join(TEST_DIR, 's2');

  const existingS2 = await fsp.readdir(s2Dir).catch(() => []);
  if (!existingS2.some((f) => f.endsWith('.dem'))) {
    console.log(`[DOWNLOAD] ${S2_URL}`);
    await downloadFile(S2_URL, s2Archive);
    await fsp.mkdir(s2Dir, { recursive: true });
    console.log('[EXTRACT] s2.7z via bsdtar...');
    execFileSync('tar', ['-xf', s2Archive, '-C', s2Dir], { stdio: 'inherit' });
    await fsp.rm(s2Archive, { force: true });
  } else {
    console.log('[SKIP] s2 demos already extracted in test-demos/s2');
  }

  // Inspect all .dem files across test-demos
  const walk = async (dir) => {
    const out = [];
    for (const ent of await fsp.readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...(await walk(p)));
      else if (ent.name.toLowerCase().endsWith('.dem')) out.push(p);
    }
    return out;
  };

  const dems = await walk(TEST_DIR);
  console.log(`\nFound ${dems.length} .dem files in test-demos/:`);
  for (const d of dems) {
    try {
      const h = dp.parseHeader(d);
      const st = await fsp.stat(d);
      console.log(
        `  - ${path.relative(TEST_DIR, d)} | map=${h.map_name} | size=${(st.size / 1024 / 1024).toFixed(1)}MB | stamp=${JSON.stringify(h.demo_file_stamp)} | server=${h.server_name}`
      );
    } catch (e) {
      console.log(`  - ${path.relative(TEST_DIR, d)} | ERROR: ${e.message}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
