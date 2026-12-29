import { validateStratDocument, resolveMapsMetaPath } from './validate-strat.mjs';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function resolveRepoRoot() {
  const envRoot = process.env.CS2_STUDIO_ROOT;
  if (envRoot && fsSync.existsSync(path.join(envRoot, 'server/notes-sync-server.mjs'))) {
    return path.resolve(envRoot);
  }
  for (const start of [process.cwd(), __dirname]) {
    let dir = path.resolve(start);
    while (true) {
      if (fsSync.existsSync(path.join(dir, 'server/notes-sync-server.mjs'))) {
        return dir;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return path.resolve(__dirname, '../../../..');
}

const REPO_ROOT = resolveRepoRoot();

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) {
      opts[a.slice(2, eq)] = a.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      opts[a.slice(2)] = argv[++i];
    } else {
      opts[a.slice(2)] = 'true';
    }
  }
  return opts;
}

function validateSlug(slug) {
  return (
    typeof slug === 'string' &&
    /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug) &&
    !['index', 'tactics', 'editor', 'api-and-schema'].includes(slug)
  );
}

export async function publishLocal({ slug, markdown, title, stratJson, stratId }) {
  if (!validateSlug(slug)) throw new Error(`Invalid slug: ${slug}`);
  const cs2Dir = path.join(REPO_ROOT, 'mkdocs-material/data/docs/cs2');
  await fs.mkdir(cs2Dir, { recursive: true });
  await fs.writeFile(path.join(cs2Dir, `${slug}.md`), markdown, 'utf8');

  if (stratJson && stratId) {
    const stratsDir = path.join(REPO_ROOT, 'mkdocs-material/data/docs/assets/strats');
    await fs.mkdir(stratsDir, { recursive: true });
    await fs.writeFile(path.join(stratsDir, `${stratId}.strat.json`), stratJson, 'utf8');
  }

  const syncMod = await import(pathToFileURL(path.join(REPO_ROOT, 'server/notes-sync-server.mjs')).href);
  const ymlPath = path.join(REPO_ROOT, 'mkdocs-material/data/mkdocs.yml');
  const curYml = await fs.readFile(ymlPath, 'utf8');
  const nextYml = syncMod.upsertNavEntry(curYml, slug, title || slug);
  if (nextYml !== curYml) await fs.writeFile(ymlPath, nextYml, 'utf8');

  execFileSync(process.execPath, [path.join(REPO_ROOT, 'tools/sync-mkdocs.mjs')], {
    cwd: REPO_ROOT,
    env: { ...process.env, SYNC_MANIFEST_ONLY: '1' },
    stdio: 'inherit',
  });
  return { ok: true, mode: 'local', slug, path: path.join(cs2Dir, `${slug}.md`) };
}

export async function publishRemote({ site, token, slug, markdown, title, stratJson, stratId }) {
  if (!validateSlug(slug)) throw new Error(`Invalid slug: ${slug}`);
  const base = site.replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['X-Notes-Token'] = token;

  if (stratJson && stratId) {
    const sr = await fetch(`${base}/api/notes/strat/${encodeURIComponent(stratId)}`, {
      method: 'PUT',
      headers,
      body: stratJson,
    });
    if (!sr.ok) throw new Error(`PUT /api/notes/strat/${stratId} failed: HTTP ${sr.status}`);
  }

  const res = await fetch(`${base}/api/notes/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ title: title || slug, content: markdown }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`PUT /api/notes/${slug} failed (${res.status}): ${body.error || res.statusText}`);
  return { ok: true, mode: 'remote', ...body };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const slug = opts.slug;
  const mdPath = opts.md;
  if (!slug || !mdPath) {
    console.error('Usage: node publish-to-studio.mjs --slug <slug> --md <note.md> [--title <title>] [--strat <file.strat.json>] [--local | --site <https://...> --token <secret>]');
    process.exit(1);
  }
  const markdown = await fs.readFile(path.resolve(mdPath), 'utf8');
  let stratJson = null;
  let stratId = null;
  if (opts.strat) {
    stratJson = await fs.readFile(path.resolve(opts.strat), 'utf8');
    const doc = JSON.parse(stratJson);
    const maps = JSON.parse(await fs.readFile(resolveMapsMetaPath(),'utf8'));
    const errors = await validateStratDocument(doc,maps,{teaching:!!doc.review});
    if (errors.length) throw Error(errors.join('\n'));
    stratId = doc.id;
    stratJson = JSON.stringify(doc);
    if (Buffer.byteLength(stratJson) > 512*1024) throw Error('Strat exceeds 512 KiB');
    if (doc.review && path.basename(opts.strat) !== stratId+'.strat.json') throw Error('Review filename must match its ID');
  }

  const result = opts.site
    ? await publishRemote({ site: opts.site, token: opts.token || process.env.NOTES_SYNC_TOKEN || '', slug, markdown, title: opts.title, stratJson, stratId })
    : await publishLocal({ slug, markdown, title: opts.title, stratJson, stratId });

  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
