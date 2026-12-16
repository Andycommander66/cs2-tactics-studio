import { canUseSyncApi, getStoredSyncToken } from './notesSync';

export const IMAGE_BED_STORAGE_KEY = 'cs2_tactics_image_bed_v1';

export interface ImageBedItem {
  name: string;
  url: string;
  size: number;
  updatedAt: string;
  source: 'server' | 'local';
}

function getMapAssetPrefix(): string {
  if (typeof window !== 'undefined' && window.location.pathname.includes('/apps/cs2-tactics/')) {
    return '/apps/cs2-tactics/maps/vector/';
  }
  return './maps/vector/';
}

export function getBuiltinMapGallery(): { id: string; label: string; labelEn: string; url: string }[] {
  const prefix = getMapAssetPrefix();
  return [
    { id: 'de_mirage', label: 'Mirage 极简底图', labelEn: 'Mirage Vector', url: `${prefix}de_mirage_vector.png` },
    { id: 'de_dust2', label: 'Dust II 极简底图', labelEn: 'Dust II Vector', url: `${prefix}de_dust2_vector.png` },
    { id: 'de_inferno', label: 'Inferno 极简底图', labelEn: 'Inferno Vector', url: `${prefix}de_inferno_vector.png` },
    { id: 'de_nuke', label: 'Nuke 上层底图', labelEn: 'Nuke Upper', url: `${prefix}de_nuke_vector.png` },
    { id: 'de_ancient', label: 'Ancient 极简底图', labelEn: 'Ancient Vector', url: `${prefix}de_ancient_vector.png` },
    { id: 'de_anubis', label: 'Anubis 极简底图', labelEn: 'Anubis Vector', url: `${prefix}de_anubis_vector.png` },
  ];
}

export function readLocalImages(): ImageBedItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(IMAGE_BED_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? arr.filter((x): x is ImageBedItem => Boolean(x && x.name && x.url))
      : [];
  } catch {
    return [];
  }
}

function writeLocalImages(items: ImageBedItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  let list = items.slice(0, 24);
  while (list.length > 0) {
    try {
      window.localStorage.setItem(IMAGE_BED_STORAGE_KEY, JSON.stringify(list));
      return;
    } catch {
      list = list.slice(0, -1);
    }
  }
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDim = 1440
): Promise<{ dataUrl: string; filename: string }> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return { dataUrl: rawUrl, filename: file.name || 'image.gif' };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawUrl, filename: file.name || 'image.png' });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const outUrl =
          file.type === 'image/png'
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', 0.86);
        resolve({
          dataUrl: outUrl.length <= rawUrl.length ? outUrl : rawUrl,
          filename: file.name || 'image.png',
        });
      } catch {
        resolve({ dataUrl: rawUrl, filename: file.name || 'image.png' });
      }
    };
    img.onerror = () => resolve({ dataUrl: rawUrl, filename: file.name || 'image.png' });
    img.src = rawUrl;
  });
}

export async function listBuiltinImages(): Promise<{ items: ImageBedItem[]; serverOnline: boolean }> {
  let serverOnline = false;
  const serverItems: ImageBedItem[] = [];
  if (await canUseSyncApi()) {
    try {
      const res = await fetch('/api/notes/images', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.images)) {
          serverOnline = true;
          for (const im of data.images) {
            serverItems.push({ ...im, source: 'server' });
          }
        }
      }
    } catch {
      // static mode fallback
    }
  }
  const locals = readLocalImages();
  const seen = new Set(serverItems.map((i) => i.name));
  const merged = [...serverItems, ...locals.filter((i) => !seen.has(i.name))];
  return { items: merged, serverOnline };
}

export async function uploadToBuiltinImageBed(file: File): Promise<ImageBedItem> {
  const { dataUrl, filename } = await compressImageFileToDataUrl(file);
  if (await canUseSyncApi()) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const token = getStoredSyncToken();
      if (token) headers['X-Notes-Token'] = token;
      const res = await fetch('/api/notes/images', {
        method: 'POST',
        headers,
        body: JSON.stringify({ filename, dataUrl }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && data.image) return { ...data.image, source: 'server' };
      } else {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || `HTTP ${res.status}`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('HTTP')) throw err;
    }
  }

  const ext = dataUrl.startsWith('data:image/png') ? 'png' : 'jpg';
  const cleanName = `${(filename || 'img').replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() || 'img'}-${Date.now().toString(36)}.${ext}`;
  const item: ImageBedItem = {
    name: cleanName,
    url: dataUrl,
    size: Math.round(dataUrl.length * 0.75),
    updatedAt: new Date().toISOString(),
    source: 'local',
  };
  writeLocalImages([item, ...readLocalImages().filter((x) => x.name !== cleanName)]);
  return item;
}

export async function deleteFromBuiltinImageBed(item: ImageBedItem): Promise<void> {
  if (item.source === 'server' && (await canUseSyncApi())) {
    const headers: Record<string, string> = {};
    const token = getStoredSyncToken();
    if (token) headers['X-Notes-Token'] = token;
    await fetch(`/api/notes/images/${encodeURIComponent(item.name)}`, {
      method: 'DELETE',
      headers,
    }).catch(() => {});
  }
  writeLocalImages(readLocalImages().filter((x) => x.name !== item.name));
}
