import type { CsMapMeta, MapRenderStyle } from '../types/map';

const imageCache = new Map<string, HTMLImageElement>();
const loadingPromises = new Map<string, Promise<HTMLImageElement | null>>();

export function loadRadarImage(url: string): Promise<HTMLImageElement | null> {
  const existing = imageCache.get(url);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  const pending = loadingPromises.get(url);
  if (pending) return pending;

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(url, img);
      loadingPromises.delete(url);
      resolve(img);
    };
    img.onerror = () => {
      loadingPromises.delete(url);
      resolve(null);
    };
    img.src = url;
  });

  loadingPromises.set(url, p);
  return p;
}

export function getCachedRadarImage(url?: string): HTMLImageElement | null {
  if (!url) return null;
  const img = imageCache.get(url);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

export function preloadMapAssets(map: CsMapMeta, onLoaded?: () => void, style?: MapRenderStyle): void {
  const urls = style ? [getRadarUrl(map, style, 'upper')] : [map.officialRadar, map.vectorRadar];
  if (style && map.hasLower) urls.push(getRadarUrl(map, style, 'lower'));
  else if (map.hasLower) {
    if (map.officialLowerRadar) urls.push(map.officialLowerRadar);
    if (map.vectorLowerRadar) urls.push(map.vectorLowerRadar);
  }
  Promise.all(urls.map(loadRadarImage)).then(() => {
    onLoaded?.();
  });
}

const iconListeners = new Set<() => void>();

export function registerAssetListener(cb: () => void): () => void {
  iconListeners.add(cb);
  return () => {
    iconListeners.delete(cb);
  };
}

export function getCachedCs2Icon(iconKey: string): HTMLImageElement | null {
  if (!iconKey) return null;
  const url = `./icons/cs2/${iconKey}.svg`;
  const img = imageCache.get(url);
  if (img && img.complete && img.naturalWidth > 0) return img;
  if (!loadingPromises.has(url)) {
    loadRadarImage(url).then((loaded) => {
      if (loaded) {
        for (const cb of iconListeners) cb();
      }
    });
  }
  return null;
}

export function getRadarUrl(
  map: CsMapMeta,
  style: MapRenderStyle,
  floor: 'upper' | 'lower'
): string {
  if (floor === 'lower' && map.hasLower) {
    return style === 'vector'
      ? map.vectorLowerRadar || map.vectorRadar
      : map.officialLowerRadar || map.officialRadar;
  }
  return style === 'vector' ? map.vectorRadar : map.officialRadar;
}
