import fs from 'node:fs/promises';
import path from 'node:path';
import { parseFrontmatterMeta, RESERVED_SLUGS } from '../server/notes-sync-server.mjs';

const SRC = path.resolve('dist');
const MKDOCS_DOCS = path.resolve('mkdocs-material/data/docs');
const DEST = path.join(MKDOCS_DOCS, 'apps/cs2-tactics');
const CS2_DOCS_DIR = path.join(MKDOCS_DOCS, 'cs2');
const ASSETS_DIR = path.join(MKDOCS_DOCS, 'assets');
const RAW_NOTES_DIR = path.join(ASSETS_DIR, 'notes-raw');

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const sPath = path.join(src, entry.name);
    const dPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(sPath, dPath);
    } else {
      await fs.copyFile(sPath, dPath);
    }
  }
}

export async function generateNotesManifest() {
  await fs.mkdir(CS2_DOCS_DIR, { recursive: true });
  await fs.mkdir(RAW_NOTES_DIR, { recursive: true });

  const entries = await fs.readdir(CS2_DOCS_DIR, { withFileTypes: true });
  const manifest = [];
  const rawFiles = new Set();

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const slug = entry.name.slice(0, -3);
    if (RESERVED_SLUGS.has(slug)) continue;

    const fullPath = path.join(CS2_DOCS_DIR, entry.name);
    const [content, stat] = await Promise.all([fs.readFile(fullPath, 'utf8'), fs.stat(fullPath)]);
    const meta = parseFrontmatterMeta(content, slug);
    manifest.push({
      slug,
      title: meta.title,
      map: meta.map,
      summary: meta.summary,
      tags: meta.tags,
      hidden: Boolean(meta.hidden),
      url: `cs2/${slug}/`,
      updatedAt: stat.mtime.toISOString(),
    });
    await fs.writeFile(path.join(RAW_NOTES_DIR, `${slug}.txt`), content, 'utf8');
    rawFiles.add(`${slug}.txt`);
  }

  // Keep featured map notes first in clean order, newest custom notes after
  const featuredOrder = ['dust2', 'mirage', 'nuke', 'inferno', 'ancient', 'anubis', 'train', 'overpass', 'vertigo'];
  manifest.sort((a, b) => {
    const ia = featuredOrder.indexOf(a.slug);
    const ib = featuredOrder.indexOf(b.slug);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const syncApiEnabled =
    process.env.ENABLE_NOTES_SYNC_API === '1' ||
    process.env.ENABLE_NOTES_SYNC_API === 'true';

  await fs.writeFile(path.join(ASSETS_DIR, 'cs2-notes-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  await fs.writeFile(path.join(ASSETS_DIR, 'cs2-notes-capabilities.json'), JSON.stringify({ syncApi: syncApiEnabled }, null, 2), 'utf8');

  const existingRaw = await fs.readdir(RAW_NOTES_DIR).catch(() => []);
  for (const name of existingRaw) {
    if ((name.endsWith('.md') || name.endsWith('.txt')) && !rawFiles.has(name)) {
      await fs.unlink(path.join(RAW_NOTES_DIR, name)).catch(() => {});
    }
  }
  console.log(`Synced notes manifest (${manifest.length} notes): ${path.join(ASSETS_DIR, 'cs2-notes-manifest.json')}`);
}

async function main() {
  if (!process.env.SYNC_MANIFEST_ONLY) {
    await fs.rm(DEST, { recursive: true, force: true });
    await copyDir(SRC, DEST);
    console.log(`Synced static build: ${SRC} -> ${DEST}`);
  }
  await generateNotesManifest();
}

const isCli = process.argv[1] && path.resolve(process.argv[1]).endsWith('sync-mkdocs.mjs');
if (isCli) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
