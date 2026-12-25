/**
 * Drawings from the art code as plain canvases, placed in stage percentages. Canvases move smoothly
 * on an iPhone where a big live SVG would be redrawn every frame.
 *
 * @author Krish Kowli
 */
import { useEffect, useRef, useState } from 'react';
import type { Rect } from '../art/types';
import type { Art } from '../game/portraits';
import { rasterizeSvg } from '../game/rasterize';

export interface Raster {
  box: Rect;
  image: HTMLCanvasElement;
}

/** Device pixels per stage pixel, capped at 2x. */
const artScale = (): number => (Math.min(560, window.innerWidth) / 900) * Math.min(2, window.devicePixelRatio || 1);

/** Draw a whole scene's pictures. Null until every one is ready, so nothing pops in on its own. */
export function useRasters<K extends string>(arts: Record<K, Art>): Record<K, Raster> | null {
  const [ready, setReady] = useState<{ from: Record<K, Art>; rasters: Record<K, Raster> } | null>(null);
  useEffect(() => {
    let live = true;
    const draw = async (id: K): Promise<[K, Raster]> => {
      const { box, svg } = arts[id];
      const w = Math.ceil(box.w * artScale());
      return [id, { box, image: await rasterizeSvg(svg(w), w, (w * box.h) / box.w) }];
    };
    void Promise.all((Object.keys(arts) as K[]).map(draw)).then((all) => {
      if (live) setReady({ from: arts, rasters: Object.fromEntries(all) as Record<K, Raster> });
    });
    return () => {
      live = false;
    };
  }, [arts]);
  return ready?.from === arts ? ready.rasters : null;
}

/** `bleed` adds a hair of width, so tiles that scroll at odd positions never show a gap. */
export function Picture({ raster, className = '', bleed = false }: { raster: Raster; className?: string; bleed?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { box, image } = raster;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
  }, [image]);
  return <canvas ref={ref} className={`picture ${className}`} style={{ left: `${box.x / 9}%`, top: `${box.y / 12}%`, width: bleed ? `calc(${box.w / 9}% + 1px)` : `${box.w / 9}%`, height: `${box.h / 12}%` }} />;
}
