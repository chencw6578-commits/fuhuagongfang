import React, { useEffect, useImperativeHandle, useRef } from 'react';
import {
  canMergeUnits,
  computeFlankLinks,
  getPredictedAirPaths,
  getUnitActiveSynergies,
  GRID_SIZE,
  inBounds,
  isCoreCell,
  previewUnitReach,
} from '../game/engine';
import {
  Board,
  BossId,
  CombatBeamFx,
  CombatExplosionFx,
  CombatFloatFx,
  CombatPushFx,
  Coord,
  CoreState,
  Direction,
  EnemyKind,
  Language,
  QueuedSpawn,
  RunState,
  TerrainGrid,
  UnitInstance,
  UnitType,
  WavePhase,
} from '../game/types';
import {
  ensureSpriteAssetsLoaded,
  getCutoutSpriteCanvas,
  getTerrainBackdropCanvas,
} from '../services/spriteAssets';

export interface DragCandidate {
  unitType: UnitType;
  star: 1 | 2 | 3;
  direction: Direction;
  fromBoard?: Coord;
}

export interface BattlefieldCanvasHandle {
  emitBeatFx: (fx: {
    beams: CombatBeamFx[];
    explosions: CombatExplosionFx[];
    pushes: CombatPushFx[];
    floats: CombatFloatFx[];
    killedCoords: Coord[];
  }) => void;
  clientToGridCoord: (clientX: number, clientY: number, isTouch: boolean) => Coord | null;
}

interface BattlefieldCanvasProps {
  run: RunState;
  wavePhase: WavePhase;
  board: Board;
  terrain: TerrainGrid;
  core: CoreState;
  predictedPaths: Coord[][];
  spawnQueue: QueuedSpawn[];
  hoverCoord: Coord | null;
  dragCandidate: DragCandidate | null;
  selectedBoardCoord: Coord | null;
  inspectedCoord?: Coord | null;
  bombTargeting: boolean;
  bombHover: Coord | null;
  battleSpeed?: 1 | 2;
  language: Language;
  onCellClick: (r: number, c: number) => void;
  onBoardUnitDragStart: (coord: Coord, clientX: number, clientY: number, isTouch: boolean) => void;
  onBoardPointerMove: (r: number, c: number) => void;
  onBoardPointerLeave: () => void;
}

interface ActiveBeam extends CombatBeamFx {
  createdAt: number;
  durationMs: number;
}

interface ActiveExplosion extends CombatExplosionFx {
  createdAt: number;
  durationMs: number;
  delayMs: number;
  particlesSpawned: boolean;
}

interface ActiveFloat extends CombatFloatFx {
  createdAt: number;
  durationMs: number;
}

interface ActivePush extends CombatPushFx {
  createdAt: number;
  durationMs: number;
}

interface ActiveUnitPulse {
  createdAt: number;
  durationMs: number;
  dx: number;
  dy: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
  drag?: number;
}

interface BoardGeometry {
  size: number;
  pad: number;
  boardPx: number;
  cellSize: number;
}

const DIR_ANGLES: Record<Direction, number> = {
  up: -Math.PI / 2,
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
};

function getCellCenter(geom: BoardGeometry, r: number, c: number) {
  return {
    x: geom.pad + (c + 0.5) * geom.cellSize,
    y: geom.pad + (r + 0.5) * geom.cellSize,
  };
}

function getCellTopLeft(geom: BoardGeometry, r: number, c: number) {
  return {
    x: geom.pad + c * geom.cellSize,
    y: geom.pad + r * geom.cellSize,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawChassis(
  ctx: CanvasRenderingContext2D,
  geom: BoardGeometry,
  terrain: TerrainGrid,
  board: Board,
  core: CoreState,
  stage: number,
  timeSec: number
) {
  const { size, pad, boardPx, cellSize } = geom;

  // Dark carved canyon stone/alloy outer frame
  const hullGrad = ctx.createLinearGradient(0, 0, 0, size);
  hullGrad.addColorStop(0, '#141B26');
  hullGrad.addColorStop(1, '#090D15');
  ctx.fillStyle = hullGrad;
  roundRectPath(ctx, 0, 0, size, size, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.65)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 1, 1, size - 2, size - 2, 15);
  ctx.stroke();

  // Clip continuous battlefield terrain inside rounded arena
  ctx.save();
  roundRectPath(ctx, pad - 4, pad - 4, boardPx + 8, boardPx + 8, 12);
  ctx.clip();

  const terrainBg = getTerrainBackdropCanvas();
  if (terrainBg) {
    ctx.drawImage(terrainBg, pad - 4, pad - 4, boardPx + 8, boardPx + 8);
  } else {
    const baseGrad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.45,
      boardPx * 0.08,
      size * 0.5,
      size * 0.5,
      boardPx * 0.72
    );
    baseGrad.addColorStop(0, '#1C2826');
    baseGrad.addColorStop(0.55, '#131B22');
    baseGrad.addColorStop(1, '#0B1018');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(pad - 4, pad - 4, boardPx + 8, boardPx + 8);
  }

  // Subtle stage-biome atmospheric tint (zero checkerboard!)
  const biomeTint =
    stage % 4 === 2
      ? 'rgba(14, 38, 62, 0.26)'
      : stage % 4 === 3
      ? 'rgba(54, 22, 18, 0.24)'
      : stage % 4 === 0
      ? 'rgba(42, 18, 56, 0.26)'
      : 'rgba(12, 22, 28, 0.16)';
  ctx.fillStyle = biomeTint;
  ctx.fillRect(pad - 4, pad - 4, boardPx + 8, boardPx + 8);

  // Soft perimeter canyon cliff vignette shadow
  const vig = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    boardPx * 0.28,
    size * 0.5,
    size * 0.5,
    boardPx * 0.68
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(4, 7, 13, 0.62)');
  ctx.fillStyle = vig;
  ctx.fillRect(pad - 4, pad - 4, boardPx + 8, boardPx + 8);

  // Natural sunken earth & subtle cobblestone courtyard mound under the central Castle Keep
  const corePt = getCellCenter(geom, core.r, core.c);
  ctx.save();
  ctx.translate(corePt.x, corePt.y);
  const apronGrad = ctx.createRadialGradient(0, 0, cellSize * 0.14, 0, 0, cellSize * 0.84);
  apronGrad.addColorStop(0, 'rgba(28, 30, 22, 0.72)');
  apronGrad.addColorStop(0.58, 'rgba(34, 38, 28, 0.44)');
  apronGrad.addColorStop(1, 'rgba(24, 28, 20, 0)');
  ctx.fillStyle = apronGrad;
  ctx.beginPath();
  ctx.arc(0, 0, cellSize * 0.84, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(134, 130, 114, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, cellSize * 0.06, cellSize * 0.56, cellSize * 0.48, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Organic ground blending under rocks, rifts, and special terrain props
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const { x, y } = getCellTopLeft(geom, r, c);
      const cx = x + cellSize / 2;
      const cy = y + cellSize / 2;
      const cell = board[r]?.[c];
      const tType = terrain[r]?.[c];

      // Subtle earth scree under rocks & void craters under rifts
      if (cell?.faction === 'rock') {
        const scree = ctx.createRadialGradient(cx, cy, cellSize * 0.1, cx, cy, cellSize * 0.64);
        scree.addColorStop(0, 'rgba(15, 23, 42, 0.72)');
        scree.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = scree;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.64, 0, Math.PI * 2);
        ctx.fill();
      } else if (cell?.faction === 'rift') {
        const crater = ctx.createRadialGradient(cx, cy, cellSize * 0.08, cx, cy, cellSize * 0.74);
        crater.addColorStop(0, 'rgba(10, 8, 7, 0.72)');
        crater.addColorStop(0.55, 'rgba(68, 28, 14, 0.24)');
        crater.addColorStop(1, 'rgba(18, 14, 12, 0)');
        ctx.fillStyle = crater;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 0.74, 0, Math.PI * 2);
        ctx.fill();
      }

      if (tType === 'power_pad') {
        // Carved Stone Runic Power Dais embedded in earth
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 3.4 + r + c);
        ctx.save();
        ctx.translate(cx, cy);
        const rad = cellSize * 0.37;
        ctx.fillStyle = '#293241';
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = `rgba(14, 165, 233, ${0.22 + pulse * 0.14})`;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.7 + pulse * 0.25})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inked glowing rune chevrons
        ctx.strokeStyle = '#BAE6FD';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const oy of [-rad * 0.12, rad * 0.16]) {
          ctx.beginPath();
          ctx.moveTo(-rad * 0.3, oy + rad * 0.14);
          ctx.lineTo(0, oy - rad * 0.13);
          ctx.lineTo(rad * 0.3, oy + rad * 0.14);
          ctx.stroke();
        }
        ctx.restore();
      } else if (tType === 'gold_vein') {
        // Inked Gold Crystal Ore Outcrop embedded in cracked earth
        const shimmer = 0.6 + 0.4 * Math.sin(timeSec * 2.8 + r * 1.7 + c);
        ctx.save();
        ctx.translate(cx, cy);
        const s = cellSize * 0.35;
        const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, s * 1.2);
        glow.addColorStop(0, `rgba(251, 191, 36, ${0.3 + shimmer * 0.14})`);
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.2, 0, Math.PI * 2);
        ctx.fill();

        // Inked dark earth crater base
        ctx.fillStyle = '#29211B';
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, s * 0.25, s * 0.76, s * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const shards = [
          { dx: -s * 0.34, dy: s * 0.08, w: s * 0.28, h: s * 0.6, rot: -0.32, c1: '#F59E0B', c2: '#FEF08A' },
          { dx: s * 0.34, dy: s * 0.1, w: s * 0.26, h: s * 0.54, rot: 0.35, c1: '#D97706', c2: '#FDE047' },
          { dx: 0, dy: -s * 0.05, w: s * 0.34, h: s * 0.85, rot: 0.04, c1: '#FBBF24', c2: '#FEF9C3' },
        ];
        for (const sh of shards) {
          ctx.save();
          ctx.translate(sh.dx, sh.dy);
          ctx.rotate(sh.rot);
          ctx.beginPath();
          ctx.moveTo(0, -sh.h * 0.62);
          ctx.lineTo(sh.w * 0.55, -sh.h * 0.1);
          ctx.lineTo(sh.w * 0.42, sh.h * 0.42);
          ctx.lineTo(-sh.w * 0.42, sh.h * 0.42);
          ctx.lineTo(-sh.w * 0.55, -sh.h * 0.1);
          ctx.closePath();
          ctx.fillStyle = sh.c1;
          ctx.fill();
          ctx.strokeStyle = '#1C1008';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -sh.h * 0.56);
          ctx.lineTo(sh.w * 0.32, -sh.h * 0.1);
          ctx.lineTo(0, sh.h * 0.28);
          ctx.closePath();
          ctx.fillStyle = sh.c2;
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else if (tType === 'repair') {
        // Inked Stone Field Med-Shrine Pad
        const pulse = 0.6 + 0.4 * Math.sin(timeSec * 2.5 + r + c);
        ctx.save();
        ctx.translate(cx, cy);
        const s = cellSize * 0.33;
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#090D14';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, s * 1.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = `rgba(16, 185, 129, ${0.22 + pulse * 0.1})`;
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.7 + pulse * 0.25})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#6EE7B7';
        ctx.strokeStyle = '#064E3B';
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, -s * 0.17, -s * 0.54, s * 0.34, s * 1.08, 2);
        ctx.fill();
        ctx.stroke();
        roundRectPath(ctx, -s * 0.54, -s * 0.17, s * 1.08, s * 0.34, 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (tType === 'barrier') {
        // Mire Slow Field: Viscous bubbling cryo-sludge pool
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 2.4 + r + c);
        ctx.save();
        ctx.translate(cx, cy);
        const rad = cellSize * 0.38;
        ctx.fillStyle = 'rgba(23, 37, 84, 0.7)';
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.5 + pulse * 0.25})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-rad * 0.72, -rad * 0.18);
        ctx.quadraticCurveTo(-rad * 0.88, -rad * 0.8, -rad * 0.15, -rad * 0.72);
        ctx.quadraticCurveTo(rad * 0.65, -rad * 0.85, rad * 0.78, -rad * 0.2);
        ctx.quadraticCurveTo(rad * 0.85, rad * 0.65, rad * 0.18, rad * 0.75);
        ctx.quadraticCurveTo(-rad * 0.68, rad * 0.82, -rad * 0.72, -rad * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
        ctx.beginPath();
        ctx.ellipse(-rad * 0.15, -rad * 0.12, rad * 0.32, rad * 0.18, 0.4, 0, Math.PI * 2);
        ctx.fill();

        const b1 = 0.6 + 0.4 * Math.sin(timeSec * 4 + r);
        const b2 = 0.6 + 0.4 * Math.cos(timeSec * 3.5 + c);
        ctx.fillStyle = '#A5F3FC';
        ctx.beginPath();
        ctx.arc(rad * 0.25, rad * 0.18, rad * 0.11 * b1, 0, Math.PI * 2);
        ctx.arc(-rad * 0.28, -rad * 0.24, rad * 0.09 * b2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (tType === 'volatile_barrel') {
        // 3D Top-Down Pressurized Fuel Drum on cleared earth
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5 + r + c);
        ctx.save();
        ctx.translate(cx, cy);
        const rad = cellSize * 0.3;

        ctx.fillStyle = `rgba(234, 88, 12, ${0.22 + pulse * 0.14})`;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 1.24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
        ctx.beginPath();
        ctx.ellipse(2, rad * 0.22, rad * 0.82, rad * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();

        const drumGrad = ctx.createLinearGradient(-rad, -rad, rad, rad);
        drumGrad.addColorStop(0, '#EA580C');
        drumGrad.addColorStop(0.5, '#C2410C');
        drumGrad.addColorStop(1, '#7C2D12');
        ctx.fillStyle = drumGrad;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FED7AA';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([rad * 0.34, rad * 0.24]);
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = pulse > 0.5 ? '#FEF08A' : '#FB923C';
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      } else if (tType === 'overclock_rune') {
        // Spinning Purple Chrono-Turbine Seal etched on ground
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.2 + r + c);
        ctx.save();
        ctx.translate(cx, cy);
        const rad = cellSize * 0.34;

        ctx.fillStyle = `rgba(168, 85, 247, ${0.2 + pulse * 0.1})`;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate(timeSec * 1.1);
        ctx.strokeStyle = `rgba(192, 132, 252, ${0.75 + pulse * 0.22})`;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([rad * 0.42, rad * 0.26]);
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.88, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#F3E8FF';
        for (let k = 0; k < 4; k += 1) {
          const a = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * rad * 0.88, Math.sin(a) * rad * 0.88, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        ctx.fillStyle = '#E9D5FF';
        ctx.beginPath();
        ctx.moveTo(rad * 0.12, -rad * 0.42);
        ctx.lineTo(-rad * 0.28, rad * 0.04);
        ctx.lineTo(0, rad * 0.04);
        ctx.lineTo(-rad * 0.14, rad * 0.44);
        ctx.lineTo(rad * 0.28, -rad * 0.04);
        ctx.lineTo(0, -rad * 0.04);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  ctx.restore();

  // Inner canyon rim border highlight
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, pad - 4, pad - 4, boardPx + 8, boardPx + 8, 12);
  ctx.stroke();
}

function roadCoordHash(r: number, c: number, salt: number): number {
  const x = Math.sin((r + 11.3) * 127.1 + (c + 7.7) * 311.7 + salt * 74.7) * 43758.5453123;
  return x - Math.floor(x);
}

function getOrganicRoadCellOffset(
  geom: BoardGeometry,
  ri: number,
  ci: number
): { ox: number; oy: number } {
  const amp = geom.cellSize * 0.19;
  const waveX = Math.sin(ri * 1.45 + ci * 0.85) * 0.58 + (roadCoordHash(ri, ci, 1) - 0.5) * 0.84;
  const waveY = Math.cos(ci * 1.38 - ri * 0.92) * 0.58 + (roadCoordHash(ri, ci, 2) - 0.5) * 0.84;
  return { ox: waveX * amp, oy: waveY * amp };
}

function getOrganicRoadPoint(
  geom: BoardGeometry,
  r: number,
  c: number,
  isEndpoint: boolean
): { x: number; y: number } {
  const base = getCellCenter(geom, r, c);
  if (isEndpoint) return base;
  const r0 = Math.floor(r);
  const c0 = Math.floor(c);
  const fr = r - r0;
  const fc = c - c0;
  if (fr === 0 && fc === 0) {
    const o = getOrganicRoadCellOffset(geom, r0, c0);
    return { x: base.x + o.ox, y: base.y + o.oy };
  }
  const o00 = getOrganicRoadCellOffset(geom, r0, c0);
  const o10 = getOrganicRoadCellOffset(geom, r0 + 1, c0);
  const o01 = getOrganicRoadCellOffset(geom, r0, c0 + 1);
  const o11 = getOrganicRoadCellOffset(geom, r0 + 1, c0 + 1);
  const ox =
    (o00.ox * (1 - fr) + o10.ox * fr) * (1 - fc) + (o01.ox * (1 - fr) + o11.ox * fr) * fc;
  const oy =
    (o00.oy * (1 - fr) + o10.oy * fr) * (1 - fc) + (o01.oy * (1 - fr) + o11.oy * fr) * fc;
  return { x: base.x + ox, y: base.y + oy };
}

function evalCatmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function evalCatmullRomDeriv(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  return (
    0.5 *
    (-p0 +
      p2 +
      2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t +
      3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t2)
  );
}

function sampleWindingRoadPoints(
  geom: BoardGeometry,
  path: Coord[],
  subdivisionsPerSegment = 10
): { x: number; y: number; ang: number }[] {
  const out: { x: number; y: number; ang: number }[] = [];
  if (path.length < 2) return out;
  const pts = path.map((pt, idx) =>
    getOrganicRoadPoint(geom, pt.r, pt.c, idx === 0 || idx === path.length - 1)
  );

  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const startStep = i === 0 ? 0 : 1;
    for (let s = startStep; s <= subdivisionsPerSegment; s += 1) {
      const t = s / subdivisionsPerSegment;
      const x = evalCatmullRom(p0.x, p1.x, p2.x, p3.x, t);
      const y = evalCatmullRom(p0.y, p1.y, p2.y, p3.y, t);
      const dx = evalCatmullRomDeriv(p0.x, p1.x, p2.x, p3.x, t);
      const dy = evalCatmullRomDeriv(p0.y, p1.y, p2.y, p3.y, t);
      const ang =
        Math.hypot(dx, dy) > 0.001
          ? Math.atan2(dy, dx)
          : Math.atan2(p2.y - p1.y, p2.x - p1.x);
      out.push({ x, y, ang });
    }
  }
  return out;
}

function resamplePolylineBySpacing(
  pts: { x: number; y: number; ang: number }[],
  spacing: number
): { x: number; y: number; ang: number; dist: number }[] {
  if (pts.length === 0) return [];
  const res: { x: number; y: number; ang: number; dist: number }[] = [
    { x: pts[0].x, y: pts[0].y, ang: pts[0].ang, dist: 0 },
  ];
  let accum = 0;
  let nextTarget = spacing;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 0.001) continue;
    while (accum + segLen >= nextTarget) {
      const f = (nextTarget - accum) / segLen;
      res.push({
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        ang: Math.atan2(b.y - a.y, b.x - a.x),
        dist: nextTarget,
      });
      nextTarget += spacing;
    }
    accum += segLen;
  }
  return res;
}

function traceWindingRoadPath(
  ctx: CanvasRenderingContext2D,
  geom: BoardGeometry,
  path: Coord[]
) {
  const pts = sampleWindingRoadPoints(geom, path, 9);
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

let cachedPaintedRoad: {
  key: string;
  canvas: HTMLCanvasElement;
} | null = null;

function getPaintedRoadLayer(geom: BoardGeometry, paths: Coord[][]): HTMLCanvasElement {
  const sig = `buried_stone_fence_v4|${Math.round(geom.size)}|${paths
    .map((p) => p.map((c) => `${c.r},${c.c}`).join(';'))
    .join('/')}`;
  if (cachedPaintedRoad && cachedPaintedRoad.key === sig) {
    return cachedPaintedRoad.canvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(geom.size));
  canvas.height = Math.max(1, Math.round(geom.size));
  const rctx = canvas.getContext('2d');
  if (!rctx || paths.length === 0) {
    cachedPaintedRoad = { key: sig, canvas };
    return canvas;
  }

  const cell = geom.cellSize;
  rctx.save();
  rctx.lineCap = 'round';
  rctx.lineJoin = 'round';

  const hash = (seed: number) => {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  };

  // Layer 1: Soft translucent sunken earth path washes so terrain texture stays visible underneath
  rctx.strokeStyle = 'rgba(16, 20, 14, 0.26)';
  rctx.lineWidth = cell * 0.72;
  for (const path of paths) {
    if (path.length < 2) continue;
    traceWindingRoadPath(rctx, geom, path);
    rctx.stroke();
  }

  rctx.strokeStyle = 'rgba(34, 32, 23, 0.34)';
  rctx.lineWidth = cell * 0.5;
  for (const path of paths) {
    if (path.length < 2) continue;
    traceWindingRoadPath(rctx, geom, path);
    rctx.stroke();
  }

  rctx.strokeStyle = 'rgba(54, 48, 35, 0.22)';
  rctx.lineWidth = cell * 0.28;
  for (const path of paths) {
    if (path.length < 2) continue;
    traceWindingRoadPath(rctx, geom, path);
    rctx.stroke();
  }

  // Helper to paint a weathered flat stone partially embedded in soil
  const drawEmbeddedStone = (
    cx: number,
    cy: number,
    w: number,
    h: number,
    ang: number,
    seed: number
  ) => {
    const palette = [
      'rgba(66, 67, 58, 0.8)',
      'rgba(56, 59, 53, 0.82)',
      'rgba(74, 70, 59, 0.76)',
      'rgba(50, 54, 49, 0.82)',
      'rgba(62, 61, 52, 0.78)',
    ];
    const baseFill = palette[Math.floor(hash(seed + 1) * palette.length)];

    const hw = w * 0.5;
    const hh = h * 0.5;
    const j = (k: number, scale: number) => (hash(seed + k) - 0.5) * scale;
    const poly = [
      { x: -hw * (0.7 + j(2, 0.26)), y: -hh * (0.85 + j(3, 0.22)) },
      { x: hw * (0.12 + j(4, 0.22)), y: -hh * (0.95 + j(5, 0.2)) },
      { x: hw * (0.84 + j(6, 0.22)), y: -hh * (0.7 + j(7, 0.26)) },
      { x: hw * (0.92 + j(8, 0.2)), y: hh * (0.65 + j(9, 0.28)) },
      { x: -hw * (0.06 + j(10, 0.24)), y: hh * (0.92 + j(11, 0.2)) },
      { x: -hw * (0.86 + j(12, 0.22)), y: hh * (0.7 + j(13, 0.24)) },
    ];

    rctx.save();
    rctx.translate(cx, cy);
    rctx.rotate(ang);

    // Damp soil sink depression rim around the buried stone edge
    rctx.beginPath();
    poly.forEach((p, idx) =>
      idx === 0 ? rctx.moveTo(p.x * 1.1, p.y * 1.1) : rctx.lineTo(p.x * 1.1, p.y * 1.1)
    );
    rctx.closePath();
    rctx.fillStyle = 'rgba(18, 19, 14, 0.34)';
    rctx.fill();

    // Stone exposed top surface
    rctx.beginPath();
    poly.forEach((p, idx) => (idx === 0 ? rctx.moveTo(p.x, p.y) : rctx.lineTo(p.x, p.y)));
    rctx.closePath();
    rctx.fillStyle = baseFill;
    rctx.fill();

    // Subtle mossy / dusty weathering spot on stone face
    if (hash(seed + 21) > 0.32) {
      rctx.fillStyle =
        hash(seed + 22) > 0.5 ? 'rgba(188, 184, 166, 0.08)' : 'rgba(22, 24, 18, 0.18)';
      rctx.beginPath();
      rctx.ellipse(
        j(23, hw * 0.55),
        j(24, hh * 0.45),
        w * (0.16 + hash(seed + 25) * 0.14),
        h * (0.11 + hash(seed + 26) * 0.12),
        j(27, 1.2),
        0,
        Math.PI * 2
      );
      rctx.fill();
    }

    // Muted top-left sunlit rim (soft, never stark)
    rctx.strokeStyle = 'rgba(198, 194, 178, 0.11)';
    rctx.lineWidth = 0.9;
    rctx.beginPath();
    rctx.moveTo(poly[5].x * 0.85, poly[5].y * 0.85);
    rctx.lineTo(poly[0].x * 0.85, poly[0].y * 0.85);
    rctx.lineTo(poly[1].x * 0.85, poly[1].y * 0.85);
    rctx.stroke();

    // Soft shaded soil-seam contour along lower-right exposed rim (avoids sticker look)
    rctx.strokeStyle = 'rgba(12, 14, 11, 0.42)';
    rctx.lineWidth = 1.05;
    rctx.beginPath();
    rctx.moveTo(poly[2].x, poly[2].y);
    rctx.lineTo(poly[3].x, poly[3].y);
    rctx.lineTo(poly[4].x, poly[4].y);
    rctx.lineTo(poly[5].x, poly[5].y);
    rctx.stroke();

    // Faint hairline stone fracture
    if (hash(seed + 31) > 0.72) {
      rctx.strokeStyle = 'rgba(16, 18, 14, 0.34)';
      rctx.lineWidth = 0.75;
      rctx.beginPath();
      rctx.moveTo(-hw * 0.4, j(32, hh * 0.5));
      rctx.lineTo(j(33, hw * 0.25), j(34, hh * 0.3));
      rctx.lineTo(hw * 0.38, j(35, hh * 0.5));
      rctx.stroke();
    }

    rctx.restore();
  };

  // Layer 2: Half-buried stepping flagstones with organic soil spacing
  const placedSlabs: { x: number; y: number }[] = [];
  const stepSpacing = Math.max(9, cell * 0.25);

  paths.forEach((path, pIdx) => {
    if (path.length < 2) return;
    const dense = sampleWindingRoadPoints(geom, path, 12);
    const spaced = resamplePolylineBySpacing(dense, stepSpacing);

    spaced.forEach((pt, idx) => {
      const seed = pIdx * 1307 + idx * 41;
      const nx = -Math.sin(pt.ang);
      const ny = Math.cos(pt.ang);

      // Leave occasional natural bare dirt patches (~18%) so stones feel scattered in earth
      if (hash(seed + 2) < 0.16) return;

      const isSingleCenterStone = idx % 2 === 0 || hash(seed + 3) > 0.58;
      if (isSingleCenterStone) {
        const lateral = (hash(seed + 4) - 0.5) * cell * 0.16;
        const cx = pt.x + nx * lateral;
        const cy = pt.y + ny * lateral;
        const tooClose = placedSlabs.some(
          (s) => Math.hypot(s.x - cx, s.y - cy) < cell * 0.19
        );
        if (!tooClose) {
          placedSlabs.push({ x: cx, y: cy });
          drawEmbeddedStone(
            cx,
            cy,
            cell * (0.21 + hash(seed + 5) * 0.08),
            cell * (0.25 + hash(seed + 6) * 0.09),
            pt.ang + (hash(seed + 7) - 0.5) * 0.45,
            seed + 100
          );
        }
      } else {
        for (const side of [-1, 1]) {
          if (hash(seed + side * 9) < 0.24) continue;
          const lateral =
            side * cell * (0.115 + hash(seed + side * 11) * 0.05) +
            (hash(seed + side * 13) - 0.5) * cell * 0.03;
          const tangentShift = (hash(seed + side * 17) - 0.5) * cell * 0.09;
          const cx = pt.x + nx * lateral + Math.cos(pt.ang) * tangentShift;
          const cy = pt.y + ny * lateral + Math.sin(pt.ang) * tangentShift;
          const tooClose = placedSlabs.some(
            (s) => Math.hypot(s.x - cx, s.y - cy) < cell * 0.17
          );
          if (!tooClose) {
            placedSlabs.push({ x: cx, y: cy });
            drawEmbeddedStone(
              cx,
              cy,
              cell * (0.18 + hash(seed + side * 19) * 0.07),
              cell * (0.17 + hash(seed + side * 23) * 0.07),
              pt.ang + (hash(seed + side * 29) - 0.5) * 0.55,
              seed + side * 200
            );
          }
        }
      }
    });
  });

  // Layer 3: Soil & creeping moss painted OVER stone borders so every slab looks half-buried in dirt
  paths.forEach((path, pIdx) => {
    if (path.length < 2) return;
    const dense = sampleWindingRoadPoints(geom, path, 10);
    const spaced = resamplePolylineBySpacing(dense, Math.max(8, cell * 0.2));

    spaced.forEach((pt, idx) => {
      const seed = pIdx * 1993 + idx * 53;
      const nx = -Math.sin(pt.ang);
      const ny = Math.cos(pt.ang);

      // Soil dust smudges encroaching across stone edges
      if (hash(seed + 5) > 0.28) {
        const off = (hash(seed + 6) - 0.5) * cell * 0.36;
        const sx = pt.x + nx * off;
        const sy = pt.y + ny * off;
        rctx.fillStyle =
          hash(seed + 7) > 0.5 ? 'rgba(32, 30, 21, 0.44)' : 'rgba(46, 42, 30, 0.32)';
        rctx.beginPath();
        rctx.ellipse(
          sx,
          sy,
          cell * (0.09 + hash(seed + 8) * 0.09),
          cell * (0.06 + hash(seed + 9) * 0.06),
          pt.ang + (hash(seed + 10) - 0.5) * 1.1,
          0,
          Math.PI * 2
        );
        rctx.fill();
      }

      // Moss & turf creeping inward over the edges of buried stones
      for (const side of [-1, 1]) {
        if (hash(seed + side * 31) > 0.35) {
          const edgeDist = cell * (0.16 + hash(seed + side * 37) * 0.14);
          const mx = pt.x + nx * side * edgeDist;
          const my = pt.y + ny * side * edgeDist;
          rctx.fillStyle =
            hash(seed + side * 41) > 0.45
              ? 'rgba(56, 74, 34, 0.42)'
              : 'rgba(40, 52, 26, 0.44)';
          rctx.beginPath();
          rctx.ellipse(
            mx,
            my,
            cell * (0.065 + hash(seed + side * 43) * 0.06),
            cell * (0.045 + hash(seed + side * 47) * 0.04),
            pt.ang + (hash(seed + side * 53) - 0.5) * 1.2,
            0,
            Math.PI * 2
          );
          rctx.fill();
        }
      }
    });
  });

  // Layer 4: Sparse weathered / broken wooden frontier fences along open roadside shoulders
  const allRoadPts: { x: number; y: number }[] = [];
  for (const path of paths) {
    if (path.length < 2) continue;
    const dense = sampleWindingRoadPoints(geom, path, 6);
    for (const dp of dense) allRoadPts.push({ x: dp.x, y: dp.y });
  }
  const placedFenceAnchors: { x: number; y: number }[] = [];

  const drawBrokenFenceSegment = (
    fx: number,
    fy: number,
    ang: number,
    side: number,
    seed: number
  ) => {
    const segLen = cell * (0.36 + hash(seed + 1) * 0.12);
    const halfLen = segLen * 0.5;
    const postAngles = [
      (hash(seed + 2) - 0.5) * 0.28,
      (hash(seed + 3) - 0.5) * 0.36,
      (hash(seed + 4) - 0.5) * 0.32,
    ];
    const hasMiddlePost = hash(seed + 5) > 0.35;
    const postOffsets = hasMiddlePost ? [-halfLen, 0, halfLen] : [-halfLen * 0.88, halfLen * 0.88];
    const railBroken = hash(seed + 6) > 0.42;
    const missingSecondRail = hash(seed + 7) > 0.48;

    rctx.save();
    rctx.translate(fx, fy);
    rctx.rotate(ang);

    // Soft ground shadow beneath weathered fence
    rctx.strokeStyle = 'rgba(10, 12, 8, 0.36)';
    rctx.lineWidth = Math.max(2.5, cell * 0.06);
    rctx.beginPath();
    rctx.moveTo(-halfLen, side * cell * 0.025);
    rctx.lineTo(halfLen, side * cell * 0.03);
    rctx.stroke();

    // Weathered top & bottom wooden rails (sometimes snapped or drooping at one end)
    const drawPlank = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      plankColor: string
    ) => {
      rctx.strokeStyle = '#0D0B09';
      rctx.lineWidth = Math.max(2.6, cell * 0.056);
      rctx.beginPath();
      rctx.moveTo(x0, y0);
      rctx.lineTo(x1, y1);
      rctx.stroke();

      rctx.strokeStyle = plankColor;
      rctx.lineWidth = Math.max(1.4, cell * 0.03);
      rctx.beginPath();
      rctx.moveTo(x0, y0);
      rctx.lineTo(x1, y1);
      rctx.stroke();
    };

    const yRail1 = -cell * 0.012;
    const yRail2 = cell * 0.018;
    if (railBroken) {
      // Left plank intact to middle, right plank snapped & drooping
      drawPlank(-halfLen, yRail1, 0, yRail1 + cell * 0.008, '#5C4936');
      drawPlank(cell * 0.04, yRail1 + cell * 0.014, halfLen * 0.78, yRail1 + cell * 0.05, '#4A3A2B');
    } else {
      drawPlank(-halfLen, yRail1, halfLen, yRail1 + (hash(seed + 8) - 0.5) * cell * 0.02, '#5C4936');
    }
    if (!missingSecondRail) {
      drawPlank(
        -halfLen * 0.92,
        yRail2,
        halfLen * (railBroken ? 0.65 : 0.96),
        yRail2 + (hash(seed + 9) - 0.5) * cell * 0.02,
        '#473728'
      );
    }

    // Crooked wooden fence posts + mossy tuft at base
    postOffsets.forEach((px, idx) => {
      const tilt = postAngles[idx % postAngles.length];
      const pw = Math.max(3, cell * 0.072);
      const ph = Math.max(5, cell * 0.13);
      rctx.save();
      rctx.translate(px, 0);
      rctx.rotate(tilt);

      // Post base moss dab
      rctx.fillStyle = 'rgba(62, 82, 36, 0.45)';
      rctx.beginPath();
      rctx.arc(0, ph * 0.2, pw * 0.75, 0, Math.PI * 2);
      rctx.fill();

      rctx.fillStyle = idx % 2 === 0 ? '#68523C' : '#534130';
      rctx.strokeStyle = '#0D0B09';
      rctx.lineWidth = 1.25;
      roundRectPath(rctx, -pw * 0.5, -ph * 0.55, pw, ph, 1.5);
      rctx.fill();
      rctx.stroke();

      // Lighter weathered top wood grain highlight
      rctx.fillStyle = 'rgba(214, 198, 174, 0.22)';
      rctx.beginPath();
      rctx.arc(-pw * 0.1, -ph * 0.38, pw * 0.24, 0, Math.PI * 2);
      rctx.fill();

      rctx.restore();
    });

    rctx.restore();
  };

  paths.forEach((path, pIdx) => {
    if (path.length < 4) return;
    const dense = sampleWindingRoadPoints(geom, path, 10);
    const spaced = resamplePolylineBySpacing(dense, Math.max(12, cell * 0.32));

    spaced.forEach((pt, idx) => {
      // Keep well clear of start fissure and end bastion
      if (idx < 3 || idx > spaced.length - 4) return;
      const seed = pIdx * 2311 + idx * 79;
      if (idx % 4 !== 1 || hash(seed + 11) < 0.42) return;

      const side = hash(seed + 12) > 0.5 ? 1 : -1;
      const nx = -Math.sin(pt.ang);
      const ny = Math.cos(pt.ang);
      const bankDist = cell * (0.31 + hash(seed + 13) * 0.04);
      const fx = pt.x + nx * side * bankDist;
      const fy = pt.y + ny * side * bankDist;

      // Never overlap any road lane or another fence segment
      const nearAnyRoad = allRoadPts.some(
        (rp) => Math.hypot(rp.x - fx, rp.y - fy) < cell * 0.27
      );
      if (nearAnyRoad) return;
      const nearOtherFence = placedFenceAnchors.some(
        (fa) => Math.hypot(fa.x - fx, fa.y - fy) < cell * 0.55
      );
      if (nearOtherFence) return;

      placedFenceAnchors.push({ x: fx, y: fy });
      drawBrokenFenceSegment(fx, fy, pt.ang, side, seed);
    });
  });

  rctx.restore();
  cachedPaintedRoad = { key: sig, canvas };
  return canvas;
}

function drawPredictedPaths(
  ctx: CanvasRenderingContext2D,
  geom: BoardGeometry,
  paths: Coord[][],
  _timeSec: number,
  _core: CoreState
) {
  if (paths.length === 0) return;

  // Draw pre-baked half-buried stone road & weathered roadside fences (zero lines on road)
  const roadCanvas = getPaintedRoadLayer(geom, paths);
  ctx.drawImage(roadCanvas, 0, 0, geom.size, geom.size);
}

function drawPredictedAirPaths(
  ctx: CanvasRenderingContext2D,
  geom: BoardGeometry,
  paths: Coord[][],
  timeSec: number
) {
  if (paths.length === 0) return;
  ctx.save();

  // Only subtle drifting cyan air-wisp motes gliding toward the bastion (zero lines drawn)
  paths.forEach((path, pIdx) => {
    if (path.length < 2) return;
    const pts = sampleWindingRoadPoints(geom, path, 8);
    if (pts.length >= 2) {
      for (let m = 0; m < 4; m += 1) {
        const u = ((timeSec * 0.28 + m / 4 + pIdx * 0.17) % 1) * (pts.length - 1);
        const i0 = Math.floor(u);
        const f = u - i0;
        const a = pts[i0];
        const b = pts[Math.min(pts.length - 1, i0 + 1)];
        const mx = a.x + (b.x - a.x) * f;
        const my = a.y + (b.y - a.y) * f;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(1.7, geom.cellSize * 0.038), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  ctx.restore();
}

function drawRock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellSize: number,
  r: number,
  c: number
) {
  const s = cellSize * 0.9;
  ctx.save();
  ctx.translate(cx, cy);
  const wobble = Math.sin(r * 3.7 + c * 1.9);

  // Ground cast shadow
  ctx.fillStyle = 'rgba(4, 7, 12, 0.65)';
  ctx.beginPath();
  ctx.ellipse(2.5, s * 0.15, s * 0.44, s * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main hand-painted inked cliff boulder
  ctx.beginPath();
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + wobble * 0.35;
    const rad = s * (0.37 + 0.07 * Math.sin(i * 2.5 + wobble));
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad * 0.92;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const grad = ctx.createLinearGradient(-s * 0.36, -s * 0.38, s * 0.36, s * 0.36);
  grad.addColorStop(0, '#57534E');
  grad.addColorStop(0.55, '#292524');
  grad.addColorStop(1, '#141314');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#090D14';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Secondary overlapping lower-right stone lobe
  ctx.beginPath();
  ctx.ellipse(s * 0.14, s * 0.13, s * 0.2, s * 0.15, wobble * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = '#262426';
  ctx.fill();
  ctx.strokeStyle = '#090D14';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Upper illuminated basalt ridge facet + mossy lichen tufts matching terrain
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, -s * 0.22);
  ctx.lineTo(s * 0.14, -s * 0.27);
  ctx.lineTo(s * 0.22, -s * 0.03);
  ctx.lineTo(-s * 0.05, s * 0.09);
  ctx.lineTo(-s * 0.25, -s * 0.04);
  ctx.closePath();
  ctx.fillStyle = 'rgba(120, 113, 108, 0.34)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(214, 211, 209, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Olive-moss tuft patch on top shoulder
  ctx.fillStyle = 'rgba(77, 124, 15, 0.62)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.1, -s * 0.18, s * 0.14, s * 0.075, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawRift(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellSize: number,
  pendingCount: number,
  timeSec: number
) {
  const s = cellSize * 0.94;
  ctx.save();
  ctx.translate(cx, cy);

  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.1 + cx * 0.05);

  // Outer disturbed dirt & shattered earth crust around the subterranean fissure
  const soilGrad = ctx.createRadialGradient(0, s * 0.04, s * 0.1, 0, s * 0.04, s * 0.58);
  soilGrad.addColorStop(0, 'rgba(14, 11, 9, 0.72)');
  soilGrad.addColorStop(0.65, 'rgba(38, 30, 22, 0.45)');
  soilGrad.addColorStop(1, 'rgba(20, 18, 14, 0)');
  ctx.fillStyle = soilGrad;
  ctx.beginPath();
  ctx.arc(0, s * 0.04, s * 0.58, 0, Math.PI * 2);
  ctx.fill();

  // Radiating jagged earth fracture lines splitting away from the chasm
  ctx.strokeStyle = '#090807';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  const crackAngles = [-2.6, -1.75, -0.65, 0.45, 1.55, 2.45];
  for (let i = 0; i < crackAngles.length; i += 1) {
    const a = crackAngles[i];
    const midR = s * (0.28 + (i % 2) * 0.05);
    const endR = s * (0.44 + ((i + 1) % 2) * 0.06);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * s * 0.14, Math.sin(a) * s * 0.12);
    ctx.lineTo(Math.cos(a + 0.14) * midR, Math.sin(a + 0.14) * midR * 0.85);
    ctx.lineTo(Math.cos(a - 0.06) * endR, Math.sin(a - 0.06) * endR * 0.85);
    ctx.stroke();
  }

  // Upturned fractured rock slabs pushed up along upper and lower lips of the ground fissure
  const rockChunks = [
    { x: -s * 0.25, y: -s * 0.14, rx: s * 0.14, ry: s * 0.08, rot: -0.45, fill: '#3B3730' },
    { x: s * 0.04, y: -s * 0.2, rx: s * 0.17, ry: s * 0.085, rot: 0.15, fill: '#474238' },
    { x: s * 0.27, y: -s * 0.1, rx: s * 0.13, ry: s * 0.075, rot: 0.55, fill: '#322E28' },
    { x: -s * 0.22, y: s * 0.18, rx: s * 0.15, ry: s * 0.08, rot: 0.35, fill: '#2D2A24' },
    { x: s * 0.14, y: s * 0.2, rx: s * 0.16, ry: s * 0.085, rot: -0.25, fill: '#3E3931' },
  ];
  for (const rc of rockChunks) {
    ctx.save();
    ctx.translate(rc.x, rc.y);
    ctx.rotate(rc.rot);
    ctx.fillStyle = rc.fill;
    ctx.strokeStyle = '#0A0908';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-rc.rx, 0);
    ctx.lineTo(-rc.rx * 0.4, -rc.ry);
    ctx.lineTo(rc.rx * 0.55, -rc.ry * 0.8);
    ctx.lineTo(rc.rx, rc.ry * 0.3);
    ctx.lineTo(rc.rx * 0.25, rc.ry);
    ctx.lineTo(-rc.rx * 0.65, rc.ry * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Main jagged subterranean chasm opening (monsters crawl out from this dark pit)
  ctx.beginPath();
  ctx.moveTo(-s * 0.38, -s * 0.03);
  ctx.lineTo(-s * 0.24, -s * 0.15);
  ctx.lineTo(-s * 0.06, -s * 0.11);
  ctx.lineTo(s * 0.1, -s * 0.18);
  ctx.lineTo(s * 0.28, -s * 0.09);
  ctx.lineTo(s * 0.39, s * 0.04);
  ctx.lineTo(s * 0.24, s * 0.15);
  ctx.lineTo(s * 0.05, s * 0.19);
  ctx.lineTo(-s * 0.14, s * 0.13);
  ctx.lineTo(-s * 0.29, s * 0.16);
  ctx.closePath();
  ctx.fillStyle = '#060505';
  ctx.fill();
  ctx.strokeStyle = '#181410';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Deep subterranean ember / abyssal warmth inside the dark pit
  const pitGlow = ctx.createRadialGradient(0, s * 0.02, 1, 0, s * 0.02, s * 0.32);
  pitGlow.addColorStop(0, `rgba(217, 70, 26, ${0.24 + pulse * 0.16})`);
  pitGlow.addColorStop(0.55, `rgba(124, 45, 18, ${0.14 + pulse * 0.08})`);
  pitGlow.addColorStop(1, 'rgba(6, 5, 5, 0)');
  ctx.fillStyle = pitGlow;
  ctx.fill();

  // Subtle creeping shadow/dust wisps rising from underground when enemies remain queued
  if (pendingCount > 0) {
    for (let k = 0; k < 3; k += 1) {
      const phase = (timeSec * 0.85 + k * 0.33) % 1;
      const wx = Math.sin(k * 2.1 + timeSec * 1.4) * s * 0.14;
      const wy = s * 0.06 - phase * s * 0.28;
      ctx.fillStyle = `rgba(168, 162, 158, ${(1 - phase) * 0.28})`;
      ctx.beginPath();
      ctx.arc(wx, wy, s * (0.04 + phase * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#090A0C';
    ctx.lineWidth = 3.2;
    ctx.font = `900 ${Math.max(10, Math.round(cellSize * 0.24))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(`${pendingCount}`, 0, 1);
    ctx.fillStyle = '#FDBA74';
    ctx.fillText(`${pendingCount}`, 0, 1);
  }
  ctx.restore();
}

function drawCoreBeacon(
  ctx: CanvasRenderingContext2D,
  geom: BoardGeometry,
  core: CoreState,
  timeSec: number
) {
  const { x: cx, y: cy } = getCellCenter(geom, core.r, core.c);
  const s = geom.cellSize * 0.94;
  const critical = core.hp <= 6;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * (critical ? 8 : 2.8));

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle arcane-amber bastion beacon aura matching the caged core crystal
  const glow = ctx.createRadialGradient(0, -s * 0.08, 2, 0, 0, s * 0.88);
  glow.addColorStop(
    0,
    critical
      ? `rgba(244, 63, 94, ${0.4 + pulse * 0.22})`
      : `rgba(56, 189, 248, ${0.18 + pulse * 0.1})`
  );
  glow.addColorStop(
    0.45,
    critical ? 'rgba(244, 63, 94, 0.14)' : `rgba(245, 158, 11, ${0.08 + pulse * 0.05})`
  );
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.88, 0, Math.PI * 2);
  ctx.fill();

  // Grounded stone bastion shadow
  ctx.fillStyle = 'rgba(6, 8, 10, 0.52)';
  ctx.beginPath();
  ctx.ellipse(2, s * 0.14, s * 0.5, s * 0.39, 0, 0, Math.PI * 2);
  ctx.fill();

  const bastionSprite = getCutoutSpriteCanvas('core');
  if (bastionSprite) {
    ctx.drawImage(bastionSprite, -s * 0.6, -s * 0.65, s * 1.2, s * 1.2);

    if (critical) {
      ctx.strokeStyle = `rgba(251, 113, 133, ${0.5 + pulse * 0.45})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    roundRectPath(ctx, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84, 6);
    ctx.fillStyle = '#3F423B';
    ctx.fill();
    ctx.strokeStyle = critical ? '#FB7185' : '#38BDF8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Crisp iron-trimmed HP plaque anchored cleanly below the armored blast door
  const badgeW = geom.cellSize * 0.44;
  const badgeH = Math.max(13, geom.cellSize * 0.24);
  const badgeY = geom.cellSize * 0.27;
  ctx.fillStyle = critical ? 'rgba(136, 19, 55, 0.94)' : 'rgba(15, 18, 22, 0.92)';
  roundRectPath(ctx, -badgeW / 2, badgeY, badgeW, badgeH, 4);
  ctx.fill();
  ctx.strokeStyle = critical ? '#FB7185' : '#D97706';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.font = `900 ${Math.max(10, Math.round(geom.cellSize * 0.21))}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${core.hp}`, 0, badgeY + badgeH / 2 + 0.5);

  ctx.restore();
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellSize: number,
  unit: UnitInstance,
  alpha: number,
  timeSec: number,
  firePulse?: { progress: number; dx: number; dy: number; color: string },
  hasSynergy?: boolean
) {
  const s = cellSize * 0.9;
  const kickWave = firePulse ? Math.sin(firePulse.progress * Math.PI) : 0;
  const kickPx = kickWave * cellSize * 0.085;
  const drawCx = cx - (firePulse ? firePulse.dx * kickPx : 0);
  const drawCy = cy - (firePulse ? firePulse.dy * kickPx : 0);
  const pulseScale = 1 + kickWave * 0.1;

  ctx.save();
  ctx.globalAlpha = unit.offline ? alpha * 0.42 : alpha;

  // Ground shadow + Hand-painted mossy stone parapet foundation (or dirt tread track for Ram)
  ctx.fillStyle = 'rgba(4, 7, 12, 0.62)';
  ctx.beginPath();
  ctx.ellipse(drawCx + 1.5, drawCy + cellSize * 0.1, s * 0.44, s * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  if (unit.unitType === 'ram') {
    // Earthen skid marks / dirt clearing under Ram bulldozer
    ctx.save();
    ctx.translate(drawCx, drawCy);
    ctx.rotate(DIR_ANGLES[unit.direction]);
    ctx.fillStyle = 'rgba(42, 31, 23, 0.72)';
    roundRectPath(ctx, -s * 0.46, -s * 0.3, s * 0.78, s * 0.16, 3);
    ctx.fill();
    roundRectPath(ctx, -s * 0.46, s * 0.14, s * 0.78, s * 0.16, 3);
    ctx.fill();
    ctx.restore();
  } else {
    // Mossy stone turret foundation ring anchored into the canyon terrain
    ctx.save();
    ctx.translate(drawCx, drawCy + cellSize * 0.05);
    ctx.fillStyle = '#2D2B28';
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.43, s * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(168, 162, 158, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.36, s * 0.3, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Small olive-moss tufts hugging stone base
    ctx.fillStyle = 'rgba(77, 124, 15, 0.68)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.3, s * 0.16, s * 0.1, s * 0.06, -0.4, 0, Math.PI * 2);
    ctx.ellipse(s * 0.31, s * 0.13, s * 0.09, s * 0.05, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (firePulse && !unit.offline) {
    ctx.save();
    ctx.globalAlpha = (1 - firePulse.progress) * 0.6;
    ctx.strokeStyle = firePulse.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(drawCx, drawCy, cellSize * (0.28 + firePulse.progress * 0.26), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Overclocked active combat ring
  if (unit.overclocked && !unit.offline) {
    const ocPulse = 0.65 + 0.35 * Math.sin(timeSec * 8);
    ctx.save();
    ctx.strokeStyle = `rgba(249, 115, 22, ${ocPulse})`;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 3]);
    ctx.lineDashOffset = -timeSec * 18;
    ctx.beginPath();
    ctx.arc(drawCx, drawCy, cellSize * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Star Aura for ★2 and ★3 (circular tactical halo)
  if (unit.star >= 2 && !unit.offline) {
    const aura = 0.55 + 0.35 * Math.sin(timeSec * 4);
    ctx.strokeStyle = unit.star === 3 ? `rgba(250, 204, 21, ${aura})` : `rgba(56, 189, 248, ${aura * 0.85})`;
    ctx.lineWidth = unit.star === 3 ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(drawCx, drawCy, cellSize * 0.44, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(drawCx, drawCy);
  if (pulseScale !== 1) {
    ctx.scale(pulseScale, pulseScale);
  }

  const turretSprite = getCutoutSpriteCanvas(unit.unitType);
  if (turretSprite) {
    if (unit.unitType === 'ram') {
      ctx.rotate(DIR_ANGLES[unit.direction]);
    }
    const drawSize = unit.star === 3 ? s * 1.04 : unit.star === 2 ? s * 0.99 : s * 0.94;
    ctx.drawImage(turretSprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  } else if (unit.unitType === 'ram') {
    ctx.rotate(DIR_ANGLES[unit.direction]);
    ctx.fillStyle = '#EAB308';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -s * 0.3, -s * 0.22, s * 0.46, s * 0.44, 4);
    ctx.fill();
    ctx.stroke();
  } else if (unit.unitType === 'flank') {
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.unitType === 'pulse') {
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Star pips (top-left) with high-contrast dark ink stroke
  const starsText = '★'.repeat(unit.star);
  ctx.font = `900 ${Math.max(9, Math.round(cellSize * 0.2))}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.strokeStyle = '#090D14';
  ctx.lineWidth = 3.2;
  ctx.strokeText(starsText, cx - cellSize * 0.42, cy - cellSize * 0.43);
  ctx.fillStyle = unit.star === 3 ? '#FDE047' : unit.star === 2 ? '#7DD3FC' : '#E2E8F0';
  ctx.fillText(starsText, cx - cellSize * 0.42, cy - cellSize * 0.43);

  // Synergy active diamond indicator (top-right)
  if (hasSynergy && !unit.offline) {
    const sx = cx + cellSize * 0.35;
    const sy = cy - cellSize * 0.34;
    const dr = cellSize * 0.085;
    ctx.fillStyle = unit.overclocked ? '#FB923C' : '#22D3EE';
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy - dr);
    ctx.lineTo(sx + dr, sy);
    ctx.lineTo(sx, sy + dr);
    ctx.lineTo(sx - dr, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Inked dark-stone framed Shield gauge (bottom)
  const barW = cellSize * 0.72;
  const barH = Math.max(4, cellSize * 0.095);
  const bx = cx - barW / 2;
  const by = cy + cellSize * 0.35;
  ctx.fillStyle = '#090D14';
  roundRectPath(ctx, bx - 1.5, by - 1.5, barW + 3, barH + 3, 2.5);
  ctx.fill();
  ctx.strokeStyle = '#44403C';
  ctx.lineWidth = 1;
  ctx.stroke();
  const ratio = Math.max(0, Math.min(1, unit.shieldHp / Math.max(1, unit.maxShield)));
  ctx.fillStyle = unit.offline ? '#F59E0B' : unit.overclocked ? '#FB923C' : '#38BDF8';
  roundRectPath(ctx, bx, by, barW * ratio, barH, 1.5);
  ctx.fill();

  if (unit.offline) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 3.2;
    ctx.font = `900 ${Math.max(8, Math.round(cellSize * 0.19))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText('OFF', cx, cy);
    ctx.fillStyle = '#F59E0B';
    ctx.fillText('OFF', cx, cy);
  }

  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellSize: number,
  kind: EnemyKind,
  hp: number,
  maxHp: number,
  stunned: boolean,
  frozen: boolean,
  timeSec: number,
  bossId?: BossId,
  slowed?: boolean,
  shield?: number,
  maxShield?: number,
  isFocused?: boolean,
  emergeProgress = 1
) {
  const s = cellSize * 0.9;
  const emergeClamp = Math.max(0, Math.min(1, emergeProgress));
  const emergeEase = 1 - Math.pow(1 - emergeClamp, 3);
  const emergeLiftY = (1 - emergeEase) * s * 0.22;
  const emergeScale = 0.44 + 0.56 * emergeEase;
  const emergeAlpha = emergeClamp < 1 ? 0.25 + 0.75 * Math.min(1, emergeClamp * 2.2) : 1;

  const bob =
    kind === 'wisp'
      ? Math.sin(timeSec * 5.2 + cx * 0.1) * s * 0.05 - s * 0.06
      : Math.sin(timeSec * 4.6 + cx * 0.08 + cy * 0.05) * s * 0.018;
  const walkSway =
    kind === 'hive' || kind === 'boss'
      ? 0
      : kind === 'wisp'
      ? Math.sin(timeSec * 6 + cx * 0.1) * 0.04
      : Math.sin(timeSec * (kind === 'spore' ? 13 : 8) + cx * 0.14 + cy * 0.07) * 0.065;

  ctx.save();
  ctx.globalAlpha = emergeAlpha;
  ctx.translate(cx, cy + bob + emergeLiftY);
  if (emergeScale < 0.999) {
    ctx.scale(emergeScale, emergeScale);
  }

  // Soft inked ground drop shadow
  ctx.fillStyle = 'rgba(4, 7, 12, 0.58)';
  ctx.beginPath();
  ctx.ellipse(1, kind === 'wisp' ? s * 0.32 : s * 0.14, s * 0.35, s * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'boss') {
    const auraColor =
      bossId === 'thorn_carapace'
        ? 'rgba(139, 92, 246, 0.35)'
        : bossId === 'plague_wind'
        ? 'rgba(34, 211, 238, 0.35)'
        : bossId === 'shield_breaker'
        ? 'rgba(132, 204, 22, 0.35)'
        : 'rgba(232, 121, 249, 0.38)';
    const bossAura = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.64);
    bossAura.addColorStop(0, auraColor);
    bossAura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bossAura;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.64, 0, Math.PI * 2);
    ctx.fill();

    if (bossId === 'plague_wind') {
      ctx.save();
      ctx.rotate(-timeSec * 1.8);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([s * 0.16, s * 0.1]);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  const enemySprite = getCutoutSpriteCanvas(kind);
  if (enemySprite) {
    ctx.save();
    if (walkSway !== 0) {
      ctx.rotate(walkSway);
    }
    if (kind === 'hive') {
      const throb = 1 + 0.055 * Math.sin(timeSec * 4.5);
      ctx.scale(throb, throb);
    } else if (kind === 'wisp') {
      const wingFlutter = 1 + 0.05 * Math.sin(timeSec * 14);
      ctx.scale(wingFlutter, 1);
    } else if (kind === 'boss') {
      const bossBreath = 1 + 0.04 * Math.sin(timeSec * 3.5);
      ctx.scale(bossBreath, bossBreath);
      if (bossId === 'thorn_carapace') ctx.filter = 'hue-rotate(-35deg) saturate(1.15)';
      else if (bossId === 'plague_wind') ctx.filter = 'hue-rotate(-110deg) brightness(1.08)';
      else if (bossId === 'shield_breaker') ctx.filter = 'hue-rotate(125deg) saturate(1.2)';
    }

    const drawSide =
      kind === 'boss'
        ? s * 1.15
        : kind === 'wisp'
        ? s * 1.06
        : kind === 'warden' || kind === 'hive' || kind === 'thorn'
        ? s * 1.02
        : s * 0.96;
    ctx.drawImage(enemySprite, -drawSide / 2, -drawSide / 2, drawSide, drawSide);
    ctx.restore();

    // Active Cyan Energy Shield Dome around Aegis Scarab (warden)
    if (kind === 'warden' && (shield || 0) > 0) {
      const shieldPulse = 0.65 + 0.35 * Math.sin(timeSec * 5);
      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${shieldPulse})`;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Fallback inked organic silhouette while image assets initialize
    ctx.fillStyle =
      kind === 'husk'
        ? '#9F1239'
        : kind === 'wisp'
        ? '#0891B2'
        : kind === 'warden'
        ? '#0F766E'
        : kind === 'hive'
        ? '#4A044E'
        : '#6B21A8';
    ctx.strokeStyle = '#090D14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Crisp outlined HP numeral (never obscured by bright body highlights)
  ctx.font = `900 ${Math.max(10, Math.round(cellSize * 0.25))}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hpY = kind === 'boss' ? s * 0.22 : s * 0.02;
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 3.2;
  ctx.strokeText(`${hp}`, 0, hpY);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(`${hp}`, 0, hpY);

  // Slowed aura
  if (slowed && !stunned && !frozen) {
    ctx.save();
    ctx.strokeStyle = '#818CF8';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Stun / Freeze badge
  if (stunned || frozen) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.38, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Inked dark-stone framed HP & Shield bars above enemy
  const barW = cellSize * 0.68;
  const barH = 4;
  ctx.fillStyle = '#090D14';
  roundRectPath(ctx, -barW / 2 - 1.2, -cellSize * 0.42 - 1.2, barW + 2.4, barH + 2.4, 2);
  ctx.fill();
  ctx.strokeStyle = '#44403C';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.fillStyle = kind === 'boss' ? '#F43F5E' : kind === 'wisp' ? '#22D3EE' : '#C084FC';
  roundRectPath(
    ctx,
    -barW / 2,
    -cellSize * 0.42,
    barW * Math.max(0, Math.min(1, hp / Math.max(1, maxHp))),
    barH,
    1.2
  );
  ctx.fill();

  // Energy Shield bar above HP bar for Shielded enemies (e.g. Aegis Beetle)
  if ((maxShield || 0) > 0 && (shield || 0) > 0) {
    const shRatio = Math.max(0, Math.min(1, (shield || 0) / Math.max(1, maxShield || 1)));
    ctx.fillStyle = '#090D14';
    roundRectPath(ctx, -barW / 2 - 1, -cellSize * 0.42 - 5.5, barW + 2, 3.6, 1.5);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    roundRectPath(ctx, -barW / 2, -cellSize * 0.42 - 5, barW * shRatio, 2.6, 1);
    ctx.fill();
  }

  // Focus Fire Crosshair Reticle
  if (isFocused) {
    const pulse = 0.7 + 0.3 * Math.sin(timeSec * 8);
    const rOuter = cellSize * 0.46;
    const arm = cellSize * 0.16;
    ctx.save();
    ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-rOuter, -rOuter + arm);
    ctx.lineTo(-rOuter, -rOuter);
    ctx.lineTo(-rOuter + arm, -rOuter);

    ctx.moveTo(rOuter - arm, -rOuter);
    ctx.lineTo(rOuter, -rOuter);
    ctx.lineTo(rOuter, -rOuter + arm);

    ctx.moveTo(-rOuter, rOuter - arm);
    ctx.lineTo(-rOuter, rOuter);
    ctx.lineTo(-rOuter + arm, rOuter);

    ctx.moveTo(rOuter - arm, rOuter);
    ctx.lineTo(rOuter, rOuter);
    ctx.lineTo(rOuter, rOuter - arm);
    ctx.stroke();

    ctx.rotate(timeSec * 2.4);
    ctx.strokeStyle = `rgba(244, 63, 94, ${pulse})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, cellSize * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export const BattlefieldCanvas = React.forwardRef<BattlefieldCanvasHandle, BattlefieldCanvasProps>(
  (
    {
      run,
      wavePhase,
      board,
      terrain,
      core,
      predictedPaths,
      spawnQueue,
      hoverCoord,
      dragCandidate,
      selectedBoardCoord,
      inspectedCoord,
      bombTargeting,
      bombHover,
      battleSpeed = 1,
      onCellClick,
      onBoardUnitDragStart,
      onBoardPointerMove,
      onBoardPointerLeave,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const geomRef = useRef<BoardGeometry>({ size: 560, pad: 14, boardPx: 532, cellSize: 59 });

    const beamsRef = useRef<ActiveBeam[]>([]);
    const explosionsRef = useRef<ActiveExplosion[]>([]);
    const pushesRef = useRef<ActivePush[]>([]);
    const floatsRef = useRef<ActiveFloat[]>([]);
    const particlesRef = useRef<Particle[]>([]);
    const unitPulsesRef = useRef<Map<string, ActiveUnitPulse>>(new Map());
    const enemyTweensRef = useRef<
      Map<
        string,
        {
          fromR: number;
          fromC: number;
          toR: number;
          toC: number;
          startAt: number;
          durationMs: number;
          emergeStart?: number;
          emergeDur?: number;
        }
      >
    >(new Map());
    const pointerDownRef = useRef<{
      r: number;
      c: number;
      x: number;
      y: number;
      isTouch: boolean;
      moved: boolean;
    } | null>(null);

    const propsRef = useRef({
      run,
      wavePhase,
      board,
      terrain,
      core,
      predictedPaths,
      spawnQueue,
      hoverCoord,
      dragCandidate,
      selectedBoardCoord,
      inspectedCoord,
      bombTargeting,
      bombHover,
      battleSpeed,
    });
    propsRef.current = {
      run,
      wavePhase,
      board,
      terrain,
      core,
      predictedPaths,
      spawnQueue,
      hoverCoord,
      dragCandidate,
      selectedBoardCoord,
      inspectedCoord,
      bombTargeting,
      bombHover,
      battleSpeed,
    };

    const clientToGridCoord = (clientX: number, clientY: number, isTouch: boolean): Coord | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const geom = geomRef.current;
      const touchOffset = isTouch && dragCandidate ? -28 : 0;
      const localX = clientX - rect.left;
      const localY = clientY - rect.top + touchOffset;
      const c = Math.floor((localX - geom.pad) / geom.cellSize);
      const r = Math.floor((localY - geom.pad) / geom.cellSize);
      if (!inBounds(r, c)) return null;
      return { r, c };
    };

    useImperativeHandle(ref, () => ({
      emitBeatFx: ({ beams, explosions, pushes, floats, killedCoords }) => {
        const now = performance.now();
        const geom = geomRef.current;

        const spawnBurst = (
          x: number,
          y: number,
          color: string,
          count: number,
          spdMin: number,
          spdMax: number,
          sizeMin: number,
          sizeMax: number,
          maxLife: number
        ) => {
          for (let i = 0; i < count; i += 1) {
            const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
            const spd = spdMin + Math.random() * (spdMax - spdMin);
            particlesRef.current.push({
              x,
              y,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd,
              r: sizeMin + Math.random() * (sizeMax - sizeMin),
              color,
              life: 0,
              maxLife,
              drag: 0.93,
            });
          }
        };

        for (const b of beams) {
          const durationMs =
            b.kind === 'mortar'
              ? 360
              : b.kind === 'orbital'
              ? 440
              : b.kind === 'boss_skill'
              ? 380
              : b.kind === 'flank'
              ? 340
              : 320;
          beamsRef.current.push({ ...b, createdAt: now, durationMs });

          // Record unit recoil & muzzle glow for turret-originated beams
          if (b.kind === 'pulse' || b.kind === 'mortar' || b.kind === 'flank') {
            const dxRaw = b.to.c - b.from.c;
            const dyRaw = b.to.r - b.from.r;
            const len = Math.hypot(dxRaw, dyRaw) || 1;
            unitPulsesRef.current.set(`${b.from.r},${b.from.c}`, {
              createdAt: now,
              durationMs: 240,
              dx: dxRaw / len,
              dy: dyRaw / len,
              color: b.color,
            });
          }

          // Impact sparks on hit targets (skip mortar here; mortar spawns sparks upon detonation)
          if (b.kind !== 'mortar' && b.hits && b.hits.length > 0) {
            for (const ht of b.hits) {
              const hpPt = getCellCenter(geom, ht.r, ht.c);
              spawnBurst(
                hpPt.x,
                hpPt.y,
                b.kind === 'flank' ? '#86EFAC' : '#BAE6FD',
                4,
                1.0,
                2.5,
                1.4,
                2.4,
                14
              );
            }
          }

          if (b.kind === 'mortar') {
            const muzzle = getCellCenter(geom, b.from.r, b.from.c);
            spawnBurst(muzzle.x, muzzle.y, '#FDBA74', 5, 0.8, 1.8, 1.8, 3.0, 14);
          }
        }

        for (const p of pushes) {
          pushesRef.current.push({ ...p, createdAt: now, durationMs: 380 });
          const dxRaw = (p.to.c !== p.unitCoord.c ? p.to.c : p.from.c) - p.unitCoord.c;
          const dyRaw = (p.to.r !== p.unitCoord.r ? p.to.r : p.from.r) - p.unitCoord.r;
          const len = Math.hypot(dxRaw, dyRaw) || 1;
          unitPulsesRef.current.set(`${p.unitCoord.r},${p.unitCoord.c}`, {
            createdAt: now,
            durationMs: 260,
            dx: dxRaw / len,
            dy: dyRaw / len,
            color: '#FACC15',
          });

          const impact = getCellCenter(geom, p.to.r, p.to.c);
          if (p.isCrush) {
            spawnBurst(impact.x, impact.y, '#FDE047', 10, 1.6, 3.6, 2.0, 3.8, 20);
          } else {
            spawnBurst(impact.x, impact.y, '#FBBF24', 5, 0.9, 2.0, 1.5, 2.5, 14);
          }
        }

        for (const ex of explosions) {
          const delayMs = ex.kind === 'mortar' ? 145 : 0;
          const durationMs =
            ex.kind === 'shockwave' ? 460 : ex.kind === 'barrel' ? 420 : 380;
          explosionsRef.current.push({
            ...ex,
            createdAt: now,
            durationMs,
            delayMs,
            particlesSpawned: false,
          });
        }

        for (const fl of floats) {
          floatsRef.current.push({ ...fl, createdAt: now, durationMs: 650 });
        }

        for (const pt of killedCoords) {
          const center = getCellCenter(geom, pt.r, pt.c);
          spawnBurst(center.x, center.y, '#C084FC', 9, 1.2, 2.6, 2.0, 3.6, 20);
        }
      },
      clientToGridCoord,
    }));

    useEffect(() => {
      ensureSpriteAssetsLoaded();
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const updateSize = () => {
        const w = Math.max(260, Math.floor(container.clientWidth));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = w * dpr;
        canvas.height = w * dpr;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${w}px`;
        const pad = Math.max(10, Math.round(w * 0.028));
        const boardPx = w - pad * 2;
        geomRef.current = { size: w, pad, boardPx, cellSize: boardPx / GRID_SIZE };
      };

      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(container);
      return () => ro.disconnect();
    }, []);

    useEffect(() => {
      let rafId = 0;
      const render = (now: number) => {
        const canvas = canvasRef.current;
        if (!canvas) {
          rafId = requestAnimationFrame(render);
          return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          rafId = requestAnimationFrame(render);
          return;
        }
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const geom = geomRef.current;
        const {
          run: curRun,
          wavePhase: curWavePhase,
          board: curBoard,
          terrain: curTerrain,
          core: curCore,
          predictedPaths: curPaths,
          spawnQueue: curQueue,
          hoverCoord: curHover,
          dragCandidate: curDrag,
          selectedBoardCoord: curSel,
          inspectedCoord: curInspected,
          bombTargeting: curBombMode,
          bombHover: curBombHover,
          battleSpeed: curBattleSpeed,
        } = propsRef.current;
        const timeSec = now * 0.001;

        ctx.clearRect(0, 0, geom.size, geom.size);

        // 1. Continuous terrain battlefield & carved roads
        drawChassis(ctx, geom, curTerrain, curBoard, curCore, curRun.stage, timeSec);

        // 2. Continuous curved enemy canyon roadways & aerial Void Wisp paths
        drawPredictedPaths(ctx, geom, curPaths, timeSec, curCore);
        const airPaths = getPredictedAirPaths(curRun);
        drawPredictedAirPaths(ctx, geom, airPaths, timeSec);

        // 3. Persistent Flank Sentinel electric conduits (ambient rails + energy beads)
        const flankLinks = computeFlankLinks(
          curBoard,
          curCore,
          curRun.relics.includes('wall_anchor'),
          curRun.unitLevels
        );
        flankLinks.forEach((link, idx) => {
          const p1 = getCellCenter(geom, link.from.r, link.from.c);
          const p2 = getCellCenter(geom, link.to.r, link.to.c);
          ctx.save();
          // Outer soft conduit glow
          ctx.strokeStyle =
            curWavePhase === 'BATTLE'
              ? 'rgba(34, 197, 94, 0.22)'
              : 'rgba(34, 197, 94, 0.14)';
          ctx.lineWidth = link.star >= 2 ? 7 : 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();

          // Inner dashed electric rail
          ctx.strokeStyle =
            curWavePhase === 'BATTLE'
              ? 'rgba(134, 239, 172, 0.62)'
              : 'rgba(74, 222, 128, 0.4)';
          ctx.lineWidth = link.star >= 2 ? 2.4 : 1.8;
          ctx.setLineDash([5, 5]);
          ctx.lineDashOffset = -timeSec * 28;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();

          // Traveling plasma spark bead along the link
          const beadT = (timeSec * 1.15 + idx * 0.37) % 1;
          const bx = p1.x + (p2.x - p1.x) * beadT;
          const by = p1.y + (p2.y - p1.y) * beadT;
          ctx.fillStyle = '#ECFDF5';
          ctx.beginPath();
          ctx.arc(bx, by, link.star >= 2 ? 2.8 : 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });

        // 4. Contextual Placement Sockets, Range Auras, Merge Rings & Circular Bomb Reticle
        if (curDrag) {
          // Subtle faint anchor dots on open terrain spots ONLY while placing/dragging a tower
          ctx.save();
          ctx.fillStyle = 'rgba(203, 213, 225, 0.22)';
          for (let r = 0; r < GRID_SIZE; r += 1) {
            for (let c = 0; c < GRID_SIZE; c += 1) {
              if (isCoreCell(r, c, curCore)) continue;
              if (curBoard[r][c] !== null) continue;
              const pt = getCellCenter(geom, r, c);
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        if (curDrag && curHover && inBounds(curHover.r, curHover.c) && !isCoreCell(curHover.r, curHover.c, curCore)) {
          const targetCell = curBoard[curHover.r][curHover.c];
          const canMerge =
            targetCell?.faction === 'unit' &&
            targetCell.unit &&
            targetCell.unit.unitType === curDrag.unitType &&
            targetCell.unit.star === curDrag.star &&
            targetCell.unit.star < 3 &&
            (!curDrag.fromBoard ||
              curDrag.fromBoard.r !== curHover.r ||
              curDrag.fromBoard.c !== curHover.c);

          const isValidEmpty = targetCell === null;
          const isValidSwap =
            curDrag.fromBoard !== undefined &&
            targetCell?.faction === 'unit' &&
            (curDrag.fromBoard.r !== curHover.r || curDrag.fromBoard.c !== curHover.c);

          if (isValidEmpty || canMerge || isValidSwap) {
            const previewStar = canMerge
              ? ((curDrag.star + 1) as 1 | 2 | 3)
              : curDrag.star;
            const reach = previewUnitReach(
              curRun,
              curDrag.unitType,
              previewStar,
              curDrag.direction,
              curHover.r,
              curHover.c
            );
            for (const pt of reach.targetCoords) {
              const pCenter = getCellCenter(geom, pt.r, pt.c);
              ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
              ctx.beginPath();
              ctx.arc(pCenter.x, pCenter.y, geom.cellSize * 0.34, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            for (const lt of reach.linkTargets) {
              const p1 = getCellCenter(geom, curHover.r, curHover.c);
              const p2 = getCellCenter(geom, lt.r, lt.c);
              ctx.save();
              ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(p1.x, p1.y);
              ctx.lineTo(p2.x, p2.y);
              ctx.stroke();
              ctx.restore();
            }
          }

          const hCenter = getCellCenter(geom, curHover.r, curHover.c);
          ctx.save();
          ctx.strokeStyle = canMerge
            ? '#FACC15'
            : isValidEmpty || isValidSwap
            ? '#38BDF8'
            : '#F43F5E';
          ctx.lineWidth = canMerge ? 3 : 2.4;
          ctx.beginPath();
          ctx.arc(hCenter.x, hCenter.y, geom.cellSize * 0.44, 0, Math.PI * 2);
          ctx.stroke();
          if (canMerge) {
            ctx.fillStyle = '#FACC15';
            ctx.font = `900 ${Math.max(9, Math.round(geom.cellSize * 0.22))}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.strokeStyle = '#090D16';
            ctx.lineWidth = 3;
            ctx.strokeText(`★${curDrag.star + 1}!`, hCenter.x, hCenter.y + geom.cellSize * 0.48);
            ctx.fillText(`★${curDrag.star + 1}!`, hCenter.x, hCenter.y + geom.cellSize * 0.48);
          }
          ctx.restore();
        }

        // Highlight all mergeable partners on the board with circular gold beacons
        const activeMergeCheck =
          curDrag && curDrag.star < 3
            ? {
                unitType: curDrag.unitType,
                star: curDrag.star,
                exclude: curDrag.fromBoard,
              }
            : curSel && !curDrag
            ? (() => {
                const sc = curBoard[curSel.r]?.[curSel.c];
                if (sc?.faction === 'unit' && sc.unit && sc.unit.star < 3) {
                  return {
                    unitType: sc.unit.unitType,
                    star: sc.unit.star,
                    exclude: curSel,
                  };
                }
                return null;
              })()
            : null;

        if (activeMergeCheck) {
          const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6);
          for (let r = 0; r < GRID_SIZE; r += 1) {
            for (let c = 0; c < GRID_SIZE; c += 1) {
              if (
                activeMergeCheck.exclude &&
                activeMergeCheck.exclude.r === r &&
                activeMergeCheck.exclude.c === c
              ) {
                continue;
              }
              const cell = curBoard[r][c];
              if (
                cell?.faction === 'unit' &&
                cell.unit &&
                cell.unit.unitType === activeMergeCheck.unitType &&
                cell.unit.star === activeMergeCheck.star
              ) {
                const mCenter = getCellCenter(geom, r, c);
                ctx.save();
                ctx.strokeStyle = `rgba(250, 204, 21, ${0.5 + pulse * 0.5})`;
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                ctx.arc(mCenter.x, mCenter.y, geom.cellSize * 0.45, 0, Math.PI * 2);
                ctx.stroke();
                ctx.fillStyle = '#FACC15';
                ctx.font = `900 ${Math.max(8, Math.round(geom.cellSize * 0.19))}px "JetBrains Mono", monospace`;
                ctx.textAlign = 'right';
                ctx.textBaseline = 'top';
                ctx.strokeStyle = '#090D16';
                ctx.lineWidth = 2.6;
                ctx.strokeText(
                  `→★${activeMergeCheck.star + 1}`,
                  mCenter.x + geom.cellSize * 0.44,
                  mCenter.y - geom.cellSize * 0.46
                );
                ctx.fillText(
                  `→★${activeMergeCheck.star + 1}`,
                  mCenter.x + geom.cellSize * 0.44,
                  mCenter.y - geom.cellSize * 0.46
                );
                ctx.restore();
              }
            }
          }
        }

        // Selected board unit highlight & circular firing reach preview
        if (curSel && !curDrag) {
          const selCell = curBoard[curSel.r]?.[curSel.c];
          if (selCell?.faction === 'unit' && selCell.unit) {
            const reach = previewUnitReach(
              curRun,
              selCell.unit.unitType,
              selCell.unit.star,
              selCell.unit.direction,
              curSel.r,
              curSel.c
            );
            for (const pt of reach.targetCoords) {
              const pCenter = getCellCenter(geom, pt.r, pt.c);
              ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
              ctx.beginPath();
              ctx.arc(pCenter.x, pCenter.y, geom.cellSize * 0.34, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            const sCenter = getCellCenter(geom, curSel.r, curSel.c);
            ctx.strokeStyle = '#F8FAFC';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(sCenter.x, sCenter.y, geom.cellSize * 0.45, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Inspected non-unit cell circular scanner ring
        if (curInspected && !curDrag && !curSel) {
          const iCenter = getCellCenter(geom, curInspected.r, curInspected.c);
          ctx.save();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(iCenter.x, iCenter.y, geom.cellSize * 0.45, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Unified Circular Artillery Blast Targeting Reticle (covers 3x3 impact zone without grid boxes)
        if (curBombMode && curBombHover) {
          const centerPt = getCellCenter(geom, curBombHover.r, curBombHover.c);
          const blastRadius = geom.cellSize * 1.56;
          ctx.save();

          const blastGrad = ctx.createRadialGradient(
            centerPt.x,
            centerPt.y,
            geom.cellSize * 0.18,
            centerPt.x,
            centerPt.y,
            blastRadius
          );
          blastGrad.addColorStop(0, 'rgba(249, 115, 22, 0.36)');
          blastGrad.addColorStop(0.65, 'rgba(244, 63, 94, 0.22)');
          blastGrad.addColorStop(1, 'rgba(244, 63, 94, 0.04)');
          ctx.fillStyle = blastGrad;
          ctx.beginPath();
          ctx.arc(centerPt.x, centerPt.y, blastRadius, 0, Math.PI * 2);
          ctx.fill();

          // Highlight affected enemies inside 3x3 zone with lock circles
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              const nr = curBombHover.r + dr;
              const nc = curBombHover.c + dc;
              if (!inBounds(nr, nc)) continue;
              const hitEnemy = curBoard[nr]?.[nc]?.faction === 'enemy';
              if (hitEnemy) {
                const ep = getCellCenter(geom, nr, nc);
                ctx.strokeStyle = '#FDBA74';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(ep.x, ep.y, geom.cellSize * 0.42, 0, Math.PI * 2);
                ctx.stroke();
              }
            }
          }

          // Rotating outer blast perimeter ring
          ctx.save();
          ctx.translate(centerPt.x, centerPt.y);
          ctx.rotate(timeSec * 0.9);
          ctx.strokeStyle = '#FB923C';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, blastRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Center crosshair & inner ring
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(centerPt.x, centerPt.y, geom.cellSize * 0.42, 0, Math.PI * 2);
          const arm = geom.cellSize * 0.28;
          ctx.moveTo(centerPt.x - arm, centerPt.y);
          ctx.lineTo(centerPt.x + arm, centerPt.y);
          ctx.moveTo(centerPt.x, centerPt.y - arm);
          ctx.lineTo(centerPt.x, centerPt.y + arm);
          ctx.stroke();
          ctx.restore();
        }

        // 5. Core Beacon
        drawCoreBeacon(ctx, geom, curCore, timeSec);

        // 6. Entities (Rocks, Rifts, Units, Enemies)
        const pendingByRift = new Map<string, number>();
        for (const item of curQueue) {
          const k = `${item.riftCoord.r},${item.riftCoord.c}`;
          pendingByRift.set(k, (pendingByRift.get(k) || 0) + 1);
        }

        const seenEnemyIds = new Set<string>();
        const stepTweenMs = curBattleSpeed === 2 ? 310 : 620;
        const evalEnemyTween = (tw: {
          fromR: number;
          fromC: number;
          toR: number;
          toC: number;
          startAt: number;
          durationMs: number;
        }) => {
          if (tw.durationMs <= 0) return { r: tw.toR, c: tw.toC };
          const rawT = Math.max(0, Math.min(1, (now - tw.startAt) / tw.durationMs));
          const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
          return {
            r: tw.fromR + (tw.toR - tw.fromR) * eased,
            c: tw.fromC + (tw.toC - tw.fromC) * eased,
          };
        };

        // Ground pass: rocks and subterranean ground fissures underneath standing units & crawling monsters
        for (let r = 0; r < GRID_SIZE; r += 1) {
          for (let c = 0; c < GRID_SIZE; c += 1) {
            const cell = curBoard[r][c];
            if (!cell) continue;
            const center = getCellCenter(geom, r, c);
            if (cell.faction === 'rock') {
              drawRock(ctx, center.x, center.y, geom.cellSize, r, c);
            } else if (cell.faction === 'rift') {
              const cnt = pendingByRift.get(`${r},${c}`) || 0;
              drawRift(ctx, center.x, center.y, geom.cellSize, cnt, timeSec);
            }
          }
        }

        // Entity pass: units & emerging/marching enemies
        for (let r = 0; r < GRID_SIZE; r += 1) {
          for (let c = 0; c < GRID_SIZE; c += 1) {
            const cell = curBoard[r][c];
            if (!cell) continue;
            const center = getCellCenter(geom, r, c);
            if (cell.faction === 'unit' && cell.unit) {
              const isDraggedSource =
                curDrag?.fromBoard?.r === r && curDrag?.fromBoard?.c === c;
              const pulseEntry = unitPulsesRef.current.get(`${r},${c}`);
              let firePulseArg:
                | { progress: number; dx: number; dy: number; color: string }
                | undefined;
              if (pulseEntry) {
                const elapsed = now - pulseEntry.createdAt;
                if (elapsed < pulseEntry.durationMs) {
                  firePulseArg = {
                    progress: elapsed / pulseEntry.durationMs,
                    dx: pulseEntry.dx,
                    dy: pulseEntry.dy,
                    color: pulseEntry.color,
                  };
                } else {
                  unitPulsesRef.current.delete(`${r},${c}`);
                }
              }
              const unitHasSynergy = getUnitActiveSynergies(curBoard, r, c).length > 0;
              drawUnit(
                ctx,
                center.x,
                center.y,
                geom.cellSize,
                cell.unit,
                isDraggedSource ? 0.32 : 1,
                timeSec,
                firePulseArg,
                unitHasSynergy
              );
            } else if (cell.faction === 'enemy' && cell.enemy) {
              const eid = cell.enemy.id;
              seenEnemyIds.add(eid);
              let tw = enemyTweensRef.current.get(eid);
              if (!tw) {
                const sf = cell.enemy.spawnedFrom;
                if (sf && (sf.r !== r || sf.c !== c)) {
                  tw = {
                    fromR: sf.r,
                    fromC: sf.c,
                    toR: r,
                    toC: c,
                    startAt: now,
                    durationMs: stepTweenMs,
                    emergeStart: now,
                    emergeDur: stepTweenMs * 1.15,
                  };
                  // Burst soil clods & subterranean grit as enemy crawls out of the fissure
                  const riftPt = getCellCenter(geom, sf.r, sf.c);
                  for (let k = 0; k < 7; k += 1) {
                    const a = (k / 7) * Math.PI * 2 + Math.random() * 0.5;
                    const spd = 0.65 + Math.random() * 1.45;
                    particlesRef.current.push({
                      x: riftPt.x + Math.cos(a) * geom.cellSize * 0.08,
                      y: riftPt.y + Math.sin(a) * geom.cellSize * 0.08,
                      vx: Math.cos(a) * spd,
                      vy: Math.sin(a) * spd - 0.35,
                      r: 1.8 + Math.random() * 2.2,
                      color: k % 3 === 0 ? '#78716C' : k % 2 === 0 ? '#44403C' : '#9A3412',
                      life: 0,
                      maxLife: 22,
                    });
                  }
                } else {
                  tw = { fromR: r, fromC: c, toR: r, toC: c, startAt: now, durationMs: 0 };
                }
                enemyTweensRef.current.set(eid, tw);
              } else if (tw.toR !== r || tw.toC !== c) {
                const curPos = evalEnemyTween(tw);
                tw = {
                  fromR: curPos.r,
                  fromC: curPos.c,
                  toR: r,
                  toC: c,
                  startAt: now,
                  durationMs: stepTweenMs,
                  emergeStart: tw.emergeStart,
                  emergeDur: tw.emergeDur,
                };
                enemyTweensRef.current.set(eid, tw);
              }
              const rawT =
                tw.durationMs <= 0
                  ? 1
                  : Math.max(0, Math.min(1, (now - tw.startAt) / tw.durationMs));
              const easedT =
                rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
              const isFromEndpoint =
                isCoreCell(Math.round(tw.fromR), Math.round(tw.fromC), curCore) ||
                curBoard[Math.round(tw.fromR)]?.[Math.round(tw.fromC)]?.faction === 'rift';
              const isToEndpoint =
                isCoreCell(tw.toR, tw.toC, curCore) ||
                curBoard[tw.toR]?.[tw.toC]?.faction === 'rift';
              const fromRoadPt =
                cell.enemy.kind === 'wisp'
                  ? getCellCenter(geom, tw.fromR, tw.fromC)
                  : getOrganicRoadPoint(geom, tw.fromR, tw.fromC, isFromEndpoint);
              const toRoadPt =
                cell.enemy.kind === 'wisp'
                  ? getCellCenter(geom, tw.toR, tw.toC)
                  : getOrganicRoadPoint(geom, tw.toR, tw.toC, isToEndpoint);
              const drawCenter = {
                x: fromRoadPt.x + (toRoadPt.x - fromRoadPt.x) * easedT,
                y: fromRoadPt.y + (toRoadPt.y - fromRoadPt.y) * easedT,
              };
              const emergeProgress =
                tw.emergeStart && tw.emergeDur
                  ? Math.max(0, Math.min(1, (now - tw.emergeStart) / tw.emergeDur))
                  : 1;

              drawEnemy(
                ctx,
                drawCenter.x,
                drawCenter.y,
                geom.cellSize,
                cell.enemy.kind,
                cell.enemy.hp,
                cell.enemy.maxHp,
                cell.enemy.stunnedBeats > 0,
                curRun.wave.freezeBeats > 0,
                timeSec,
                cell.enemy.bossId,
                (cell.enemy.slowedBeats || 0) > 0,
                cell.enemy.shield,
                cell.enemy.maxShield,
                curRun.wave.priorityTargetId === cell.enemy.id,
                emergeProgress
              );
            }
          }
        }

        for (const existingId of enemyTweensRef.current.keys()) {
          if (!seenEnemyIds.has(existingId)) {
            enemyTweensRef.current.delete(existingId);
          }
        }

        // 7. Combat Beams, Tesla Arcs, Mortar Shell Arcs, Orbital Strikes, Ram Shockwaves, Explosions & Particles
        beamsRef.current = beamsRef.current.filter((b) => now - b.createdAt < b.durationMs);
        for (const b of beamsRef.current) {
          const progress = Math.max(0, Math.min(1, (now - b.createdAt) / b.durationMs));
          const fade = 1 - progress;
          const p1 = getCellCenter(geom, b.from.r, b.from.c);
          const p2 = getCellCenter(geom, b.to.r, b.to.c);
          const starMult = b.star && b.star >= 3 ? 1.35 : b.star === 2 ? 1.15 : 1;

          if (b.kind === 'flank') {
            // High-Voltage Multi-Strand Jagged Tesla Lightning
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy) || 1;
            const nx = -dy / dist;
            const ny = dx / dist;
            const segments = Math.max(4, Math.min(14, Math.round(dist / (geom.cellSize * 0.32))));
            const crackleTick = Math.floor(now / 42);

            const buildLightningPath = (amp: number, seedOffset: number) => {
              ctx.beginPath();
              ctx.moveTo(p1.x, p1.y);
              for (let s = 1; s < segments; s += 1) {
                const u = s / segments;
                const hash = Math.sin(
                  s * 17.3 + crackleTick * 11.7 + b.createdAt * 0.13 + seedOffset
                );
                const jitter = hash * amp;
                ctx.lineTo(p1.x + dx * u + nx * jitter, p1.y + dy * u + ny * jitter);
              }
              ctx.lineTo(p2.x, p2.y);
            };

            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            // Outer emerald corona glow
            ctx.globalAlpha = fade * 0.35;
            ctx.strokeStyle = '#22C55E';
            ctx.lineWidth = 10 * starMult * fade + 2;
            buildLightningPath(geom.cellSize * 0.14, 0);
            ctx.stroke();

            // Primary electric bolt
            ctx.globalAlpha = fade * 0.95;
            ctx.strokeStyle = b.color;
            ctx.lineWidth = 2.8 * starMult * fade + 1;
            buildLightningPath(geom.cellSize * 0.16, 1.9);
            ctx.stroke();

            // Secondary crackling white-mint core filament
            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#ECFDF5';
            ctx.lineWidth = 1.4 * fade + 0.5;
            buildLightningPath(geom.cellSize * 0.11, 7.3);
            ctx.stroke();

            // Node discharge flares & hit rings
            ctx.fillStyle = '#BBF7D0';
            ctx.beginPath();
            ctx.arc(p1.x, p1.y, geom.cellSize * 0.11 * fade, 0, Math.PI * 2);
            ctx.arc(p2.x, p2.y, geom.cellSize * 0.11 * fade, 0, Math.PI * 2);
            ctx.fill();

            if (b.hits) {
              ctx.strokeStyle = '#86EFAC';
              ctx.lineWidth = 1.8 * fade;
              for (const ht of b.hits) {
                const hpPt = getCellCenter(geom, ht.r, ht.c);
                ctx.beginPath();
                ctx.arc(
                  hpPt.x,
                  hpPt.y,
                  geom.cellSize * (0.14 + progress * 0.24),
                  0,
                  Math.PI * 2
                );
                ctx.stroke();
              }
            }
            ctx.restore();
          } else if (b.kind === 'mortar') {
            // Parabolic Molten Mortar Shell + Smoke/Ember Ribbon + Target Lock Reticle
            const flightEnd = 0.44;
            const u = Math.min(1, progress / flightEnd);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy);
            const arcH = Math.max(geom.cellSize * 0.85, dist * 0.42);
            const ctrlX = (p1.x + p2.x) * 0.5;
            const ctrlY = Math.min(p1.y, p2.y) - arcH;
            const evalArc = (t: number) => {
              const inv = 1 - t;
              return {
                x: inv * inv * p1.x + 2 * inv * t * ctrlX + t * t * p2.x,
                y: inv * inv * p1.y + 2 * inv * t * ctrlY + t * t * p2.y,
              };
            };

            ctx.save();
            // Target reticle at landing zone during flight
            if (progress < flightEnd + 0.12) {
              const retAlpha = Math.max(0, 1 - Math.abs(progress - flightEnd * 0.5) / 0.45);
              ctx.globalAlpha = retAlpha * 0.85;
              ctx.strokeStyle = '#FB7185';
              ctx.lineWidth = 1.8;
              ctx.setLineDash([4, 3]);
              ctx.beginPath();
              ctx.arc(p2.x, p2.y, geom.cellSize * (0.48 - u * 0.26), 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            // Parabolic smoke/ember trail
            const trailStart = Math.max(0, u - 0.42);
            const trailSteps = 10;
            ctx.lineCap = 'round';
            for (let s = 0; s < trailSteps; s += 1) {
              const t0 = trailStart + ((u - trailStart) * s) / trailSteps;
              const t1 = trailStart + ((u - trailStart) * (s + 1)) / trailSteps;
              if (t1 <= t0) continue;
              const q0 = evalArc(t0);
              const q1 = evalArc(t1);
              const frac = (s + 1) / trailSteps;
              ctx.globalAlpha = fade * frac * 0.78;
              ctx.strokeStyle = frac > 0.65 ? '#FDE047' : '#FB7185';
              ctx.lineWidth = (2 + frac * 4.5) * starMult * Math.max(0.25, fade);
              ctx.beginPath();
              ctx.moveTo(q0.x, q0.y);
              ctx.lineTo(q1.x, q1.y);
              ctx.stroke();
            }

            // Shell projectile & ground shadow while airborne
            if (progress < flightEnd) {
              const shell = evalArc(u);
              const shadowX = p1.x + dx * u;
              const shadowY = p1.y + dy * u;
              ctx.globalAlpha = 0.42;
              ctx.fillStyle = '#020617';
              ctx.beginPath();
              ctx.ellipse(
                shadowX,
                shadowY,
                geom.cellSize * 0.14,
                geom.cellSize * 0.07,
                0,
                0,
                Math.PI * 2
              );
              ctx.fill();

              // Glowing warhead
              ctx.globalAlpha = 1;
              ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
              ctx.beginPath();
              ctx.arc(shell.x, shell.y, geom.cellSize * 0.18 * starMult, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#F97316';
              ctx.beginPath();
              ctx.arc(shell.x, shell.y, geom.cellSize * 0.11 * starMult, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#FEF9C3';
              ctx.beginPath();
              ctx.arc(shell.x, shell.y, geom.cellSize * 0.055 * starMult, 0, Math.PI * 2);
              ctx.fill();
            }

            // Muzzle blast ring at mortar barrel
            if (progress < 0.32) {
              const mp = progress / 0.32;
              ctx.globalAlpha = (1 - mp) * 0.8;
              ctx.strokeStyle = '#FDBA74';
              ctx.lineWidth = 2.2 * (1 - mp);
              ctx.beginPath();
              ctx.arc(p1.x, p1.y, geom.cellSize * (0.14 + mp * 0.25), 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          } else if (b.kind === 'orbital') {
            // Sky-Drop Orbital Ion Beam from top of viewport straight to target
            ctx.save();
            ctx.lineCap = 'round';
            const topY = geom.pad * 0.3;

            // Outer crimson bloom
            ctx.globalAlpha = fade * 0.36;
            ctx.strokeStyle = '#F43F5E';
            ctx.lineWidth = 20 * fade + 4;
            ctx.beginPath();
            ctx.moveTo(p2.x, topY);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            // Mid magenta plasma shaft
            ctx.globalAlpha = fade * 0.92;
            ctx.strokeStyle = b.color;
            ctx.lineWidth = 8 * fade + 2;
            ctx.beginPath();
            ctx.moveTo(p2.x, topY);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            // Inner blazing white core
            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#FFF1F2';
            ctx.lineWidth = 3 * fade + 0.8;
            ctx.beginPath();
            ctx.moveTo(p2.x, topY);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            // Ground targeting scorch ring
            ctx.globalAlpha = fade * 0.85;
            ctx.strokeStyle = '#FDA4AF';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(p2.x, p2.y, geom.cellSize * (0.22 + progress * 0.42), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (b.kind === 'boss_skill') {
            // Boss Signature Skill Strike (Acid Splash / Gale Pulse)
            ctx.save();
            ctx.lineCap = 'round';
            ctx.globalAlpha = fade * 0.42;
            ctx.strokeStyle = b.color;
            ctx.lineWidth = 12 * fade + 3;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.6 * fade + 0.6;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = b.color;
            ctx.lineWidth = 2.4 * fade;
            ctx.beginPath();
            ctx.arc(p2.x, p2.y, geom.cellSize * (0.24 + progress * 0.5), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (b.kind === 'core_hit') {
            // Hostile Breach Strike against Core Beacon
            ctx.save();
            ctx.lineCap = 'round';
            ctx.globalAlpha = fade * 0.45;
            ctx.strokeStyle = '#E11D48';
            ctx.lineWidth = 10 * fade + 2;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = 3.5 * fade + 1;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            ctx.strokeStyle = '#FFE4E6';
            ctx.lineWidth = 2.4 * fade;
            ctx.beginPath();
            ctx.arc(p2.x, p2.y, geom.cellSize * (0.28 + progress * 0.48), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else {
            // Pulse Tower High-Energy Plasma Laser + Traveling Pulse Packet + Muzzle & Hit Flares
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist;
            const uy = dy / dist;

            ctx.save();
            ctx.lineCap = 'round';

            // Outer sky-blue laser bloom
            ctx.globalAlpha = fade * 0.3;
            ctx.strokeStyle = '#0EA5E9';
            ctx.lineWidth = 11 * starMult * fade + 3;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            // Mid plasma laser beam
            ctx.globalAlpha = fade * 0.92;
            ctx.strokeStyle = b.color;
            ctx.lineWidth = 4.2 * starMult * fade + 1.4;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            // Razor-bright inner core
            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#F0F9FF';
            ctx.lineWidth = 1.7 * fade + 0.6;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();

            // Traveling energy bolt streaking from muzzle to end of beam
            const boltU = Math.min(1, progress * 1.65);
            const boltTailU = Math.max(0, boltU - 0.24);
            ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 5 * starMult * fade + 2;
            ctx.beginPath();
            ctx.moveTo(p1.x + dx * boltTailU, p1.y + dy * boltTailU);
            ctx.lineTo(p1.x + dx * boltU, p1.y + dy * boltU);
            ctx.stroke();

            // Muzzle aperture flash ring at Pulse Tower
            if (progress < 0.45) {
              const mp = progress / 0.45;
              ctx.globalAlpha = (1 - mp) * 0.9;
              ctx.strokeStyle = '#BAE6FD';
              ctx.lineWidth = 2 * (1 - mp);
              ctx.beginPath();
              ctx.arc(
                p1.x + ux * geom.cellSize * 0.18,
                p1.y + uy * geom.cellSize * 0.18,
                geom.cellSize * (0.1 + mp * 0.18),
                0,
                Math.PI * 2
              );
              ctx.stroke();
            }

            // Target hit impact rings at every pierced enemy
            if (b.hits) {
              for (const ht of b.hits) {
                const hpPt = getCellCenter(geom, ht.r, ht.c);
                ctx.globalAlpha = fade * 0.95;
                ctx.strokeStyle = '#E0F2FE';
                ctx.lineWidth = 2 * fade;
                ctx.beginPath();
                ctx.arc(
                  hpPt.x,
                  hpPt.y,
                  geom.cellSize * (0.12 + progress * 0.24),
                  0,
                  Math.PI * 2
                );
                ctx.stroke();
              }
            }
            ctx.restore();
          }
        }

        pushesRef.current = pushesRef.current.filter((p) => now - p.createdAt < p.durationMs);
        for (const p of pushesRef.current) {
          const progress = (now - p.createdAt) / p.durationMs;
          const alpha = 1 - progress;
          const origin = getCellCenter(geom, p.unitCoord.r, p.unitCoord.c);
          const fromPt = getCellCenter(geom, p.from.r, p.from.c);
          const toPt = getCellCenter(geom, p.to.r, p.to.c);
          const dirTarget =
            Math.hypot(toPt.x - origin.x, toPt.y - origin.y) > 1 ? toPt : fromPt;
          const ang = Math.atan2(dirTarget.y - origin.y, dirTarget.x - origin.x);
          const spanDist = Math.max(
            geom.cellSize * 0.8,
            Math.hypot(dirTarget.x - origin.x, dirTarget.y - origin.y)
          );

          ctx.save();
          ctx.lineCap = 'round';

          // Directional hydraulic shockwave cone arcs sweeping forward
          for (let w = 0; w < 3; w += 1) {
            const waveP = Math.max(0, Math.min(1, progress * 1.35 - w * 0.15));
            if (waveP <= 0 || waveP >= 1) continue;
            const rad = geom.cellSize * 0.28 + spanDist * waveP * 0.95;
            ctx.globalAlpha = (1 - waveP) * alpha * 0.88;
            ctx.strokeStyle = w === 0 ? '#FEF08A' : p.isCrush ? '#FACC15' : '#FBBF24';
            ctx.lineWidth = (3.5 - w * 0.8) * (1 - waveP) + 1.2;
            ctx.beginPath();
            ctx.arc(origin.x, origin.y, rad, ang - 0.52, ang + 0.52);
            ctx.stroke();
          }

          // Twin parallel kinetic motion streaks along push path
          const nx = -Math.sin(ang);
          const ny = Math.cos(ang);
          const offset = geom.cellSize * 0.14;
          ctx.globalAlpha = alpha * 0.72;
          ctx.strokeStyle = p.isCrush ? '#FEF08A' : '#FDE047';
          ctx.lineWidth = 2.2 * alpha + 0.8;
          for (const sign of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(origin.x + nx * offset * sign, origin.y + ny * offset * sign);
            ctx.lineTo(dirTarget.x + nx * offset * sign, dirTarget.y + ny * offset * sign);
            ctx.stroke();
          }

          // Expanding impact shock ring & crush starburst at destination
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = p.isCrush ? '#FEF08A' : '#F59E0B';
          ctx.lineWidth = 2.6 * alpha + 1;
          ctx.beginPath();
          ctx.arc(
            toPt.x,
            toPt.y,
            geom.cellSize * (p.isCrush ? 0.24 + progress * 0.62 : 0.18 + progress * 0.36),
            0,
            Math.PI * 2
          );
          ctx.stroke();

          if (p.isCrush) {
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.8 * alpha;
            for (let k = 0; k < 6; k += 1) {
              const sa = (k / 6) * Math.PI * 2 + progress * 0.8;
              const r0 = geom.cellSize * 0.12;
              const r1 = geom.cellSize * (0.28 + progress * 0.32);
              ctx.beginPath();
              ctx.moveTo(toPt.x + Math.cos(sa) * r0, toPt.y + Math.sin(sa) * r0);
              ctx.lineTo(toPt.x + Math.cos(sa) * r1, toPt.y + Math.sin(sa) * r1);
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        explosionsRef.current = explosionsRef.current.filter(
          (ex) => now - ex.createdAt < ex.delayMs + ex.durationMs
        );
        for (const ex of explosionsRef.current) {
          const elapsed = now - ex.createdAt - ex.delayMs;
          if (elapsed < 0) continue;
          const center = getCellCenter(geom, ex.center.r, ex.center.c);

          if (!ex.particlesSpawned) {
            ex.particlesSpawned = true;
            for (let i = 0; i < 16; i += 1) {
              const a = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
              const spd = 1.6 + Math.random() * 2.8;
              particlesRef.current.push({
                x: center.x,
                y: center.y,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                r: 2.2 + Math.random() * 2.6,
                color: i % 3 === 0 ? '#FDE047' : ex.color,
                life: 0,
                maxLife: 22,
                drag: 0.92,
              });
            }
          }

          const progress = Math.min(1, elapsed / ex.durationMs);
          const fade = 1 - progress;
          const isShockwave = ex.kind === 'shockwave';
          const isBarrel = ex.kind === 'barrel';
          const maxR = geom.cellSize * (isShockwave ? ex.radius * 1.15 : 1.6);
          ctx.save();

          if (isShockwave) {
            ctx.globalAlpha = fade * 0.22;
            ctx.fillStyle = '#22D3EE';
            ctx.beginPath();
            ctx.arc(center.x, center.y, maxR * Math.pow(progress, 0.72), 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#67E8F9';
            ctx.lineWidth = 4.2 * fade + 1.2;
            ctx.beginPath();
            ctx.arc(center.x, center.y, maxR * progress, 0, Math.PI * 2);
            ctx.stroke();

            ctx.globalAlpha = fade * 0.75;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2 * fade;
            ctx.beginPath();
            ctx.arc(center.x, center.y, maxR * Math.min(1.05, progress * 0.78), 0, Math.PI * 2);
            ctx.stroke();
          } else {
            // Molten fireball fill
            ctx.globalAlpha = fade * 0.28;
            ctx.fillStyle = ex.color;
            ctx.beginPath();
            ctx.arc(center.x, center.y, maxR * Math.pow(progress, 0.7), 0, Math.PI * 2);
            ctx.fill();

            // Blinding inner core flash during early detonation
            if (progress < 0.45) {
              const flashF = 1 - progress / 0.45;
              ctx.globalAlpha = flashF * 0.85;
              ctx.fillStyle = isBarrel ? '#FEF08A' : '#FEF9C3';
              ctx.beginPath();
              ctx.arc(center.x, center.y, geom.cellSize * (0.25 + progress * 0.7), 0, Math.PI * 2);
              ctx.fill();
            }

            // Primary fire shockwave ring
            ctx.globalAlpha = fade;
            ctx.strokeStyle = ex.color;
            ctx.lineWidth = 4.5 * fade + 1;
            ctx.beginPath();
            ctx.arc(center.x, center.y, maxR * progress, 0, Math.PI * 2);
            ctx.stroke();

            // Secondary outer pressure wave ring
            ctx.globalAlpha = fade * 0.6;
            ctx.strokeStyle = isBarrel ? '#FACC15' : '#FDBA74';
            ctx.lineWidth = 2 * fade;
            ctx.beginPath();
            ctx.arc(center.x, center.y, maxR * Math.min(1.15, progress * 1.2), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        for (let i = particlesRef.current.length - 1; i >= 0; i -= 1) {
          const p = particlesRef.current[i];
          p.x += p.vx;
          p.y += p.vy;
          if (p.drag) {
            p.vx *= p.drag;
            p.vy *= p.drag;
          }
          p.life += 1;
          if (p.life >= p.maxLife) {
            particlesRef.current.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = 1 - p.life / p.maxLife;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (1 - (p.life / p.maxLife) * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        floatsRef.current = floatsRef.current.filter((f) => now - f.createdAt < f.durationMs);
        for (const f of floatsRef.current) {
          const progress = (now - f.createdAt) / f.durationMs;
          const p = getCellCenter(geom, f.coord.r, f.coord.c);
          ctx.save();
          ctx.globalAlpha = 1 - Math.pow(progress, 2);
          ctx.font = `900 ${Math.max(11, Math.round(geom.cellSize * 0.26))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = '#090D16';
          ctx.lineWidth = 3;
          ctx.strokeText(f.text, p.x, p.y - progress * geom.cellSize * 0.48);
          ctx.fillStyle = f.color;
          ctx.fillText(f.text, p.x, p.y - progress * geom.cellSize * 0.48);
          ctx.restore();
        }

        rafId = requestAnimationFrame(render);
      };

      rafId = requestAnimationFrame(render);
      return () => cancelAnimationFrame(rafId);
    }, []);

    return (
      <div
        ref={containerRef}
        className="w-[min(95vw,560px)] lg:w-[560px] aspect-square select-none touch-none"
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block rounded-2xl shadow-[0_22px_50px_rgba(0,0,0,0.65)] cursor-pointer"
          onPointerDown={(e) => {
            const isTouch = e.pointerType === 'touch';
            const pt = clientToGridCoord(e.clientX, e.clientY, isTouch);
            if (!pt) return;
            pointerDownRef.current = {
              r: pt.r,
              c: pt.c,
              x: e.clientX,
              y: e.clientY,
              isTouch,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const isTouch = e.pointerType === 'touch';
            const pt = clientToGridCoord(e.clientX, e.clientY, isTouch);
            if (pt) onBoardPointerMove(pt.r, pt.c);
            else onBoardPointerLeave();

            const down = pointerDownRef.current;
            if (down && !down.moved && wavePhase === 'PREP' && !bombTargeting) {
              const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
              if (dist > 8) {
                const cell = board[down.r]?.[down.c];
                if (cell?.faction === 'unit') {
                  down.moved = true;
                  onBoardUnitDragStart({ r: down.r, c: down.c }, e.clientX, e.clientY, down.isTouch);
                }
              }
            }
          }}
          onPointerUp={(e) => {
            const down = pointerDownRef.current;
            pointerDownRef.current = null;
            const isTouch = e.pointerType === 'touch';
            const pt = clientToGridCoord(e.clientX, e.clientY, isTouch);
            if (down && !down.moved && pt) {
              onCellClick(pt.r, pt.c);
            }
          }}
          onPointerLeave={() => {
            pointerDownRef.current = null;
            onBoardPointerLeave();
          }}
        />
      </div>
    );
  }
);
BattlefieldCanvas.displayName = 'BattlefieldCanvas';
