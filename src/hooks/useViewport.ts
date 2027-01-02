import { useEffect, useState } from 'react';

export interface ViewportInfo {
  width: number;
  height: number;
  isPhone: boolean;
  isCompact: boolean;
  isTabletOrSmaller: boolean;
  isCoarsePointer: boolean;
}

function readViewport(): ViewportInfo {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const height = typeof window !== 'undefined' ? window.innerHeight : 800;
  const isCoarsePointer =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return {
    width,
    height,
    isPhone: width < 640,
    isCompact: width < 768,
    isTabletOrSmaller: width < 1024,
    isCoarsePointer,
  };
}

export function useViewport(): ViewportInfo {
  const [vp, setVp] = useState<ViewportInfo>(readViewport);

  useEffect(() => {
    const onResize = () => setVp(readViewport());
    window.addEventListener('resize', onResize);
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mq?.addEventListener?.('change', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      mq?.removeEventListener?.('change', onResize);
    };
  }, []);

  return vp;
}
