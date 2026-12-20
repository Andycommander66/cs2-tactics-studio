import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const RESERVED_SLUGS = new Set(['index', 'tactics', 'editor', 'api-and-schema']);
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_STRAT_BYTES = 512 * 1024;
const MAX_IMAGE_JSON_BYTES = 6 * 1024 * 1024;
const MAX_IMAGE_RAW_BYTES = 4 * 1024 * 1024;

export function validateSlug(slug) {
  if (typeof slug !== 'string') return false;
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) return false;
  return !RESERVED_SLUGS.has(slug);
}

export function validateStratId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(id);
}

export function validateImageName(name) {
  return (
    typeof name === 'string' &&
    !name.includes('..') &&
    /^[a-z0-9][a-z0-9._-]{0,79}\.(png|jpe?g|webp|gif)$/i.test(name)
  );
}

export function parseImageDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) return null;
  const extRaw = m[1].toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  const b64 = m[2].replace(/\s+/g, '');
  const buffer = Buffer.from(b64, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_RAW_BYTES) return null;
  return { ext, buffer };
}

export function parseFrontmatterMeta(raw, fallbackSlug = 'note') {
  const clean = (raw || '').replace(/\r\n/g, '\n');
  let title = fallbackSlug;
  let map = 'general';
  let tags = ['cs2'];
  let hidden = false;

  const fmMatch = clean.match(/^---\n([\s\S]*?)\n---/);
  if (fmMatch) {
    const block = fmMatch[1];
    const tMatch = block.match(/^title:\s*(.+)$/m);
    if (tMatch) title = tMatch[1].replace(/#.*$/, '').trim().replace(/^['"]|['"]$/g, '');
    const mMatch = block.match(/^map:\s*(.+)$/m);
    if (mMatch) map = mMatch[1].trim().replace(/^['"]|['"]$/g, '');
    hidden = /^hidden:\s*(true|yes|1)\s*(?:#.*)?$/im.test(block);
    const tagsSection = block.match(/^tags:\s*\n((?:\s+-\s+.+\n?)*)/m);
    if (tagsSection) {
      tags = tagsSection[1]
        .split('\n')
        .map((l) => l.replace(/^\s*-\s*/, '').trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    }
  } else {
    const h1 = clean.match(/^#\s+(.+)$/m);
    if (h1) title = h1[1].trim();
  }

  if (map === 'general') {
    const lower = `${fallbackSlug} ${title} ${tags.join(' ')}`.toLowerCase();
    for (const k of ['dust2', 'mirage', 'inferno', 'nuke', 'ancient', 'anubis', 'train', 'overpass', 'vertigo']) {
      if (lower.includes(k)) {
        map = `de_${k}`;
        break;
      }
    }
  }

  const body = fmMatch ? clean.slice(fmMatch[0].length) : clean;
  let summary = 'CS2 实战复盘与道具战术笔记';
  for (const line of body.split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith('<') || t.startsWith('!') || t.startsWith('```') || t.startsWith('|')) continue;
    const stripped = t.replace(/^[-*+]\s+/, '').replace(/\*\*/g, '').replace(/`([^`]+)`/g, '$1').trim();
    if (stripped.length >= 6) {
      summary = stripped.length > 72 ? `${stripped.slice(0, 72)}...` : stripped;
      break;
    }
  }

  return { title, map, tags, summary, hidden };
}

export function setFrontmatterHidden(raw, hidden) {
  const clean = (raw || '').replace(/\r\n/g, '\n');
  const fmMatch = clean.match(/^---\n([\s\S]*?)\n---(\n?[\s\S]*)$/);
  if (fmMatch) {
    const block = fmMatch[1];
    const rest = fmMatch[2];
    const strippedLines = block
      .split('\n')
      .filter((line) => !/^hidden:\s*.*$/i.test(line));
    // Collapse multiple consecutive blank lines inside frontmatter only
    const collapsed = [];
    for (const line of strippedLines) {
      if (line.trim() === '' && collapsed.length > 0 && collapsed[collapsed.length - 1].trim() === '') {
        continue;
      }
      collapsed.push(line);
    }
    if (hidden) {
      const titleIdx = collapsed.findIndex((line) => /^title:\s*/.test(line));
      if (titleIdx >= 0) {
        collapsed.splice(titleIdx + 1, 0, 'hidden: true');
      } else {
        collapsed.unshift('hidden: true');
      }
    }
    const nextBlock = collapsed.join('\n').replace(/^\n+|\n+$/g, '');
    return `---\n${nextBlock}\n---${rest}`;
  }
  if (hidden) {
    return `---\nhidden: true\n---\n\n${clean}`;
  }
  return clean;
}

export function upsertNavEntry(ymlText, slug, title) {
  const safeTitle = (title || slug).replace(/[:\r\n]/g, ' ').trim();
  const targetLine = `    - ${safeTitle}: cs2/${slug}.md`;
  const lines = ymlText.replace(/\r\n/g, '\n').split('\n');

  const existingIdx = lines.findIndex((l) => new RegExp(`^\\s+-\\s+.*:\\s*cs2/${slug}\\.md\\s*$`).test(l));
  if (existingIdx >= 0) {
    lines[existingIdx] = targetLine;
    return lines.join('\n');
  }

  const cs2Idx = lines.findIndex((l) => /^\s*-\s+CS2:\s*$/.test(l));
  if (cs2Idx < 0) return ymlText;

  let insertAt = cs2Idx + 1;
  while (insertAt < lines.length && (/^\s{4}-\s+/.test(lines[insertAt]) || lines[insertAt].trim() === '')) {
    if (lines[insertAt].trim() === '') break;
    insertAt++;
  }
  lines.splice(insertAt, 0, targetLine);
  return lines.join('\n');
}

export function removeNavEntry(ymlText, slug) {
  const lines = ymlText.replace(/\r\n/g, '\n').split('\n');
  const next = lines.filter((l) => !new RegExp(`^\\s+-\\s+.*:\\s*cs2/${slug}\\.md\\s*$`).test(l));
  return next.join('\n');
}

async function replaceDocument(file, content) {
  const temporary = file + '.' + crypto.randomUUID() + '.tmp';
  try {
    await fs.writeFile(temporary, content, { flag: 'wx' });
    await fs.rename(temporary, file);
  } finally {
    await fs.unlink(temporary).catch(() => {});
  }
}

async function listNotesFromDisk(cs2DocsDir, cache) {
  await fs.mkdir(cs2DocsDir, { recursive: true });
  const entries = await fs.readdir(cs2DocsDir, { withFileTypes: true });
  const notes = [];
  const current = new Set();
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.endsWith('.md')) continue;
    const slug = ent.name.slice(0, -3);
    if (RESERVED_SLUGS.has(slug)) continue;
    const fullPath = path.join(cs2DocsDir, ent.name);
    current.add(slug);
    const stat = await fs.stat(fullPath);
    const version = [stat.ino, stat.ctimeMs, stat.mtimeMs, stat.size].join('/');
    const cached = cache.get(slug);
    if (cached?.version === version) {
      notes.push(cached.note);
      continue;
    }
    const content = await fs.readFile(fullPath, 'utf8');
    const meta = parseFrontmatterMeta(content, slug);
    const note = {
      slug,
      ...meta,
      url: `cs2/${slug}/`,
      updatedAt: stat.mtime.toISOString(),
      content,
    };
    cache.set(slug, { version, note });
    notes.push(note);
  }
  for (const slug of cache.keys()) {
    if (!current.has(slug)) cache.delete(slug);
  }
  return notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function syncManifestAndRaw(docsDir, cs2DocsDir, cache) {
  const notes = await listNotesFromDisk(cs2DocsDir, cache);
  const assetsDir = path.join(docsDir, 'assets');
  const rawDir = path.join(assetsDir, 'notes-raw');
  await fs.mkdir(rawDir, { recursive: true });

  const manifest = notes.map(({ content: _c, ...meta }) => meta);
  await fs.writeFile(path.join(assetsDir, 'cs2-notes-manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  await fs.writeFile(path.join(assetsDir, 'cs2-notes-capabilities.json'), JSON.stringify({ syncApi: true }, null, 2), 'utf8');

  for (const note of notes) {
    const cached = cache.get(note.slug);
    if (cached?.rawSynced && cached.note === note) continue;
    await replaceDocument(path.join(rawDir, note.slug + '.txt'), note.content);
    if (cached?.note === note) cached.rawSynced = true;
  }

  // Remove stale raw files
  const existingRaw = await fs.readdir(rawDir).catch(() => []);
  const validSet = new Set(notes.map((n) => `${n.slug}.txt`));
  for (const f of existingRaw) {
    if ((f.endsWith('.md') || f.endsWith('.txt')) && !validSet.has(f)) {
      await fs.unlink(path.join(rawDir, f)).catch(() => {});
    }
  }
  return notes;
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

export function createNotesSyncServer(config = {}) {
  const mkdocsRoot = path.resolve(config.mkdocsRoot || process.env.MKDOCS_ROOT || path.join(ROOT_DIR, 'mkdocs-material', 'data'));
  const docsDir = path.resolve(config.docsDir || process.env.DOCS_DIR || path.join(mkdocsRoot, 'docs'));
  const cs2DocsDir = path.join(docsDir, 'cs2');
  const mkdocsYmlPath = path.resolve(config.mkdocsYml || process.env.MKDOCS_YML || path.join(mkdocsRoot, 'mkdocs.yml'));
  const mkdocsBin = config.mkdocsBin || process.env.MKDOCS_BIN || 'mkdocs';
  const token = config.token ?? process.env.NOTES_SYNC_TOKEN ?? '';
  const skipBuild = Boolean(config.skipBuild ?? process.env.SKIP_MKDOCS_BUILD === '1');

  const cache = new Map();
  let writes = Promise.resolve();
  // Acquire only after reading the body. Slow clients never hold the writer lock.
  async function acquireWriter() {
    const previous = writes;
    let release;
    writes = new Promise(resolve => { release = resolve; });
    await previous;
    return release;
  }

  let buildQueue = Promise.resolve({ rebuilt: false });
  function queueMkdocsBuild() {
    if (skipBuild) return Promise.resolve({ rebuilt: false });
    buildQueue = buildQueue
      .catch(() => {})
      .then(async () => {
        const stagingDir = path.join(mkdocsRoot, 'site.staging');
        const siteDir = path.join(mkdocsRoot, 'site');
        const prevDir = path.join(mkdocsRoot, 'site.prev');
        await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
        await fs.rm(prevDir, { recursive: true, force: true }).catch(() => {});

        const buildErr = await new Promise((resolve) => {
          execFile(mkdocsBin, ['build', '-d', stagingDir], { cwd: mkdocsRoot, timeout: 60000 }, (err) => {
            resolve(err || null);
          });
        });

        if (buildErr) {
          console.error('[notes-sync] mkdocs build warning:', buildErr.message);
          await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
          return { rebuilt: false, error: buildErr.message };
        }

        // Atomic swap so live requests never see missing index.html / 404 mid-rebuild
        const hadSite = await fs.stat(siteDir).then((s) => s.isDirectory()).catch(() => false);
        if (hadSite) await fs.rename(siteDir, prevDir);
        try {
          await fs.rename(stagingDir, siteDir);
        } catch (error) {
          if (hadSite) await fs.rename(prevDir, siteDir);
          throw error;
        }
        if (hadSite) await fs.rm(prevDir, { recursive: true, force: true }).catch(() => {});
        return { rebuilt: true };
      });
    return buildQueue;
  }

  function sendJson(res, status, data) {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(data));
  }

  function isAuthorized(req) {
    if (!token) return true;
    const hdr = req.headers['x-notes-token'];
    const auth = req.headers.authorization;
    if (hdr === token) return true;
    if (typeof auth === 'string' && auth === `Bearer ${token}`) return true;
    return false;
  }

  return http.createServer(async (req, res) => {
    let release;
    try {
      const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = urlObj.pathname;

      if (req.method === 'GET' && pathname === '/api/notes/health') {
        return sendJson(res, 200, { ok: true, writable: true, authRequired: Boolean(token) });
      }

      // Built-in Image Bed Endpoints
      const uploadsDir = path.join(docsDir, 'assets', 'uploads');
      const siteUploadsDir = path.join(mkdocsRoot, 'site', 'assets', 'uploads');

      if (pathname === '/api/notes/images') {
        if (req.method === 'GET') {
          await fs.mkdir(uploadsDir, { recursive: true });
          const files = await fs.readdir(uploadsDir, { withFileTypes: true });
          const images = [];
          for (const f of files) {
            if (!f.isFile() || !validateImageName(f.name)) continue;
            const st = await fs.stat(path.join(uploadsDir, f.name)).catch(() => null);
            if (!st) continue;
            images.push({
              name: f.name,
              url: `/assets/uploads/${f.name}`,
              size: st.size,
              updatedAt: st.mtime.toISOString(),
              source: 'server',
            });
          }
          images.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          return sendJson(res, 200, { ok: true, images });
        }

        if (req.method === 'POST') {
          if (!isAuthorized(req)) return sendJson(res, 401, { error: '同步口令无效或缺失' });
          const body = await readJsonBody(req, MAX_IMAGE_JSON_BYTES);
          const parsed = parseImageDataUrl(body?.dataUrl);
          if (!parsed) {
            return sendJson(res, 400, { error: '无效的图片格式或超过 4MB 大小上限（支持 PNG/JPG/WebP/GIF）' });
          }
          const rawBase = String(body?.filename || 'shot')
            .replace(/\.[^.]+$/, '')
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 36) || 'img';
          const stamp = Date.now().toString(36);
          const finalName = `${rawBase}-${stamp}.${parsed.ext}`;

          await fs.mkdir(uploadsDir, { recursive: true });
          await fs.writeFile(path.join(uploadsDir, finalName), parsed.buffer);

          // Mirror immediately into built site/assets/uploads if present
          const siteExists = await fs
            .stat(path.join(mkdocsRoot, 'site'))
            .then((s) => s.isDirectory())
            .catch(() => false);
          if (siteExists) {
            await fs.mkdir(siteUploadsDir, { recursive: true });
            await fs.writeFile(path.join(siteUploadsDir, finalName), parsed.buffer).catch(() => {});
          }

          return sendJson(res, 200, {
            ok: true,
            image: {
              name: finalName,
              url: `/assets/uploads/${finalName}`,
              size: parsed.buffer.length,
              updatedAt: new Date().toISOString(),
              source: 'server',
            },
          });
        }
        return sendJson(res, 405, { error: 'Method Not Allowed' });
      }

      if (pathname.startsWith('/api/notes/images/') && req.method === 'DELETE') {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: '同步口令无效或缺失' });
        const imgName = decodeURIComponent(pathname.slice('/api/notes/images/'.length));
        if (!validateImageName(imgName)) return sendJson(res, 400, { error: '非法图片文件名' });
        await fs.unlink(path.join(uploadsDir, imgName)).catch(() => {});
        await fs.unlink(path.join(siteUploadsDir, imgName)).catch(() => {});
        return sendJson(res, 200, { ok: true, name: imgName });
      }

      if (req.method === 'GET' && pathname === '/api/notes') {
        const notes = await listNotesFromDisk(cs2DocsDir, cache);
        return sendJson(res, 200, { ok: true, notes });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/notes/strat/')) {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: '同步口令无效或缺失' });
        const stratId = decodeURIComponent(pathname.slice('/api/notes/strat/'.length));
        if (!validateStratId(stratId)) return sendJson(res, 400, { error: '无效的战术 ID' });
        const body = await readJsonBody(req, MAX_STRAT_BYTES);
        if (!body || !Array.isArray(body.actors)) return sendJson(res, 400, { error: '战术 JSON 缺少 actors 字段' });
        const stratsDir = path.join(docsDir, 'assets', 'strats');
        await fs.mkdir(stratsDir, { recursive: true });
        await replaceDocument(path.join(stratsDir, `${stratId}.strat.json`), JSON.stringify(body, null, 2));
        return sendJson(res, 200, { ok: true, id: stratId });
      }

      const visibilityMatch = pathname.match(/^\/api\/notes\/([^/]+)\/visibility$/);
      if (visibilityMatch) {
        if (req.method !== 'PATCH' && req.method !== 'POST') {
          return sendJson(res, 405, { error: 'Method Not Allowed' });
        }
        if (!isAuthorized(req)) return sendJson(res, 401, { error: '同步口令无效或缺失' });
        const visSlug = decodeURIComponent(visibilityMatch[1]);
        if (!validateSlug(visSlug)) {
          return sendJson(res, 400, { error: '禁止修改核心系统页面或非法文件名' });
        }
        const body = await readJsonBody(req);
        release = await acquireWriter();
        if (typeof body?.hidden !== 'boolean') {
          return sendJson(res, 400, { error: '缺少布尔字段 hidden' });
        }
        const filePath = path.join(cs2DocsDir, `${visSlug}.md`);
        const existing = await fs.readFile(filePath, 'utf8').catch(() => null);
        if (existing === null) {
          return sendJson(res, 404, { error: '笔记不存在' });
        }
        const nextContent = setFrontmatterHidden(existing, body.hidden);
        await replaceDocument(filePath, nextContent);
        const meta = parseFrontmatterMeta(nextContent, visSlug);
        try {
          const curYml = await fs.readFile(mkdocsYmlPath, 'utf8');
          const nextYml = body.hidden
            ? removeNavEntry(curYml, visSlug)
            : upsertNavEntry(curYml, visSlug, meta.title);
          if (nextYml !== curYml) await fs.writeFile(mkdocsYmlPath, nextYml, 'utf8');
        } catch (err) {
          console.error('[notes-sync] mkdocs.yml visibility update warning:', err.message);
        }
        await syncManifestAndRaw(docsDir, cs2DocsDir, cache);
        const buildRes = await queueMkdocsBuild();
        if (buildRes.error) return sendJson(res, 503, { error: '笔记变更已写入，站点构建失败，当前仍显示上一版。请重试同步。' });
        return sendJson(res, 200, {
          ok: true,
          slug: visSlug,
          hidden: body.hidden,
          url: body.hidden ? null : `/cs2/${visSlug}/`,
          rebuilt: buildRes.rebuilt,
        });
      }

      const noteMatch = pathname.match(/^\/api\/notes\/([^/]+)$/);
      if (!noteMatch) {
        return sendJson(res, 404, { error: 'Not Found' });
      }
      const slug = decodeURIComponent(noteMatch[1]);

      if (req.method === 'GET') {
        if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) return sendJson(res, 400, { error: '非法路径名' });
        const filePath = path.join(cs2DocsDir, `${slug}.md`);
        const content = await fs.readFile(filePath, 'utf8').catch(() => null);
        if (content === null) return sendJson(res, 404, { error: '笔记不存在' });
        const meta = parseFrontmatterMeta(content, slug);
        return sendJson(res, 200, { ok: true, note: { slug, ...meta, content, url: `cs2/${slug}/` } });
      }

      if (req.method === 'PUT') {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: '同步口令无效或缺失' });
        if (!validateSlug(slug)) return sendJson(res, 400, { error: '文件名仅允许小写字母、数字和连字符，且不能覆盖系统页面' });
        const body = await readJsonBody(req);
        release = await acquireWriter();
        if (!body || typeof body.content !== 'string') return sendJson(res, 400, { error: '缺少 Markdown 正文' });

        const finalContent =
          typeof body.hidden === 'boolean'
            ? setFrontmatterHidden(body.content, body.hidden)
            : body.content;

        await fs.mkdir(cs2DocsDir, { recursive: true });
        await replaceDocument(path.join(cs2DocsDir, `${slug}.md`), finalContent);

        const meta = parseFrontmatterMeta(finalContent, slug);
        const finalTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : meta.title;
        try {
          const curYml = await fs.readFile(mkdocsYmlPath, 'utf8');
          const nextYml = meta.hidden
            ? removeNavEntry(curYml, slug)
            : upsertNavEntry(curYml, slug, finalTitle);
          if (nextYml !== curYml) await fs.writeFile(mkdocsYmlPath, nextYml, 'utf8');
        } catch (err) {
          console.error('[notes-sync] mkdocs.yml nav update warning:', err.message);
        }

        await syncManifestAndRaw(docsDir, cs2DocsDir, cache);
        const buildRes = await queueMkdocsBuild();
        if (buildRes.error) return sendJson(res, 503, { error: '笔记变更已写入，站点构建失败，当前仍显示上一版。请重试同步。' });
        return sendJson(res, 200, {
          ok: true,
          slug,
          hidden: meta.hidden,
          url: meta.hidden ? null : `/cs2/${slug}/`,
          rebuilt: buildRes.rebuilt,
        });
      }

      if (req.method === 'DELETE') {
        if (!isAuthorized(req)) return sendJson(res, 401, { error: '同步口令无效或缺失' });
        if (!validateSlug(slug)) return sendJson(res, 400, { error: '禁止删除核心系统页面或非法文件名' });

        release = await acquireWriter();
        await fs.unlink(path.join(cs2DocsDir, `${slug}.md`)).catch(err => {
          if (err.code !== 'ENOENT') throw err;
        });
        try {
          const curYml = await fs.readFile(mkdocsYmlPath, 'utf8');
          const nextYml = removeNavEntry(curYml, slug);
          if (nextYml !== curYml) await fs.writeFile(mkdocsYmlPath, nextYml, 'utf8');
        } catch {
          // ignore
        }

        await syncManifestAndRaw(docsDir, cs2DocsDir, cache);
        const buildRes = await queueMkdocsBuild();
        if (buildRes.error) return sendJson(res, 503, { error: '笔记变更已写入，站点构建失败，当前仍显示上一版。请重试同步。' });
        return sendJson(res, 200, { ok: true, slug, rebuilt: buildRes.rebuilt });
      }

      return sendJson(res, 405, { error: 'Method Not Allowed' });
    } catch (err) {
      const status = err?.status || 500;
      return sendJson(res, status, { error: err?.message || 'Internal Server Error' });
    } finally {
      release?.();
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '127.0.0.1';
  const server = createNotesSyncServer();
  server.listen(port, host, () => {
    console.log(`[notes-sync] CS2 Markdown Sync Server listening on http://${host}:${port}`);
  });
}
