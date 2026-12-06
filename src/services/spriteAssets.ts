import { useEffect, useState } from 'react';
import flankUrl from '../assets/images/tower_flank_coil_1796569554217.jpg';
import pulseUrl from '../assets/images/tower_pulse_spire_1796569554873.jpg';
import ramUrl from '../assets/images/tower_ram_dozer_1796569555603.jpg';
import blastUrl from '../assets/images/tower_blast_mortar_1796569555874.jpg';
import coreUrl from '../assets/images/frontier_bastion_core_1796571607284.jpg';
import bossUrl from '../assets/images/enemy_void_boss_1796569556098.jpg';
import sporeUrl from '../assets/images/enemy_spore_crawler_1796570333252.jpg';
import thornUrl from '../assets/images/enemy_thorn_beetle_1796570334491.jpg';
import huskUrl from '../assets/images/enemy_husk_stalker_1796570334756.jpg';
import wispUrl from '../assets/images/enemy_wisp_flyer_1796570335609.jpg';
import wardenUrl from '../assets/images/enemy_warden_scarab_1796570335452.jpg';
import hiveUrl from '../assets/images/enemy_blight_hive_1796570336071.jpg';
import terrainGroundUrl from '../assets/images/battlefield_terrain_ground_1796570055413.jpg';

export type SpriteKey =
  | 'flank'
  | 'pulse'
  | 'ram'
  | 'blast'
  | 'core'
  | 'boss'
  | 'spore'
  | 'thorn'
  | 'husk'
  | 'wisp'
  | 'warden'
  | 'hive';

const RAW_SPRITE_URLS: Record<SpriteKey, string> = {
  flank: flankUrl,
  pulse: pulseUrl,
  ram: ramUrl,
  blast: blastUrl,
  core: coreUrl,
  boss: bossUrl,
  spore: sporeUrl,
  thorn: thornUrl,
  husk: huskUrl,
  wisp: wispUrl,
  warden: wardenUrl,
  hive: hiveUrl,
};

interface ProcessedSprite {
  canvas: HTMLCanvasElement;
  dataUrl: string;
}

const processedCache = new Map<SpriteKey, ProcessedSprite>();
let terrainBackdropCanvas: HTMLCanvasElement | null = null;
const listeners = new Set<() => void>();
let loadingStarted = false;
let versionCounter = 0;

function notifyListeners() {
  versionCounter += 1;
  for (const cb of listeners) cb();
}

function buildTerrainBackdrop(img: HTMLImageElement): HTMLCanvasElement {
  const size = 640;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0, size, size);
    // Subtle dark tactical wash so foreground turrets, roads, and combat beams pop cleanly
    ctx.fillStyle = 'rgba(7, 11, 20, 0.32)';
    ctx.fillRect(0, 0, size, size);
  }
  return canvas;
}

function buildCutoutSprite(img: HTMLImageElement, key: SpriteKey): ProcessedSprite {
  const workSize = 256;
  const work = document.createElement('canvas');
  work.width = workSize;
  work.height = workSize;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { canvas: work, dataUrl: RAW_SPRITE_URLS[key] };
  }

  ctx.drawImage(img, 0, 0, workSize, workSize);
  const imgData = ctx.getImageData(0, 0, workSize, workSize);
  const data = imgData.data;
  const total = workSize * workSize;
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Detect whether the sprite was rendered on pure white or pure black
  const cornerIdx = [0, workSize - 1, (workSize - 1) * workSize, total - 1];
  let cornerSum = 0;
  for (const ci of cornerIdx) {
    const p = ci * 4;
    cornerSum += (data[p] + data[p + 1] + data[p + 2]) / 3;
  }
  const isWhiteBg = cornerSum / cornerIdx.length > 200;

  const isBgPixel = (idx: number, strictness: 'edge' | 'fill' | 'inner') => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    if (isWhiteBg) {
      const thresh = strictness === 'edge' ? 226 : 230;
      return r >= thresh && g >= thresh && b >= thresh;
    }
    const thresh = strictness === 'edge' ? 26 : strictness === 'inner' ? 16 : 24;
    return r <= thresh && g <= thresh && b <= thresh;
  };

  const enqueueIfBg = (x: number, y: number, strictness: 'edge' | 'fill' | 'inner') => {
    if (x < 0 || x >= workSize || y < 0 || y >= workSize) return;
    const idx = y * workSize + x;
    if (bgMask[idx]) return;
    if (isBgPixel(idx, strictness)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed flood-fill along all four outer image edges
  for (let x = 0; x < workSize; x += 1) {
    enqueueIfBg(x, 0, 'edge');
    enqueueIfBg(x, workSize - 1, 'edge');
  }
  for (let y = 0; y < workSize; y += 1) {
    enqueueIfBg(0, y, 'edge');
    enqueueIfBg(workSize - 1, y, 'edge');
  }

  // For hollow inner regions (core citadel ring or spore/husk inner leg gaps), seed safely if matching bg
  if (key === 'core' && !isWhiteBg) {
    enqueueIfBg(Math.round(workSize * 0.5), Math.round(workSize * 0.24), 'inner');
    enqueueIfBg(Math.round(workSize * 0.5), Math.round(workSize * 0.76), 'inner');
    enqueueIfBg(Math.round(workSize * 0.24), Math.round(workSize * 0.5), 'inner');
    enqueueIfBg(Math.round(workSize * 0.76), Math.round(workSize * 0.5), 'inner');
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % workSize;
    const y = (idx - x) / workSize;
    if (x > 0) enqueueIfBg(x - 1, y, 'fill');
    if (x + 1 < workSize) enqueueIfBg(x + 1, y, 'fill');
    if (y > 0) enqueueIfBg(x, y - 1, 'fill');
    if (y + 1 < workSize) enqueueIfBg(x, y + 1, 'fill');
  }

  // Apply transparency and soft edge anti-aliasing around silhouette boundary
  for (let idx = 0; idx < total; idx += 1) {
    const p = idx * 4;
    if (bgMask[idx]) {
      data[p + 3] = 0;
      continue;
    }

    const x = idx % workSize;
    const y = (idx - x) / workSize;
    const touchesBg =
      (x > 0 && bgMask[idx - 1]) ||
      (x + 1 < workSize && bgMask[idx + 1]) ||
      (y > 0 && bgMask[idx - workSize]) ||
      (y + 1 < workSize && bgMask[idx + workSize]);

    if (touchesBg) {
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      if (isWhiteBg) {
        const minC = Math.min(r, g, b);
        const sat = Math.max(r, g, b) - minC;
        if (minC > 165 && sat < 38) {
          const a = Math.max(0, Math.min(255, Math.round(((232 - minC) / 67) * 255)));
          data[p + 3] = a;
        }
      } else {
        const lum = Math.max(r, g, b);
        if (lum < 48) {
          const a = Math.max(0, Math.min(255, Math.round(((lum - 14) / 34) * 255)));
          data[p + 3] = a;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Tight crop around non-transparent pixels while keeping square 1:1 framing
  let minX = workSize;
  let minY = workSize;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < workSize; y += 1) {
    for (let x = 0; x < workSize; x += 1) {
      const a = data[(y * workSize + x) * 4 + 3];
      if (a > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { canvas: work, dataUrl: work.toDataURL('image/png') };
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const side = Math.min(workSize, Math.max(cropW, cropH) + 6);
  const out = document.createElement('canvas');
  out.width = side;
  out.height = side;
  const outCtx = out.getContext('2d');
  if (!outCtx) {
    return { canvas: work, dataUrl: work.toDataURL('image/png') };
  }
  const destX = Math.round((side - cropW) / 2);
  const destY = Math.round((side - cropH) / 2);
  outCtx.drawImage(work, minX, minY, cropW, cropH, destX, destY, cropW, cropH);

  return {
    canvas: out,
    dataUrl: out.toDataURL('image/png'),
  };
}

export function ensureSpriteAssetsLoaded(): void {
  if (loadingStarted || typeof window === 'undefined') return;
  loadingStarted = true;

  (Object.keys(RAW_SPRITE_URLS) as SpriteKey[]).forEach((key) => {
    const img = new Image();
    img.onload = () => {
      try {
        processedCache.set(key, buildCutoutSprite(img, key));
        notifyListeners();
      } catch {
        // Leave fallback SVG active if canvas extraction fails
      }
    };
    img.src = RAW_SPRITE_URLS[key];
  });

  const terrainImg = new Image();
  terrainImg.onload = () => {
    try {
      terrainBackdropCanvas = buildTerrainBackdrop(terrainImg);
      notifyListeners();
    } catch {
      // Leave procedural fallback active
    }
  };
  terrainImg.src = terrainGroundUrl;
}

export function getCutoutSpriteCanvas(key: SpriteKey): HTMLCanvasElement | null {
  ensureSpriteAssetsLoaded();
  return processedCache.get(key)?.canvas ?? null;
}

export function getCutoutSpriteUrl(key: SpriteKey): string | null {
  ensureSpriteAssetsLoaded();
  return processedCache.get(key)?.dataUrl ?? null;
}

export function getTerrainBackdropCanvas(): HTMLCanvasElement | null {
  ensureSpriteAssetsLoaded();
  return terrainBackdropCanvas;
}

export function useSpriteAssetVersion(): number {
  const [ver, setVer] = useState(versionCounter);

  useEffect(() => {
    ensureSpriteAssetsLoaded();
    const update = () => setVer(versionCounter);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);

  return ver;
}
