import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import {
  canPlaceTileAt,
  canSwapCells,
  cloneBoard,
  GRID_SIZE,
} from '../game/engine';
import {
  BlockColor,
  Board,
  Cell,
  ClearPreviewEvaluation,
  Coord,
  Direction,
  HandTile,
  Language,
  TerrainGrid,
  TileEnchantment,
  TurnEndSummary,
  UnitType,
} from '../game/types';

export interface RamVisualStep {
  pushed: Array<{ from: Coord; to: Coord; cell: Cell }>;
  crushPoints: Coord[];
  hasCrush: boolean;
}

export interface CombatAnimPayload {
  id: string;
  unitType: UnitType | 'orbital';
  origin: Coord;
  direction?: Direction;
  enchant?: TileEnchantment;
  pulseRange?: number;
  preBoard: Board;
  postBoard: Board;
  flankBeams: Array<{ from: Coord; to: Coord }>;
  ramStep?: RamVisualStep;
  killCoords: Coord[];
  damageCoords: Coord[];
  blastCenters: Coord[];
  turnEndSummary: TurnEndSummary | null;
  totalPoints: number;
  wallCrushCount: number;
  fullPurgeTriggered: boolean;
}

export interface BattlefieldCanvasHandle {
  playCombatSequence: (payload: CombatAnimPayload) => void;
  playSpreadSequence: (preBoard: Board, postBoard: Board, summary: TurnEndSummary) => void;
  burstCells: (coords: Coord[], colors: Record<string, BlockColor>, intensity?: 'normal' | 'bomb') => void;
  clientToGridCoord: (clientX: number, clientY: number, isTouch: boolean) => Coord | null;
}

interface BattlefieldCanvasProps {
  board: Board;
  terrain: TerrainGrid;
  hoverCoord: Coord | null;
  activeTile: HandTile | null;
  previewEval: ClearPreviewEvaluation | null;
  threatCoords: Coord[];
  bombTargeting: boolean;
  bombHover: Coord | null;
  swapMode: boolean;
  swapSource: Coord | null;
  hasWallAnchor: boolean;
  hasSolarEcho: boolean;
  hasCrossBomb: boolean;
  purgeCounter: number;
  pulseRange: number;
  blightDanger: boolean;
  isDraggingTile: boolean;
  language: Language;
  onCellClick: (r: number, c: number) => void;
  onPlaceWithDirection?: (tileUid: string, r: number, c: number, dir?: Direction) => void;
  onRotateTileTo?: (tileUid: string, dir: Direction) => void;
  onBoardPointerMove: (r: number, c: number) => void;
  onBoardPointerLeave: () => void;
}

interface CanvasParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface ScorchDecal {
  r: number;
  c: number;
  createdAt: number;
  durationMs: number;
}

interface CanvasFloatText {
  x: number;
  y: number;
  text: string;
  subText?: string;
  color: string;
  createdAt: number;
  durationMs: number;
}

type AnimMachinePhase = 'IDLE' | 'ACTION' | 'SETTLE' | 'SPREAD';

interface ActiveSequence {
  kind: 'combat' | 'spread';
  startTime: number;
  actionMs: number;
  settleMs: number;
  spreadMs: number;
  payload?: CombatAnimPayload;
  spreadPreBoard?: Board;
  spreadPostBoard?: Board;
  spreadSummary?: TurnEndSummary;
  spreadSources: Array<{ from: Coord; to: Coord }>;
  particlesSpawned: boolean;
  spreadParticlesSpawned: boolean;
}

interface SwipeAimState {
  pointerId: number;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  startCoord: Coord | null;
  activeDir: Direction | null;
  didSwipe: boolean;
  isTouch: boolean;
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

const DIR_DELTAS: Record<Direction, { dr: number; dc: number }> = {
  up: { dr: -1, dc: 0 },
  right: { dr: 0, dc: 1 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
};

const ALL_8_DIRS = [
  { dr: -1, dc: 0 },
  { dr: -1, dc: 1 },
  { dr: 0, dc: 1 },
  { dr: 1, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: -1 },
  { dr: 0, dc: -1 },
  { dr: -1, dc: -1 },
];

const ORTHO_DIRS = [
  { dr: -1, dc: 0 },
  { dr: 0, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 0, dc: -1 },
];

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE;
}

function easeOutCubic(t: number): number {
  const cl = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - cl, 3);
}

function easeInOutCubic(t: number): number {
  const cl = Math.max(0, Math.min(1, t));
  return cl < 0.5 ? 4 * cl * cl * cl : 1 - Math.pow(-2 * cl + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const cl = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(cl - 1, 3) + c1 * Math.pow(cl - 1, 2);
}

function getCellCenter(geom: BoardGeometry, r: number, c: number): { x: number; y: number } {
  return {
    x: geom.pad + (c + 0.5) * geom.cellSize,
    y: geom.pad + (r + 0.5) * geom.cellSize,
  };
}

function getCellTopLeft(geom: BoardGeometry, r: number, c: number): { x: number; y: number } {
  return {
    x: geom.pad + c * geom.cellSize,
    y: geom.pad + r * geom.cellSize,
  };
}

export function computeFlankBeams(
  board: Board,
  r: number,
  c: number,
  hasWallAnchor: boolean
): Array<{ from: Coord; to: Coord }> {
  const beams: Array<{ from: Coord; to: Coord }> = [];
  for (const d of ALL_8_DIRS) {
    let nr = r + d.dr;
    let nc = c + d.dc;
    let trappedCount = 0;
    while (inBounds(nr, nc)) {
      const cell = board[nr][nc];
      if (!cell) break;
      if (cell.faction === 'blight') {
        trappedCount += 1;
        nr += d.dr;
        nc += d.dc;
        continue;
      }
      if (trappedCount > 0) {
        beams.push({ from: { r, c }, to: { r: nr, c: nc } });
      }
      break;
    }
    if (hasWallAnchor && !inBounds(nr, nc) && trappedCount > 0) {
      beams.push({
        from: { r, c },
        to: { r: nr - d.dr * 0.45, c: nc - d.dc * 0.45 },
      });
    }
  }
  return beams;
}

export function computeRamStep(
  board: Board,
  r: number,
  c: number,
  direction: Direction,
  hasSolarEcho: boolean
): RamVisualStep {
  const delta = DIR_DELTAS[direction];
  const reach = hasSolarEcho ? 5 : 3;
  let firstHitIdx = -1;
  for (let step = 1; step <= reach; step += 1) {
    const nr = r + delta.dr * step;
    const nc = c + delta.dc * step;
    if (!inBounds(nr, nc)) break;
    if (board[nr][nc] !== null) {
      firstHitIdx = step;
      break;
    }
  }
  if (firstHitIdx === -1) {
    return { pushed: [], crushPoints: [], hasCrush: false };
  }
  const chain: Coord[] = [];
  let step = firstHitIdx;
  while (chain.length < 3) {
    const nr = r + delta.dr * step;
    const nc = c + delta.dc * step;
    if (!inBounds(nr, nc) || board[nr][nc] === null) break;
    chain.push({ r: nr, c: nc });
    step += 1;
  }
  const endR = r + delta.dr * step;
  const endC = c + delta.dc * step;
  const canSlide = inBounds(endR, endC) && board[endR][endC] === null;
  if (canSlide) {
    return {
      pushed: chain
        .map((pt) => {
          const cell = board[pt.r][pt.c];
          if (!cell) return null;
          return {
            from: pt,
            to: { r: pt.r + delta.dr, c: pt.c + delta.dc },
            cell,
          };
        })
        .filter((x): x is { from: Coord; to: Coord; cell: Cell } => x !== null),
      crushPoints: [],
      hasCrush: false,
    };
  }
  const crushPoints = [...chain];
  if (inBounds(endR, endC) && board[endR][endC] !== null) {
    crushPoints.push({ r: endR, c: endC });
  }
  return {
    pushed: [],
    crushPoints,
    hasCrush: true,
  };
}

function findSpreadSources(preBoard: Board, infectedCoords: Coord[]): Array<{ from: Coord; to: Coord }> {
  const sources: Array<{ from: Coord; to: Coord }> = [];
  for (const pt of infectedCoords) {
    let found: Coord | null = null;
    for (const d of ORTHO_DIRS) {
      const nr = pt.r + d.dr;
      const nc = pt.c + d.dc;
      if (inBounds(nr, nc) && preBoard[nr][nc]?.faction === 'blight') {
        found = { r: nr, c: nc };
        if (preBoard[nr][nc]?.blightKind === 'hive') break;
      }
    }
    if (!found) {
      // Fallback nearest blight (for example after Plague Gale shift)
      let bestDist = 999;
      for (let rr = 0; rr < GRID_SIZE; rr += 1) {
        for (let cc = 0; cc < GRID_SIZE; cc += 1) {
          if (preBoard[rr][cc]?.faction === 'blight') {
            const dist = Math.abs(rr - pt.r) + Math.abs(cc - pt.c);
            if (dist < bestDist) {
              bestDist = dist;
              found = { r: rr, c: cc };
            }
          }
        }
      }
    }
    if (found) {
      sources.push({ from: found, to: pt });
    }
  }
  return sources;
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

function getEnchantAccent(enchant?: TileEnchantment): string | null {
  if (enchant === 'bomb') return '#FB7185';
  if (enchant === 'gilded') return '#FACC15';
  if (enchant === 'glass') return '#38BDF8';
  if (enchant === 'prism') return '#C084FC';
  return null;
}

// =========================================================================
// LAYER 1: TACTICAL FORTIFICATION CHASSIS & EMBEDDED LANDMARKS
// =========================================================================
function drawLayer1Chassis(
  ctx: CanvasRenderingContext2D,
  geom: BoardGeometry,
  terrain: TerrainGrid,
  hasCrossBomb: boolean,
  purgeCounter: number,
  timeSec: number
) {
  const { size, pad, boardPx, cellSize } = geom;

  // Outer armored fortress bezel
  ctx.fillStyle = '#0F151E';
  roundRectPath(ctx, 0, 0, size, size, 16);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 1, 1, size - 2, size - 2, 15);
  ctx.stroke();

  // Corner defense rivets
  const rivetOffset = Math.max(6, pad * 0.48);
  const rivetCoords = [
    [rivetOffset, rivetOffset],
    [size - rivetOffset, rivetOffset],
    [rivetOffset, size - rivetOffset],
    [size - rivetOffset, size - rivetOffset],
  ];
  for (const [rx, ry] of rivetCoords) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#475569';
    ctx.fill();
  }

  // Inner tactical plate recessed tray
  ctx.fillStyle = '#151B26';
  roundRectPath(ctx, pad - 3, pad - 3, boardPx + 6, boardPx + 6, 10);
  ctx.fill();

  // Subtle floor grid tiles + embedded terrain landmarks (mult_x2, gold_vein)
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const { x, y } = getCellTopLeft(geom, r, c);
      const inset = 1.2;
      const w = cellSize - inset * 2;
      const h = cellSize - inset * 2;
      const isAlt = (r + c) % 2 === 0;

      // Machined steel slate tile surface
      ctx.fillStyle = isAlt ? '#1D2432' : '#1A202D';
      roundRectPath(ctx, x + inset, y + inset, w, h, 4);
      ctx.fill();

      // Subtle upper bevel highlight & lower shadow seam
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + inset + 3, y + inset + 0.5);
      ctx.lineTo(x + inset + w - 3, y + inset + 0.5);
      ctx.stroke();

      // Center micro crosshair dot
      const cx = x + cellSize / 2;
      const cy = y + cellSize / 2;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.fillRect(cx - 1, cy - 1, 2, 2);

      const tType = terrain[r]?.[c];
      if (tType === 'mult_x2') {
        // Embedded glowing cyan arcane circuit inlaid flush into steel plate
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 3.1 + r + c);
        ctx.save();
        ctx.translate(cx, cy);
        const rad = cellSize * 0.34;
        ctx.beginPath();
        ctx.moveTo(0, -rad);
        ctx.lineTo(rad, 0);
        ctx.lineTo(0, rad);
        ctx.lineTo(-rad, 0);
        ctx.closePath();
        ctx.fillStyle = `rgba(14, 165, 233, ${0.14 + pulse * 0.08})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.55 + pulse * 0.3})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Circuit corner leads
        ctx.beginPath();
        ctx.moveTo(-rad * 0.72, -rad * 0.72);
        ctx.lineTo(-rad * 0.42, -rad * 0.42);
        ctx.moveTo(rad * 0.72, -rad * 0.72);
        ctx.lineTo(rad * 0.42, -rad * 0.42);
        ctx.moveTo(-rad * 0.72, rad * 0.72);
        ctx.lineTo(-rad * 0.42, rad * 0.42);
        ctx.moveTo(rad * 0.72, rad * 0.72);
        ctx.lineTo(rad * 0.42, rad * 0.42);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.fillStyle = '#BAE6FD';
        ctx.font = `800 ${Math.max(10, Math.round(cellSize * 0.27))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('×2', 0, 1);
        ctx.restore();
      } else if (tType === 'gold_vein') {
        // Embedded glowing molten gold ore veins etched into floor
        const shimmer = 0.65 + 0.35 * Math.sin(timeSec * 2.7 + r * 1.4 + c);
        ctx.save();
        ctx.translate(cx, cy);
        const s = cellSize * 0.38;
        ctx.fillStyle = `rgba(245, 158, 11, ${0.12 + shimmer * 0.08})`;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.88, 0, Math.PI * 2);
        ctx.fill();

        // Jagged crystal ore vein lines
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.65 + shimmer * 0.3})`;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-s * 0.78, s * 0.38);
        ctx.lineTo(-s * 0.25, -s * 0.14);
        ctx.lineTo(s * 0.22, s * 0.16);
        ctx.lineTo(s * 0.75, -s * 0.42);
        ctx.moveTo(-s * 0.25, -s * 0.14);
        ctx.lineTo(-s * 0.05, -s * 0.68);
        ctx.stroke();

        ctx.fillStyle = '#FDE68A';
        ctx.font = `800 ${Math.max(9, Math.round(cellSize * 0.23))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+2g', 0, s * 0.56);
        ctx.restore();
      }

      // Orbital Strike center 3x3 readiness subtle laser bracket
      if (hasCrossBomb && r >= 2 && r <= 4 && c >= 2 && c <= 4) {
        const isArmed = purgeCounter % 3 === 2;
        ctx.strokeStyle = isArmed
          ? `rgba(251, 113, 133, ${0.42 + 0.22 * Math.sin(timeSec * 5)})`
          : 'rgba(251, 113, 133, 0.14)';
        ctx.lineWidth = isArmed ? 1.5 : 1;
        ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
      }
    }
  }
}

// =========================================================================
// LAYER 2: BLIGHT CORRUPTION GROUND STAINS, HYPHAE & SPREAD THREAT WARNINGS
// =========================================================================
function drawLayer2BlightAndThreats(
  ctx: CanvasRenderingContext2D,
  geom: BoardGeometry,
  renderBoard: Board,
  threatCoords: Coord[],
  blightDanger: boolean,
  animPhase: AnimMachinePhase,
  spreadProgress: number,
  spreadSources: Array<{ from: Coord; to: Coord }>,
  infectedCoords: Coord[],
  blockedCoords: Coord[],
  timeSec: number
) {
  const { size, pad, boardPx, cellSize } = geom;

  const infectedKeySet = new Set(infectedCoords.map((pt) => `${pt.r},${pt.c}`));

  // 1. Dark purple/obsidian corruption stain + organic hyphae seepage beneath blight tiles
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = renderBoard[r]?.[c];
      if (!cell || cell.faction !== 'blight') continue;
      if (animPhase === 'SPREAD' && infectedKeySet.has(`${r},${c}`) && spreadProgress < 0.65) {
        continue;
      }
      const stainAlpha =
        animPhase === 'SPREAD' && infectedKeySet.has(`${r},${c}`)
          ? Math.min(1, (spreadProgress - 0.65) / 0.35)
          : 1;
      const { x, y } = getCellTopLeft(geom, r, c);
      const { x: cx, y: cy } = getCellCenter(geom, r, c);

      ctx.save();
      ctx.globalAlpha = stainAlpha;
      // Deep necrotic violet ground patch
      const grad = ctx.createRadialGradient(cx, cy, cellSize * 0.08, cx, cy, cellSize * 0.6);
      grad.addColorStop(0, 'rgba(88, 28, 135, 0.72)');
      grad.addColorStop(0.65, 'rgba(59, 7, 100, 0.56)');
      grad.addColorStop(1, 'rgba(30, 10, 54, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - cellSize * 0.12, y - cellSize * 0.12, cellSize * 1.24, cellSize * 1.24);

      // Creeping hyphae tendrils oozing subtly across borders
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      const sway = Math.sin(timeSec * 2.2 + r * 1.7 + c * 2.3) * 2.2;
      for (let i = 0; i < 4; i += 1) {
        const angle = (i * Math.PI) / 2 + 0.4 + ((r + c) % 2) * 0.25;
        const reach = cellSize * 0.48;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(
          cx + Math.cos(angle + 0.25) * reach * 0.55 + sway,
          cy + Math.sin(angle + 0.25) * reach * 0.55,
          cx + Math.cos(angle) * reach,
          cy + Math.sin(angle) * reach
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 2. Breathing next-turn spread warnings (IDLE / PREVIEW)
  if (animPhase !== 'SPREAD') {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.2);
    for (const pt of threatCoords) {
      const { x: cx, y: cy } = getCellCenter(geom, pt.r, pt.c);
      const rOuter = cellSize * (0.14 + pulse * 0.045);

      ctx.beginPath();
      ctx.arc(cx, cy, rOuter * 1.45, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(168, 85, 247, ${0.12 + pulse * 0.14})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, rOuter * 0.58, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(216, 180, 254, ${0.55 + pulse * 0.35})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(126, 34, 206, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  } else {
    // 3. Staged Blight Spread Animation:
    // Phase 0..0.44: Blink threatened target beacons brightly
    // Phase 0.44..1.0: Shoot dark-purple organic tendrils from source -> target
    const blinkT = Math.min(1, spreadProgress / 0.44);
    const blinkFlash = 0.5 + 0.5 * Math.sin(blinkT * Math.PI * 4);
    for (const pt of infectedCoords) {
      const { x: cx, y: cy } = getCellCenter(geom, pt.r, pt.c);
      ctx.beginPath();
      ctx.arc(cx, cy, cellSize * (0.24 + blinkFlash * 0.08), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(192, 132, 252, ${0.28 + blinkFlash * 0.35})`;
      ctx.fill();
      ctx.strokeStyle = '#E879F9';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Blocked friendly unit shield flare
    for (const bPt of blockedCoords) {
      const { x: cx, y: cy } = getCellCenter(geom, bPt.r, bPt.c);
      ctx.beginPath();
      ctx.arc(cx, cy, cellSize * 0.44, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.55 + blinkFlash * 0.4})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    if (spreadProgress > 0.42) {
      const tendrilT = easeInOutCubic((spreadProgress - 0.42) / 0.58);
      for (const link of spreadSources) {
        const p1 = getCellCenter(geom, link.from.r, link.from.c);
        const p2 = getCellCenter(geom, link.to.r, link.to.c);
        const curX = p1.x + (p2.x - p1.x) * tendrilT;
        const curY = p1.y + (p2.y - p1.y) * tendrilT;
        const mx = (p1.x + curX) / 2 + (link.from.r - link.to.r) * 6;
        const my = (p1.y + curY) / 2 + (link.to.c - link.from.c) * 6;

        ctx.strokeStyle = '#6B21A8';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(mx, my, curX, curY);
        ctx.stroke();

        ctx.strokeStyle = '#D8B4FE';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(mx, my, curX, curY);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(curX, curY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#F0ABFC';
        ctx.fill();
      }
    }
  }

  // 4. Perimeter critical Blight overload alert glow (when >= 21/30)
  if (blightDanger) {
    const alertPulse = 0.45 + 0.55 * Math.sin(timeSec * 5.2);
    ctx.save();
    ctx.strokeStyle = `rgba(225, 29, 72, ${0.38 + alertPulse * 0.42})`;
    ctx.lineWidth = 4;
    roundRectPath(ctx, pad - 4, pad - 4, boardPx + 8, boardPx + 8, 11);
    ctx.stroke();

    // Inner violet-crimson edge danger vignette
    const edgeGrad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      boardPx * 0.36,
      size / 2,
      size / 2,
      size * 0.72
    );
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, `rgba(190, 24, 93, ${0.14 + alertPulse * 0.12})`);
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }
}

// =========================================================================
// LAYER 3: ROW-SORTED ENTITIES WITH DISTINCT SILHOUETTES & SHIELD RINGS
// =========================================================================
function drawShieldSegments(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  shieldHp: number,
  maxShield: number,
  ringColor: string
) {
  const total = Math.max(1, maxShield);
  const gap = 0.24;
  const arcSpan = (Math.PI * 2) / total;
  for (let i = 0; i < total; i += 1) {
    const startA = -Math.PI / 2 + i * arcSpan + gap / 2;
    const endA = -Math.PI / 2 + (i + 1) * arcSpan - gap / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startA, endA);
    if (i < shieldHp) {
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.8;
    } else {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.6;
    }
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function drawUnitSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellSize: number,
  unitType: UnitType,
  direction: Direction,
  shieldHp: number,
  maxShield: number,
  enchant: TileEnchantment | undefined,
  alpha: number,
  thrustOffset: number,
  timeSec: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const s = cellSize * 0.88;

  // Ground drop shadow for 2.5D depth
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.34, s * 0.36, s * 0.14, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(5, 8, 15, 0.58)';
  ctx.fill();

  // Enchantment ring integrated at base
  const enchColor = getEnchantAccent(enchant);
  if (enchColor) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.45, 0, Math.PI * 2);
    ctx.strokeStyle = enchColor;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.restore();
  }

  // Outer shield segments (for persistent units)
  if (unitType !== 'blast') {
    const shieldTint =
      unitType === 'ram'
        ? '#FDE047'
        : unitType === 'flank'
        ? '#4ADE80'
        : '#38BDF8';
    drawShieldSegments(ctx, cx, cy, s * 0.43, shieldHp, maxShield, shieldTint);
  }

  if (unitType === 'ram') {
    // Tracked yellow engineering bulldozer with forward hydraulic blade
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(DIR_ANGLES[direction]);

    // Treads
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.3;
    roundRectPath(ctx, -s * 0.33, -s * 0.31, s * 0.46, s * 0.13, 2);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, -s * 0.33, s * 0.18, s * 0.46, s * 0.13, 2);
    ctx.fill();
    ctx.stroke();

    // Armored hull
    ctx.fillStyle = '#EAB308';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.2);
    ctx.lineTo(s * 0.1, -s * 0.2);
    ctx.lineTo(s * 0.18, -s * 0.13);
    ctx.lineTo(s * 0.18, s * 0.13);
    ctx.lineTo(s * 0.1, s * 0.2);
    ctx.lineTo(-s * 0.3, s * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cabin hatch + forward arrow
    ctx.fillStyle = '#FEF08A';
    roundRectPath(ctx, -s * 0.22, -s * 0.12, s * 0.24, s * 0.24, 2);
    ctx.fill();
    ctx.strokeStyle = '#713F12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, -s * 0.06);
    ctx.lineTo(-s * 0.04, 0);
    ctx.lineTo(-s * 0.14, s * 0.06);
    ctx.stroke();

    // Hydraulic piston + curved heavy bulldozer blade (lunges with thrustOffset!)
    const lunge = thrustOffset * s * 0.28;
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(s * 0.15, -s * 0.14, s * 0.11 + lunge, s * 0.07);
    ctx.fillRect(s * 0.15, s * 0.07, s * 0.11 + lunge, s * 0.07);

    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(s * 0.24 + lunge, -s * 0.33);
    ctx.quadraticCurveTo(s * 0.39 + lunge, 0, s * 0.24 + lunge, s * 0.33);
    ctx.lineTo(s * 0.33 + lunge, s * 0.3);
    ctx.quadraticCurveTo(s * 0.46 + lunge, 0, s * 0.33 + lunge, -s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  } else if (unitType === 'flank') {
    // Tripod-anchored green sentinel turret with rotating optic lens
    ctx.save();
    ctx.translate(cx, cy);

    // 3 armored stabilizer legs
    ctx.fillStyle = '#14532D';
    ctx.strokeStyle = '#86EFAC';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(-s * 0.08, -s * 0.16);
      ctx.lineTo(s * 0.08, -s * 0.16);
      ctx.lineTo(0, -s * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Hex turret housing
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = Math.cos(a) * s * 0.24;
      const py = Math.sin(a) * s * 0.24;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#16A34A';
    ctx.fill();
    ctx.strokeStyle = '#052E16';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner glowing optic lens
    const sweep = Math.sin(timeSec * 2.4) * 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = '#4ADE80';
    ctx.fill();
    ctx.strokeStyle = '#052E16';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(Math.cos(sweep) * s * 0.02, Math.sin(sweep) * s * 0.02, s * 0.055, 0, Math.PI * 2);
    ctx.fillStyle = '#ECFDF5';
    ctx.fill();

    ctx.restore();
  } else if (unitType === 'pulse') {
    // Blue energy pylon tower with concentric reactor rings
    ctx.save();
    ctx.translate(cx, cy);

    // Side stabilizer fins
    ctx.fillStyle = '#0369A1';
    ctx.strokeStyle = '#082F49';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, s * 0.22);
    ctx.lineTo(-s * 0.13, -s * 0.04);
    ctx.lineTo(-s * 0.07, s * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(s * 0.28, s * 0.22);
    ctx.lineTo(s * 0.13, -s * 0.04);
    ctx.lineTo(s * 0.07, s * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central tapered spire
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, s * 0.28);
    ctx.lineTo(-s * 0.07, -s * 0.18);
    ctx.lineTo(s * 0.07, -s * 0.18);
    ctx.lineTo(s * 0.12, s * 0.28);
    ctx.closePath();
    ctx.fillStyle = '#0284C7';
    ctx.fill();
    ctx.strokeStyle = '#082F49';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Pulsing concentric arc rings around top emitter
    const ringPulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5);
    ctx.beginPath();
    ctx.arc(0, -s * 0.17, s * (0.17 + ringPulse * 0.04), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -s * 0.17, s * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = '#38BDF8';
    ctx.fill();
    ctx.strokeStyle = '#082F49';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -s * 0.17, s * 0.048, 0, Math.PI * 2);
    ctx.fillStyle = '#F0F9FF';
    ctx.fill();

    ctx.restore();
  } else {
    // Red alchemical throwable bomb with bubbling core & sparked fuse
    ctx.save();
    ctx.translate(cx, cy);

    // Fuse wire + spark
    ctx.beginPath();
    ctx.moveTo(s * 0.05, -s * 0.22);
    ctx.quadraticCurveTo(s * 0.18, -s * 0.36, s * 0.27, -s * 0.28);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    const sparkR = s * (0.06 + 0.025 * Math.sin(timeSec * 14));
    ctx.beginPath();
    ctx.arc(s * 0.27, -s * 0.28, sparkR, 0, Math.PI * 2);
    ctx.fillStyle = '#F97316';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s * 0.27, -s * 0.28, sparkR * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FEF9C3';
    ctx.fill();

    // Metallic collar
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, -s * 0.1, -s * 0.24, s * 0.2, s * 0.09, 2);
    ctx.fill();
    ctx.stroke();

    // Sphere flask
    ctx.beginPath();
    ctx.arc(0, s * 0.05, s * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#E11D48';
    ctx.fill();
    ctx.strokeStyle = '#4C0519';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner glow
    ctx.beginPath();
    ctx.arc(-s * 0.07, -s * 0.02, s * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 228, 230, 0.75)';
    ctx.fill();

    ctx.restore();
  }

  ctx.restore();
}

function drawBlightSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cellSize: number,
  cell: Cell,
  scale: number,
  alpha: number,
  hitFlash: number,
  timeSec: number
) {
  const kind = cell.blightKind || 'spore';
  const hp = cell.hp || 1;
  const s = cellSize * 0.86 * scale;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);

  // Ground shadow
  ctx.beginPath();
  ctx.ellipse(0, s * 0.34, s * 0.35, s * 0.13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 4, 22, 0.6)';
  ctx.fill();

  if (kind === 'spore') {
    const breathe = 1 + 0.04 * Math.sin(timeSec * 3.4 + cx * 0.05);
    ctx.scale(breathe, breathe);

    // Fungal root skirt
    ctx.beginPath();
    ctx.moveTo(-s * 0.26, s * 0.18);
    ctx.quadraticCurveTo(0, s * 0.02, s * 0.26, s * 0.18);
    ctx.quadraticCurveTo(0, s * 0.34, -s * 0.26, s * 0.18);
    ctx.fillStyle = '#4C1D95';
    ctx.fill();

    // Bulbous spore sac
    ctx.beginPath();
    ctx.arc(0, -s * 0.02, s * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = hitFlash > 0 ? '#F5D0FE' : '#7E22CE';
    ctx.fill();
    ctx.strokeStyle = '#2E1065';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Toxic glowing pustules
    ctx.fillStyle = '#E9D5FF';
    ctx.beginPath();
    ctx.arc(-s * 0.09, -s * 0.09, s * 0.06, 0, Math.PI * 2);
    ctx.arc(s * 0.1, s * 0.02, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'thorn') {
    // Jagged spiked chitin carapace
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes * 2; i += 1) {
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const rad = i % 2 === 0 ? s * 0.39 : s * 0.23;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hitFlash > 0 ? '#F5D0FE' : '#4C1D95';
    ctx.fill();
    ctx.strokeStyle = '#1E0B3B';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner armored diamond plate
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.21);
    ctx.lineTo(s * 0.21, 0);
    ctx.lineTo(0, s * 0.21);
    ctx.lineTo(-s * 0.21, 0);
    ctx.closePath();
    ctx.fillStyle = '#7C3AED';
    ctx.fill();
    ctx.strokeStyle = '#DDD6FE';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Crisp HP badge inside core
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.max(11, Math.round(cellSize * 0.28))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(hp), 0, 1);
  } else {
    // Brood Hive Nest: towering spiky crown + pulsing nucleus + orbiting spore motes
    const pulse = 1 + 0.06 * Math.sin(timeSec * 4);
    ctx.beginPath();
    ctx.moveTo(-s * 0.33, s * 0.25);
    ctx.lineTo(-s * 0.22, -s * 0.12);
    ctx.lineTo(-s * 0.1, -s * 0.02);
    ctx.lineTo(0, -s * 0.36);
    ctx.lineTo(s * 0.1, -s * 0.02);
    ctx.lineTo(s * 0.22, -s * 0.12);
    ctx.lineTo(s * 0.33, s * 0.25);
    ctx.closePath();
    ctx.fillStyle = hitFlash > 0 ? '#F5D0FE' : '#3B0764';
    ctx.fill();
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Orbiting spore motes
    for (let i = 0; i < 3; i += 1) {
      const a = timeSec * 2.1 + (i * Math.PI * 2) / 3;
      const mx = Math.cos(a) * s * 0.35;
      const my = Math.sin(a) * s * 0.22 - s * 0.05;
      ctx.beginPath();
      ctx.arc(mx, my, s * 0.045, 0, Math.PI * 2);
      ctx.fillStyle = '#F0ABFC';
      ctx.fill();
    }

    // Pulsing hive nucleus
    ctx.beginPath();
    ctx.arc(0, s * 0.04, s * 0.17 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = '#A855F7';
    ctx.fill();
    ctx.strokeStyle = '#FAF5FF';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.max(11, Math.round(cellSize * 0.29))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(hp), 0, s * 0.05);
  }

  ctx.restore();
}

export const BattlefieldCanvas = React.forwardRef<BattlefieldCanvasHandle, BattlefieldCanvasProps>(
  (
    {
      board,
      terrain,
      hoverCoord,
      activeTile,
      previewEval,
      threatCoords,
      bombTargeting,
      bombHover,
      swapMode,
      swapSource,
      hasWallAnchor,
      hasSolarEcho,
      hasCrossBomb,
      purgeCounter,
      pulseRange,
      blightDanger,
      isDraggingTile,
      language,
      onCellClick,
      onPlaceWithDirection,
      onRotateTileTo,
      onBoardPointerMove,
      onBoardPointerLeave,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const geomRef = useRef<BoardGeometry>({ size: 360, pad: 10, boardPx: 340, cellSize: 48.5 });

    // Latest props stored in ref for zero-lag requestAnimationFrame access
    const propsRef = useRef({
      board,
      terrain,
      hoverCoord,
      activeTile,
      previewEval,
      threatCoords,
      bombTargeting,
      bombHover,
      swapMode,
      swapSource,
      hasWallAnchor,
      hasSolarEcho,
      hasCrossBomb,
      purgeCounter,
      pulseRange,
      blightDanger,
      isDraggingTile,
      language,
    });
    propsRef.current = {
      board,
      terrain,
      hoverCoord,
      activeTile,
      previewEval,
      threatCoords,
      bombTargeting,
      bombHover,
      swapMode,
      swapSource,
      hasWallAnchor,
      hasSolarEcho,
      hasCrossBomb,
      purgeCounter,
      pulseRange,
      blightDanger,
      isDraggingTile,
      language,
    };

    const particlesRef = useRef<CanvasParticle[]>([]);
    const scorchRef = useRef<ScorchDecal[]>([]);
    const floatTextsRef = useRef<CanvasFloatText[]>([]);
    const activeSeqRef = useRef<ActiveSequence | null>(null);
    const swipeAimRef = useRef<SwipeAimState | null>(null);
    const swipePreviewDirRef = useRef<Direction | null>(null);
    const reducedMotionRef = useRef<boolean>(false);

    useEffect(() => {
      if (typeof window !== 'undefined' && window.matchMedia) {
        reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }
    }, []);

    const spawnBurstParticles = (
      coords: Coord[],
      colors: Record<string, BlockColor>,
      intensity: 'normal' | 'bomb' = 'normal'
    ) => {
      if (reducedMotionRef.current) return;
      const geom = geomRef.current;
      const countPerCell = intensity === 'bomb' ? 14 : 9;
      for (const pt of coords) {
        const { x: cx, y: cy } = getCellCenter(geom, pt.r, pt.c);
        const cKey = `${pt.r},${pt.c}`;
        const palette =
          colors[cKey] === 'red' || intensity === 'bomb'
            ? ['#FB7185', '#F97316', '#FDE047', '#C084FC']
            : ['#A855F7', '#E879F9', '#38BDF8', '#4ADE80'];
        for (let i = 0; i < countPerCell; i += 1) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (intensity === 'bomb' ? 95 : 65) + Math.random() * 115;
          particlesRef.current.push({
            x: cx + (Math.random() - 0.5) * geom.cellSize * 0.35,
            y: cy + (Math.random() - 0.5) * geom.cellSize * 0.35,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 24,
            radius: (intensity === 'bomb' ? 3.8 : 2.8) + Math.random() * 2.4,
            color: palette[i % palette.length],
            alpha: 1,
            life: 0,
            maxLife: 0.36 + Math.random() * 0.22,
            gravity: 220,
          });
        }
      }
    };

    const clientToGridCoord = (clientX: number, clientY: number, isTouch: boolean): Coord | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const geom = geomRef.current;
      const liftY = isTouch ? 48 : 0;
      const localX = ((clientX - rect.left) / Math.max(1, rect.width)) * geom.size;
      const localY = ((clientY - liftY - rect.top) / Math.max(1, rect.height)) * geom.size;
      const c = Math.floor((localX - geom.pad) / geom.cellSize);
      const r = Math.floor((localY - geom.pad) / geom.cellSize);
      if (!inBounds(r, c)) return null;
      return { r, c };
    };

    useImperativeHandle(ref, () => ({
      playCombatSequence: (payload: CombatAnimPayload) => {
        if (reducedMotionRef.current) {
          return;
        }
        const hasSpread = Boolean(
          payload.turnEndSummary &&
            (payload.turnEndSummary.infectedCoords.length > 0 ||
              payload.turnEndSummary.blockedCoords.length > 0 ||
              payload.turnEndSummary.gravityShifted)
        );
        const now = performance.now();
        for (const bc of payload.blastCenters) {
          scorchRef.current.push({
            r: bc.r,
            c: bc.c,
            createdAt: now,
            durationMs: 3600,
          });
        }
        const spreadSources = payload.turnEndSummary
          ? findSpreadSources(payload.postBoard, payload.turnEndSummary.infectedCoords)
          : [];

        activeSeqRef.current = {
          kind: 'combat',
          startTime: now,
          actionMs: 240,
          settleMs: 190,
          spreadMs: hasSpread ? 380 : 0,
          payload,
          spreadSources,
          particlesSpawned: false,
          spreadParticlesSpawned: false,
        };
      },
      playSpreadSequence: (preBoard: Board, postBoard: Board, summary: TurnEndSummary) => {
        if (reducedMotionRef.current) return;
        const spreadSources = findSpreadSources(preBoard, summary.infectedCoords);
        activeSeqRef.current = {
          kind: 'spread',
          startTime: performance.now(),
          actionMs: 0,
          settleMs: 0,
          spreadMs: 380,
          spreadPreBoard: preBoard,
          spreadPostBoard: postBoard,
          spreadSummary: summary,
          spreadSources,
          particlesSpawned: true,
          spreadParticlesSpawned: false,
        };
      },
      burstCells: spawnBurstParticles,
      clientToGridCoord,
    }));

    // ResizeObserver for sharp Retina/DPR backing store
    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const updateSize = () => {
        const rect = container.getBoundingClientRect();
        const size = Math.max(240, Math.round(rect.width));
        const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
        const pad = Math.max(10, Math.round(size * 0.026));
        const boardPx = size - pad * 2;
        geomRef.current = {
          size,
          pad,
          boardPx,
          cellSize: boardPx / GRID_SIZE,
        };
      };

      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(container);
      window.addEventListener('resize', updateSize);
      return () => {
        ro.disconnect();
        window.removeEventListener('resize', updateSize);
      };
    }, []);

    // Preview computation memoized cleanly for non-drag & drag hovers
    const previewFlankBeams = useMemo(() => {
      if (!activeTile || !hoverCoord || activeTile.unitType !== 'flank') return [];
      if (!canPlaceTileAt(board, hoverCoord.r, hoverCoord.c)) return [];
      return computeFlankBeams(board, hoverCoord.r, hoverCoord.c, hasWallAnchor);
    }, [activeTile, board, hasWallAnchor, hoverCoord]);

    const previewRamStep = useMemo(() => {
      if (!activeTile || !hoverCoord || activeTile.unitType !== 'ram') return null;
      if (!canPlaceTileAt(board, hoverCoord.r, hoverCoord.c)) return null;
      return computeRamStep(board, hoverCoord.r, hoverCoord.c, activeTile.direction, hasSolarEcho);
    }, [activeTile, board, hasSolarEcho, hoverCoord]);

    const previewAuxRef = useRef({ previewFlankBeams, previewRamStep });
    previewAuxRef.current = { previewFlankBeams, previewRamStep };

    // Unified 60fps requestAnimationFrame Canvas 2D Render Loop
    useEffect(() => {
      let rafId = 0;
      let lastFrameMs = performance.now();

      const render = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
        lastFrameMs = now;
        const timeSec = now / 1000;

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

        const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
        const geom = geomRef.current;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, geom.size, geom.size);

        const p = propsRef.current;
        const seq = activeSeqRef.current;

        // Evaluate Animation State Machine
        let animPhase: AnimMachinePhase = 'IDLE';
        let actionProgress = 0;
        let settleProgress = 0;
        let spreadProgress = 0;
        let renderBoard: Board = p.board;
        let spreadSources: Array<{ from: Coord; to: Coord }> = [];
        let spreadInfected: Coord[] = [];
        let spreadBlocked: Coord[] = [];

        if (seq) {
          const elapsed = now - seq.startTime;
          if (seq.kind === 'combat' && seq.payload) {
            const totalMs = seq.actionMs + seq.settleMs + seq.spreadMs;
            if (elapsed >= totalMs) {
              activeSeqRef.current = null;
            } else if (elapsed < seq.actionMs) {
              animPhase = 'ACTION';
              actionProgress = elapsed / seq.actionMs;
              renderBoard = seq.payload.preBoard;
            } else if (elapsed < seq.actionMs + seq.settleMs) {
              animPhase = 'SETTLE';
              settleProgress = (elapsed - seq.actionMs) / seq.settleMs;
              renderBoard = seq.payload.preBoard;
              if (!seq.particlesSpawned) {
                seq.particlesSpawned = true;
                const colors: Record<string, BlockColor> = {};
                for (const pt of seq.payload.killCoords) {
                  colors[`${pt.r},${pt.c}`] = 'red';
                }
                const isBoom =
                  seq.payload.unitType === 'blast' ||
                  seq.payload.unitType === 'orbital' ||
                  seq.payload.blastCenters.length > 0;
                spawnBurstParticles(seq.payload.killCoords, colors, isBoom ? 'bomb' : 'normal');
                if (seq.payload.ramStep?.hasCrush) {
                  spawnBurstParticles(seq.payload.ramStep.crushPoints, {}, 'normal');
                }
                if (seq.payload.totalPoints > 0) {
                  const pts =
                    seq.payload.killCoords.length > 0
                      ? seq.payload.killCoords
                      : seq.payload.damageCoords;
                  const avgR =
                    pts.length > 0
                      ? pts.reduce((a, v) => a + v.r, 0) / pts.length
                      : seq.payload.origin.r;
                  const avgC =
                    pts.length > 0
                      ? pts.reduce((a, v) => a + v.c, 0) / pts.length
                      : seq.payload.origin.c;
                  const center = getCellCenter(geom, avgR, avgC);
                  floatTextsRef.current.push({
                    x: Math.max(46, Math.min(geom.size - 46, center.x)),
                    y: Math.max(36, center.y - geom.cellSize * 0.25),
                    text: `+${seq.payload.totalPoints.toLocaleString()}`,
                    subText: seq.payload.fullPurgeTriggered
                      ? 'FULL PURGE!'
                      : seq.payload.wallCrushCount > 0
                      ? 'WALL CRUSH!'
                      : undefined,
                    color: seq.payload.fullPurgeTriggered
                      ? '#4ADE80'
                      : seq.payload.wallCrushCount > 0
                      ? '#FACC15'
                      : '#38BDF8',
                    createdAt: now,
                    durationMs: 920,
                  });
                }
              }
            } else {
              animPhase = 'SPREAD';
              spreadProgress = (elapsed - seq.actionMs - seq.settleMs) / Math.max(1, seq.spreadMs);
              renderBoard = spreadProgress > 0.85 ? p.board : seq.payload.postBoard;
              spreadSources = seq.spreadSources;
              spreadInfected = seq.payload.turnEndSummary?.infectedCoords ?? [];
              spreadBlocked = seq.payload.turnEndSummary?.blockedCoords ?? [];
            }
          } else if (seq.kind === 'spread' && seq.spreadPreBoard && seq.spreadSummary) {
            if (elapsed >= seq.spreadMs) {
              activeSeqRef.current = null;
            } else {
              animPhase = 'SPREAD';
              spreadProgress = elapsed / Math.max(1, seq.spreadMs);
              renderBoard = spreadProgress > 0.85 ? p.board : seq.spreadPreBoard;
              spreadSources = seq.spreadSources;
              spreadInfected = seq.spreadSummary.infectedCoords;
              spreadBlocked = seq.spreadSummary.blockedCoords;
            }
          }
        }

        // Update particles & scorch decals
        particlesRef.current = particlesRef.current.filter((pt) => {
          pt.life += dt;
          if (pt.life >= pt.maxLife) return false;
          pt.vy += pt.gravity * dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.alpha = Math.max(0, 1 - pt.life / pt.maxLife);
          return true;
        });

        scorchRef.current = scorchRef.current.filter(
          (dec) => now - dec.createdAt < dec.durationMs
        );
        floatTextsRef.current = floatTextsRef.current.filter(
          (ft) => now - ft.createdAt < ft.durationMs
        );

        // ===========================================================
        // DRAW LAYER 1: CHASSIS & GROUND LANDMARKS
        // ===========================================================
        drawLayer1Chassis(ctx, geom, p.terrain, p.hasCrossBomb, p.purgeCounter, timeSec);

        // ===========================================================
        // DRAW LAYER 2: BLIGHT CORRUPTION & THREAT WARNINGS
        // ===========================================================
        drawLayer2BlightAndThreats(
          ctx,
          geom,
          renderBoard,
          p.threatCoords,
          p.blightDanger,
          animPhase,
          spreadProgress,
          spreadSources,
          spreadInfected,
          spreadBlocked,
          timeSec
        );

        // Persistent ground scorch craters (between floor and entities)
        for (const dec of scorchRef.current) {
          const decAlpha = 1 - (now - dec.createdAt) / dec.durationMs;
          const { x: sx, y: sy } = getCellCenter(geom, dec.r, dec.c);
          const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, geom.cellSize * 1.45);
          grad.addColorStop(0, `rgba(15, 6, 4, ${0.58 * decAlpha})`);
          grad.addColorStop(0.55, `rgba(124, 45, 18, ${0.26 * decAlpha})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, geom.cellSize * 1.45, 0, Math.PI * 2);
          ctx.fill();
        }

        // ===========================================================
        // DRAW LAYER 3: ROW-SORTED ENTITIES (r = 0..6, c = 0..6)
        // ===========================================================
        const payload = seq?.kind === 'combat' ? seq.payload : undefined;
        const pushedFromSet = new Set<string>();
        const killSet = new Set<string>();
        const dmgSet = new Set<string>();

        if (payload && (animPhase === 'ACTION' || animPhase === 'SETTLE')) {
          if (payload.ramStep) {
            for (const m of payload.ramStep.pushed) {
              pushedFromSet.add(`${m.from.r},${m.from.c}`);
            }
          }
          for (const k of payload.killCoords) killSet.add(`${k.r},${k.c}`);
          for (const d of payload.damageCoords) dmgSet.add(`${d.r},${d.c}`);
        }

        // Swap-mode eligible neighbors
        const swapEligibleSet = new Set<string>();
        if (p.swapMode && p.swapSource) {
          for (const d of ORTHO_DIRS) {
            const nr = p.swapSource.r + d.dr;
            const nc = p.swapSource.c + d.dc;
            if (inBounds(nr, nc) && canSwapCells(p.board, p.swapSource, { r: nr, c: nc })) {
              swapEligibleSet.add(`${nr},${nc}`);
            }
          }
        }

        for (let r = 0; r < GRID_SIZE; r += 1) {
          for (let c = 0; c < GRID_SIZE; c += 1) {
            const key = `${r},${c}`;
            const { x: cx, y: cy } = getCellCenter(geom, r, c);

            // Swap source / neighbor rings
            if (p.swapMode && p.swapSource?.r === r && p.swapSource?.c === c) {
              ctx.strokeStyle = '#38BDF8';
              ctx.lineWidth = 2.4;
              ctx.strokeRect(
                geom.pad + c * geom.cellSize + 2,
                geom.pad + r * geom.cellSize + 2,
                geom.cellSize - 4,
                geom.cellSize - 4
              );
            } else if (swapEligibleSet.has(key)) {
              ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
              ctx.fillRect(
                geom.pad + c * geom.cellSize + 2,
                geom.pad + r * geom.cellSize + 2,
                geom.cellSize - 4,
                geom.cellSize - 4
              );
              ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
              ctx.lineWidth = 1.4;
              ctx.strokeRect(
                geom.pad + c * geom.cellSize + 2,
                geom.pad + r * geom.cellSize + 2,
                geom.cellSize - 4,
                geom.cellSize - 4
              );
            }

            // Skip cells actively sliding in ACTION/SETTLE (drawn below)
            if (pushedFromSet.has(key)) continue;

            const cell = renderBoard[r]?.[c];
            if (!cell) continue;

            let scale = 1;
            let alpha = 1;
            let shakeX = 0;
            let hitFlash = 0;

            if (animPhase === 'SETTLE' && killSet.has(key)) {
              scale = Math.max(0.05, 1 - easeOutCubic(settleProgress) * 0.9);
              alpha = Math.max(0, 1 - settleProgress * 1.15);
              hitFlash = 1;
            } else if (animPhase === 'SETTLE' && dmgSet.has(key)) {
              shakeX = Math.sin(settleProgress * Math.PI * 6) * 4 * (1 - settleProgress);
              hitFlash = 1 - settleProgress;
            } else if (animPhase === 'SPREAD' && spreadInfected.some((pt) => pt.r === r && pt.c === c)) {
              scale = easeOutBack(Math.min(1, Math.max(0, (spreadProgress - 0.65) / 0.35)));
            }

            if (cell.faction === 'unit' && cell.unitType) {
              drawUnitSilhouette(
                ctx,
                cx + shakeX,
                cy,
                geom.cellSize,
                cell.unitType,
                cell.direction || 'right',
                cell.shieldHp || 0,
                cell.maxShield || 2,
                cell.enchant,
                alpha,
                0,
                timeSec
              );
            } else {
              drawBlightSilhouette(
                ctx,
                cx + shakeX,
                cy,
                geom.cellSize,
                cell,
                scale,
                alpha,
                hitFlash,
                timeSec
              );
            }
          }
        }

        // Draw newly deployed unit & pushed sliding units during ACTION / SETTLE
        if (payload && (animPhase === 'ACTION' || animPhase === 'SETTLE')) {
          if (payload.unitType !== 'orbital') {
            const originCenter = getCellCenter(geom, payload.origin.r, payload.origin.c);
            const dropScale =
              animPhase === 'ACTION' ? easeOutBack(Math.min(1, actionProgress * 1.9)) : 1;
            const thrust =
              payload.unitType === 'ram' && animPhase === 'ACTION'
                ? Math.sin(Math.min(1, actionProgress * 1.25) * Math.PI)
                : 0;
            const fadeOutBlast =
              payload.unitType === 'blast' && animPhase === 'SETTLE'
                ? Math.max(0, 1 - settleProgress * 2)
                : 1;

            if (fadeOutBlast > 0.02) {
              drawUnitSilhouette(
                ctx,
                originCenter.x,
                originCenter.y,
                geom.cellSize * dropScale,
                payload.unitType,
                payload.direction || 'right',
                2,
                2,
                payload.enchant,
                fadeOutBlast,
                thrust,
                timeSec
              );
            }
          }

          if (payload.ramStep && payload.ramStep.pushed.length > 0) {
            const slideT =
              animPhase === 'ACTION' ? easeOutCubic(Math.min(1, actionProgress * 1.2)) : 1;
            for (const moved of payload.ramStep.pushed) {
              const fromPt = getCellCenter(geom, moved.from.r, moved.from.c);
              const toPt = getCellCenter(geom, moved.to.r, moved.to.c);
              const mx = fromPt.x + (toPt.x - fromPt.x) * slideT;
              const my = fromPt.y + (toPt.y - fromPt.y) * slideT;
              const keyTo = `${moved.to.r},${moved.to.c}`;
              const isKilled = animPhase === 'SETTLE' && killSet.has(keyTo);
              const isDamaged = animPhase === 'SETTLE' && dmgSet.has(keyTo);
              const shake = isDamaged
                ? Math.sin(settleProgress * Math.PI * 6) * 4 * (1 - settleProgress)
                : 0;
              const sc = isKilled ? Math.max(0.05, 1 - settleProgress * 0.9) : 1;
              const al = isKilled ? Math.max(0, 1 - settleProgress * 1.15) : 1;
              if (moved.cell.faction === 'unit' && moved.cell.unitType) {
                drawUnitSilhouette(
                  ctx,
                  mx,
                  my,
                  geom.cellSize,
                  moved.cell.unitType,
                  moved.cell.direction || 'right',
                  moved.cell.shieldHp || 0,
                  moved.cell.maxShield || 2,
                  moved.cell.enchant,
                  al,
                  0,
                  timeSec
                );
              } else {
                drawBlightSilhouette(
                  ctx,
                  mx + shake,
                  my,
                  geom.cellSize,
                  moved.cell,
                  sc,
                  al,
                  isDamaged ? 1 - settleProgress : 0,
                  timeSec
                );
              }
            }
          }
        }

        // ===========================================================
        // DRAW LAYER 4: PREVIEW, COMBAT FX, PARTICLES & FLOATING TEXT
        // ===========================================================

        // 4A. Orbital Bomb Targeting Reticle
        if (p.bombTargeting && p.bombHover) {
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              const nr = p.bombHover.r + dr;
              const nc = p.bombHover.c + dc;
              if (!inBounds(nr, nc)) continue;
              const { x, y } = getCellTopLeft(geom, nr, nc);
              ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
              ctx.fillRect(x + 2, y + 2, geom.cellSize - 4, geom.cellSize - 4);
              ctx.strokeStyle = '#FB7185';
              ctx.lineWidth = 1.8;
              ctx.strokeRect(x + 2, y + 2, geom.cellSize - 4, geom.cellSize - 4);
            }
          }
        }

        // 4B. Real-Time Placement Preview (hover or drag)
        const hover = p.hoverCoord;
        const tile = p.activeTile;
        if (hover && tile && !p.bombTargeting && !p.swapMode && animPhase === 'IDLE') {
          const valid = canPlaceTileAt(p.board, hover.r, hover.c);
          const { x: hx, y: hy } = getCellTopLeft(geom, hover.r, hover.c);
          const { x: hcx, y: hcy } = getCellCenter(geom, hover.r, hover.c);

          if (!valid) {
            ctx.fillStyle = 'rgba(225, 29, 72, 0.26)';
            ctx.fillRect(hx + 2, hy + 2, geom.cellSize - 4, geom.cellSize - 4);
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(hx + 8, hy + 8);
            ctx.lineTo(hx + geom.cellSize - 8, hy + geom.cellSize - 8);
            ctx.moveTo(hx + geom.cellSize - 8, hy + 8);
            ctx.lineTo(hx + 8, hy + geom.cellSize - 8);
            ctx.stroke();
          } else {
            const evalRes = p.previewEval;
            const { previewFlankBeams: beams, previewRamStep: ramPrev } = previewAuxRef.current;

            // Highlight target AoE cells
            if (evalRes) {
              for (const pt of evalRes.targetCoords) {
                const { x: tx, y: ty } = getCellTopLeft(geom, pt.r, pt.c);
                const isKill = evalRes.killCoords.some((k) => k.r === pt.r && k.c === pt.c);
                const isDmg = evalRes.damageCoords.some((d) => d.r === pt.r && d.c === pt.c);

                ctx.fillStyle = isKill
                  ? 'rgba(34, 197, 94, 0.24)'
                  : isDmg
                  ? 'rgba(250, 204, 21, 0.22)'
                  : 'rgba(56, 189, 248, 0.14)';
                roundRectPath(ctx, tx + 2, ty + 2, geom.cellSize - 4, geom.cellSize - 4, 4);
                ctx.fill();

                ctx.strokeStyle = isKill ? '#4ADE80' : isDmg ? '#FACC15' : 'rgba(125, 211, 252, 0.55)';
                ctx.lineWidth = isKill || isDmg ? 2 : 1.2;
                ctx.stroke();
              }
            }

            // Flank Preview Pincer Beams
            if (tile.unitType === 'flank' && beams.length > 0) {
              ctx.save();
              ctx.setLineDash([5, 4]);
              ctx.lineDashOffset = -timeSec * 24;
              ctx.strokeStyle = '#4ADE80';
              ctx.lineWidth = 2.4;
              for (const b of beams) {
                const p1 = getCellCenter(geom, b.from.r, b.from.c);
                const p2 = getCellCenter(geom, b.to.r, b.to.c);
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
              }
              ctx.restore();
            }

            // Ram Preview Push Lane + Wall Crush Marker
            if (tile.unitType === 'ram' && evalRes) {
              const delta = DIR_DELTAS[tile.direction];
              ctx.save();
              ctx.strokeStyle = '#FDE047';
              ctx.lineWidth = 2.2;
              for (const pt of evalRes.pushArrowCoords) {
                const ac = getCellCenter(geom, pt.r, pt.c);
                ctx.save();
                ctx.translate(ac.x, ac.y);
                ctx.rotate(DIR_ANGLES[tile.direction]);
                ctx.beginPath();
                ctx.moveTo(-4, -5);
                ctx.lineTo(4, 0);
                ctx.lineTo(-4, 5);
                ctx.stroke();
                ctx.restore();
              }
              if (ramPrev?.hasCrush) {
                const lastCrush = ramPrev.crushPoints[ramPrev.crushPoints.length - 1];
                if (lastCrush) {
                  const cp = getCellCenter(geom, lastCrush.r, lastCrush.c);
                  const ix = cp.x + delta.dc * geom.cellSize * 0.42;
                  const iy = cp.y + delta.dr * geom.cellSize * 0.42;
                  ctx.strokeStyle = '#F97316';
                  ctx.lineWidth = 2.6;
                  ctx.beginPath();
                  ctx.moveTo(ix - 6, iy - 6);
                  ctx.lineTo(ix + 6, iy + 6);
                  ctx.moveTo(ix + 6, iy - 6);
                  ctx.lineTo(ix - 6, iy + 6);
                  ctx.stroke();
                }
              }
              ctx.restore();
            }

            // Pulse Preview Cross Wave Outline
            if (tile.unitType === 'pulse') {
              ctx.save();
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.arc(hcx, hcy, geom.cellSize * (p.pulseRange + 0.35), 0, Math.PI * 2);
              ctx.setLineDash([6, 4]);
              ctx.stroke();
              ctx.restore();
            }

            // Ghost Entity Silhouette at hovered placement cell
            drawUnitSilhouette(
              ctx,
              hcx,
              hcy,
              geom.cellSize,
              tile.unitType,
              tile.direction,
              2,
              2,
              tile.enchant,
              0.82,
              0,
              timeSec
            );

            // Live Score / Action Estimate Callout Pill inside Canvas
            if (evalRes && (evalRes.killCoords.length > 0 || evalRes.damageCoords.length > 0)) {
              const estLabel =
                evalRes.killCoords.length > 0
                  ? `${p.language === 'zh' ? '清' : 'K'}${evalRes.killCoords.length} · +${evalRes.estimatedPoints}`
                  : `${p.language === 'zh' ? '伤' : 'H'}${evalRes.damageCoords.length} · +${evalRes.estimatedPoints}`;
              ctx.save();
              ctx.font = '800 11px "JetBrains Mono", monospace';
              const tw = ctx.measureText(estLabel).width;
              const pillW = tw + 14;
              const pillH = 20;
              const px = Math.max(6, Math.min(geom.size - pillW - 6, hcx - pillW / 2));
              const py = hcy - geom.cellSize * 0.86 > 6 ? hcy - geom.cellSize * 0.86 : hcy + geom.cellSize * 0.56;
              ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
              roundRectPath(ctx, px, py, pillW, pillH, 5);
              ctx.fill();
              ctx.strokeStyle = evalRes.killCoords.length > 0 ? '#4ADE80' : '#FACC15';
              ctx.lineWidth = 1.5;
              ctx.stroke();

              ctx.fillStyle = evalRes.killCoords.length > 0 ? '#86EFAC' : '#FEF08A';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(estLabel, px + pillW / 2, py + pillH / 2 + 0.5);
              ctx.restore();
            }
          }
        }

        // Swipe-to-Aim compass indicator on Ram Titan swipe
        const swipe = swipeAimRef.current;
        if (swipe && swipe.didSwipe && swipe.startCoord && swipe.activeDir) {
          const sc = getCellCenter(geom, swipe.startCoord.r, swipe.startCoord.c);
          ctx.save();
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, geom.cellSize * 0.65, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.translate(sc.x, sc.y);
          ctx.rotate(DIR_ANGLES[swipe.activeDir]);
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.moveTo(geom.cellSize * 0.72, 0);
          ctx.lineTo(geom.cellSize * 0.45, -7);
          ctx.lineTo(geom.cellSize * 0.45, 7);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 4C. Active ACTION Combat Effects (Laser Beams / Shockwave / Blast / Crush)
        if (payload && animPhase === 'ACTION') {
          const originPt = getCellCenter(geom, payload.origin.r, payload.origin.c);
          const easeT = easeOutCubic(actionProgress);

          // Flank Sentinel green energy pincer beams
          if (payload.unitType === 'flank' && payload.flankBeams.length > 0) {
            ctx.save();
            for (const beam of payload.flankBeams) {
              const p1 = getCellCenter(geom, beam.from.r, beam.from.c);
              const p2 = getCellCenter(geom, beam.to.r, beam.to.c);
              const curX = p1.x + (p2.x - p1.x) * Math.min(1, easeT * 1.4);
              const curY = p1.y + (p2.y - p1.y) * Math.min(1, easeT * 1.4);

              ctx.lineCap = 'round';
              ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
              ctx.lineWidth = 9 * (1 - actionProgress * 0.35);
              ctx.beginPath();
              ctx.moveTo(p1.x, p1.y);
              ctx.lineTo(curX, curY);
              ctx.stroke();

              ctx.strokeStyle = '#86EFAC';
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.moveTo(p1.x, p1.y);
              ctx.lineTo(curX, curY);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Pulse Tower expanding concentric blue shockwave ring
          if (payload.unitType === 'pulse') {
            const maxRad = geom.cellSize * ((payload.pulseRange || 1) + 0.65);
            const curRad = maxRad * easeT;
            const ringAlpha = 1 - actionProgress * 0.75;
            ctx.save();
            ctx.beginPath();
            ctx.arc(originPt.x, originPt.y, curRad, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(56, 189, 248, ${ringAlpha})`;
            ctx.lineWidth = 6 * (1 - actionProgress * 0.5);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(originPt.x, originPt.y, curRad * 0.72, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(224, 242, 254, ${ringAlpha * 0.8})`;
            ctx.lineWidth = 2.2;
            ctx.stroke();
            ctx.restore();
          }

          // Ram Titan Wall Crush shock burst
          if (payload.unitType === 'ram' && payload.ramStep?.hasCrush && payload.direction) {
            const delta = DIR_DELTAS[payload.direction];
            const last = payload.ramStep.crushPoints[payload.ramStep.crushPoints.length - 1];
            if (last) {
              const cp = getCellCenter(geom, last.r, last.c);
              const ix = cp.x + delta.dc * geom.cellSize * 0.44;
              const iy = cp.y + delta.dr * geom.cellSize * 0.44;
              ctx.save();
              ctx.beginPath();
              ctx.arc(ix, iy, geom.cellSize * (0.25 + easeT * 0.55), 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(251, 146, 60, ${1 - actionProgress})`;
              ctx.lineWidth = 4;
              ctx.stroke();
              ctx.restore();
            }
          }

          // Alchemical Blast / Orbital / Enchant Bomb 3x3 Explosion
          for (const bc of payload.blastCenters) {
            const center = getCellCenter(geom, bc.r, bc.c);
            const blastRad = geom.cellSize * (0.4 + easeT * 1.45);
            const blastGrad = ctx.createRadialGradient(
              center.x,
              center.y,
              2,
              center.x,
              center.y,
              blastRad
            );
            blastGrad.addColorStop(0, `rgba(254, 240, 138, ${0.95 * (1 - actionProgress * 0.6)})`);
            blastGrad.addColorStop(0.45, `rgba(249, 115, 22, ${0.8 * (1 - actionProgress * 0.7)})`);
            blastGrad.addColorStop(0.8, `rgba(225, 29, 72, ${0.45 * (1 - actionProgress)})`);
            blastGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = blastGrad;
            ctx.beginPath();
            ctx.arc(center.x, center.y, blastRad, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 4D. Particle Bursts
        for (const pt of particlesRef.current) {
          ctx.save();
          ctx.globalAlpha = pt.alpha;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 4E. Canvas Floating Score & Event Numbers
        for (const ft of floatTextsRef.current) {
          const progress = (now - ft.createdAt) / ft.durationMs;
          const riseY = easeOutCubic(progress) * 28;
          const fade = progress > 0.65 ? 1 - (progress - 0.65) / 0.35 : 1;

          ctx.save();
          ctx.globalAlpha = Math.max(0, fade);
          ctx.font = '800 16px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = '#090D16';
          ctx.lineWidth = 4;
          ctx.strokeText(ft.text, ft.x, ft.y - riseY);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, ft.x, ft.y - riseY);

          if (ft.subText) {
            ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
            ctx.strokeText(ft.subText, ft.x, ft.y - riseY + 15);
            ctx.fillStyle = '#F8FAFC';
            ctx.fillText(ft.subText, ft.x, ft.y - riseY + 15);
          }
          ctx.restore();
        }

        rafId = requestAnimationFrame(render);
      };

      rafId = requestAnimationFrame(render);
      return () => cancelAnimationFrame(rafId);
    }, []);

    // Pointer Event Handling (Hover, Tap-Place, Swap, Bomb, and Swipe-to-Aim Ram)
    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const isTouch = e.pointerType === 'touch';
      const coord = clientToGridCoord(e.clientX, e.clientY, false);
      if (coord) {
        onBoardPointerMove(coord.r, coord.c);
      }

      if (activeTile?.unitType === 'ram' && !bombTargeting && !swapMode) {
        swipeAimRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          curX: e.clientX,
          curY: e.clientY,
          startCoord: coord,
          activeDir: activeTile.direction,
          didSwipe: false,
          isTouch,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const swipe = swipeAimRef.current;
      if (swipe && swipe.pointerId === e.pointerId) {
        swipe.curX = e.clientX;
        swipe.curY = e.clientY;
        const dx = e.clientX - swipe.startX;
        const dy = e.clientY - swipe.startY;
        const dist = Math.hypot(dx, dy);
        if (dist > 16) {
          swipe.didSwipe = true;
          let dir: Direction;
          if (Math.abs(dx) >= Math.abs(dy)) {
            dir = dx >= 0 ? 'right' : 'left';
          } else {
            dir = dy >= 0 ? 'down' : 'up';
          }
          if (swipe.activeDir !== dir && activeTile) {
            swipe.activeDir = dir;
            swipePreviewDirRef.current = dir;
            onRotateTileTo?.(activeTile.uid, dir);
          }
        }
        return;
      }

      const coord = clientToGridCoord(e.clientX, e.clientY, false);
      if (coord) {
        onBoardPointerMove(coord.r, coord.c);
      } else {
        onBoardPointerLeave();
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const swipe = swipeAimRef.current;
      if (swipe && swipe.pointerId === e.pointerId) {
        swipeAimRef.current = null;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (swipe.didSwipe) {
          // If swiped from an empty cell while Ram selected, deploy in swiped direction;
          // if swiped on an occupied cell, just keep the rotated orientation!
          if (
            swipe.startCoord &&
            activeTile &&
            canPlaceTileAt(board, swipe.startCoord.r, swipe.startCoord.c)
          ) {
            if (onPlaceWithDirection) {
              onPlaceWithDirection(
                activeTile.uid,
                swipe.startCoord.r,
                swipe.startCoord.c,
                swipe.activeDir || undefined
              );
            } else {
              onCellClick(swipe.startCoord.r, swipe.startCoord.c);
            }
          }
          swipePreviewDirRef.current = null;
          return;
        }
      }

      const coord = clientToGridCoord(e.clientX, e.clientY, false);
      if (coord) {
        onCellClick(coord.r, coord.c);
      }
    };

    return (
      <div
        ref={containerRef}
        className="relative w-[min(94vw,calc(100dvh-272px),448px)] lg:w-[min(460px,calc(100dvh-208px))] min-w-[272px] aspect-square select-none touch-none rounded-2xl shadow-[0_18px_42px_rgba(0,0,0,0.62)]"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            swipeAimRef.current = null;
            onBoardPointerLeave();
          }}
          onPointerLeave={() => {
            if (!swipeAimRef.current) onBoardPointerLeave();
          }}
          className="block w-full h-full rounded-2xl cursor-crosshair touch-none"
          aria-label="7 by 7 Blight Siege Tactical Battlefield"
        />
      </div>
    );
  }
);

BattlefieldCanvas.displayName = 'BattlefieldCanvas';
