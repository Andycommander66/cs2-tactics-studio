import { CS_MAPS } from '../data/maps';
import LZString from 'lz-string';
import type { ReplayDemo } from '../types/replay';
import type { StratDocument } from '../types/strat';

export async function readGzipJson<T>(buffer: ArrayBuffer): Promise<T> {
  // Static hosts may already decode files served with Content-Encoding: gzip.
  const header = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (header[0] !== 0x1f || header[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(buffer)) as T;
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([buffer]).stream().pipeThrough(ds);
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  }
  throw new Error('当前浏览器不支持 Gzip 流解压');
}

export function validateReplay(value: unknown): ReplayDemo {
  const demo = value as ReplayDemo;
  if (!demo?.meta || !Object.hasOwn(CS_MAPS, demo.meta.map) || !Array.isArray(demo.meta.players) ||
    !Number.isFinite(demo.meta.tickRate) || demo.meta.tickRate <= 0 || typeof demo.id !== 'string' ||
    !Array.isArray(demo.rounds) || !demo.rounds.length || !demo.rounds.every(r =>
      r && Array.isArray(r.frames) && Array.isArray(r.events) && Array.isArray(r.score) && r.economy)) {
    throw new Error('复盘数据不完整，请检查地图、回合、选手和时间信息。');
  }
  return demo;
}

export async function fetchDemoAsset(url: string): Promise<ReplayDemo> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`加载 Demo 失败: HTTP ${res.status}`);
  if (url.endsWith('.gz')) {
    const buf = await res.arrayBuffer();
    return readGzipJson<ReplayDemo>(buf);
  }
  return (await res.json()) as ReplayDemo;
}

export async function exportDemoAsGzip(demo: ReplayDemo): Promise<Blob> {
  const json = JSON.stringify(demo);
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const stream = new Blob([json]).stream().pipeThrough(cs);
    return new Response(stream).blob();
  }
  return new Blob([json], { type: 'application/json' });
}

export function encodeStratToHash(strat: StratDocument): string {
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(strat));
  return `#s=${compressed}`;
}

export function decodeStratFromHash(hash: string): StratDocument | null {
  if (!hash || !hash.includes('s=')) return null;
  try {
    const raw = hash.replace(/^#/, '');
    const params = new URLSearchParams(raw);
    const encoded = params.get('s');
    if (!encoded) return null;
    const json = LZString.decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    const parsed = JSON.parse(json) as StratDocument;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.actors)) {
      return validateStratDocument(parsed);
    }
  } catch {
    return null;
  }
  return null;
}

export function validateDemHeader(bytes: Uint8Array): void {
  if (bytes.byteLength < 16) {
    throw new Error('Demo 文件过小或已损坏（不足 16 字节）');
  }
  const magic = String.fromCharCode(...bytes.slice(0, 8));
  if (magic.startsWith('HL2DEMO')) {
    throw new Error('检测到旧版 CS:GO Demo (HL2DEMO)，本工具仅支持 Source 2 CS2 Demo (PBDEMS2)');
  }
  if (!magic.startsWith('PBDEMS2')) {
    throw new Error(`无效的 Demo 文件头 (${JSON.stringify(magic.replace(/\0/g, ''))})，请确认文件未损坏`);
  }
}

export function validateStratDocument(doc: unknown): StratDocument {
  const parsed = doc as StratDocument | null;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.actors) ||
    !Array.isArray(parsed.phases)
  ) {
    throw new Error('战术 JSON 结构无效：必须包含 version: 1、phases 与 actors 数组');
  }
  const r = parsed.review;
  if (r && (r.version !== 1 || !Array.isArray(r.opponents) || !r.opponents.length ||
      !Array.isArray(r.opposingUtilities) || !Array.isArray(r.caveats) ||
      !Array.isArray(r.moments) || !r.moments.length || !parsed.actors.length ||
      r.moments.some(m => !m || !Number.isFinite(m.at) || typeof m.fact !== 'string' ||
        typeof m.opponent !== 'string' || m.at < 0 || m.at > parsed.duration) ||
      r.opponents.some(a => a.side === parsed.side) || parsed.actors.some(a => a.side !== parsed.side) ||
      [...parsed.actors,...r.opponents].some(a => !a.recording || !Array.isArray(a.keyframes) ||
        !a.keyframes.length || !Number.isFinite(a.recording.from)) ||
      !Array.isArray(parsed.utilities) || !Array.isArray(parsed.drawings) || !Array.isArray(parsed.lineups))) {
    throw new Error('讲解板缺少有效的双方轨迹或回合事件。');
  }
  return parsed;
}

export function parseDemWithWorker(
  file: File | ArrayBuffer,
  fileName: string,
  onProgress: (percent: number, stage: string) => void
): Promise<ReplayDemo> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('../workers/demParser.worker.ts', import.meta.url),
      { type: 'module' }
    );
    let settled = false;
    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      worker.terminate();
      cb();
    };
    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (msg.type === 'progress') {
        onProgress(msg.percent, msg.stage);
      } else if (msg.type === 'done') {
        finish(() => resolve(msg.demo as ReplayDemo));
      } else if (msg.type === 'error') {
        finish(() => reject(new Error(msg.error || 'Demo 解析失败')));
      }
    };
    worker.onerror = (err) => {
      finish(() => reject(new Error(err.message || 'Worker 执行失败')));
    };
    worker.onmessageerror = () => {
      finish(() => reject(new Error('Worker 数据传输失败')));
    };
    if (file instanceof ArrayBuffer) {
      worker.postMessage({ file, fileName }, [file]);
    } else {
      worker.postMessage({ file, fileName });
    }
  });
}
