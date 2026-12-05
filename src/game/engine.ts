import {
  ALL_BLOCK_MOD_IDS,
  ALL_BOSS_IDS,
  ALL_CONSUMABLE_IDS,
  ALL_RELIC_IDS,
  ALL_UNIT_TYPES,
  RARE_RELIC_IDS,
  UNIT_ENERGY_COST,
  UNIT_SPECS,
} from './catalog';
import { BLOCK_MOD_COPY, CONSUMABLE_COPY, RELIC_COPY, UNIT_COPY } from './i18n';
import {
  AssaultEvent,
  AssaultResult,
  BlightKind,
  BlockColor,
  BlockModId,
  Board,
  BossId,
  BossState,
  Cell,
  ClearFeedback,
  ClearPreviewEvaluation,
  ConsumableId,
  Coord,
  DeployBudget,
  Direction,
  EnemyIntent,
  HandTile,
  RelicId,
  RunState,
  ScoreStep,
  ShopCard,
  TerrainGrid,
  TileEnchantment,
  TurnEndSummary,
  UnitType,
  WaveState,
} from './types';
import {
  getStageAffix,
  getStageCorePos,
  getStageTheme,
  isBossStageNumber,
} from './stageThemes';
import {
  getRiftCoords,
  getTotalWaves,
  getWaveBoss,
  getWaveEnergy,
  getMotherMaxHp,
  getWavePlan,
  WaveEnemySpec,
} from './wavePlan';

export const GRID_SIZE = 7;
export const BLIGHT_OVERLOAD_LIMIT = 30;
export const DEFAULT_MAX_TURNS = 8;
export const MAX_RELICS = 5;
export const MAX_CONSUMABLES = 2;

// Core Beacon: a defendable structure. If Blight destroys it the run ends
// immediately, which gives the "defense" side a concrete, lose-able stake.
// Its position/HP come from the stage theme; these constants are only the
// classic defaults (used for save migration).
export const CORE_R = 3;
export const CORE_C = 3;
export const CORE_MAX_HP = 20;

export interface CorePos {
  r: number;
  c: number;
}

const DEFAULT_CORE_POS: CorePos = { r: CORE_R, c: CORE_C };

export function isCoreCell(r: number, c: number, core: CorePos = DEFAULT_CORE_POS): boolean {
  return r === core.r && c === core.c;
}

export function createCoreState(stage = 1): {
  r: number;
  c: number;
  hp: number;
  maxHp: number;
} {
  const pos = getStageCorePos(stage);
  return { r: pos.r, c: pos.c, hp: pos.maxHp, maxHp: pos.maxHp };
}

const DIRECTIONS: Direction[] = ['up', 'right', 'down', 'left'];

const DIR_DELTAS: Record<Direction, { dr: number; dc: number }> = {
  up: { dr: -1, dc: 0 },
  right: { dr: 0, dc: 1 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
};

const ORTHO_DIRS = [
  { dr: -1, dc: 0 },
  { dr: 1, dc: 0 },
  { dr: 0, dc: -1 },
  { dr: 0, dc: 1 },
];

const ALL_8_DIRS = [
  { dr: -1, dc: 0 },
  { dr: 1, dc: 0 },
  { dr: 0, dc: -1 },
  { dr: 0, dc: 1 },
  { dr: -1, dc: -1 },
  { dr: -1, dc: 1 },
  { dr: 1, dc: -1 },
  { dr: 1, dc: 1 },
];

let idSeq = 1;
export function nextUid(prefix = 'id'): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
}

export function createEmptyBoard(): Board {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
}

export function createEmptyTerrain(): TerrainGrid {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function cloneTerrain(terrain: TerrainGrid): TerrainGrid {
  return terrain.map((row) => [...row]);
}

export function createInitialUnitLevels(): Record<UnitType, number> {
  return {
    flank: 1,
    pulse: 1,
    ram: 1,
    blast: 1,
  };
}

export function createInitialBlockMods(): Record<BlockModId, number> {
  return {
    mod_flank_power: 0,
    mod_pulse_power: 0,
    mod_blast_power: 0,
    mod_ram_power: 0,
    mod_interest: 0,
    mod_enchant_craft: 0,
  };
}

export function rotateDirection(dir: Direction): Direction {
  const idx = DIRECTIONS.indexOf(dir);
  return DIRECTIONS[(idx + 1) % DIRECTIONS.length];
}

export function getUnitStats(
  unitType: UnitType,
  level = 1
): {
  baseScorePerKill: number;
  multAdd: number;
  dmg: number;
  crushDmg: number;
  range: number;
} {
  const spec = UNIT_SPECS[unitType];
  const extra = Math.max(0, level - 1);
  const baseScorePerKill = spec.baseScorePerKill + extra * spec.basePerLevel;
  const multAdd = Number((spec.multAdd + extra * spec.multPerLevel).toFixed(2));

  if (unitType === 'flank') {
    return { baseScorePerKill, multAdd, dmg: level >= 4 ? 3 : 2, crushDmg: 0, range: 6 };
  }
  if (unitType === 'pulse') {
    return {
      baseScorePerKill,
      multAdd,
      dmg: level >= 4 ? 2 : 1,
      crushDmg: 0,
      range: level >= 2 ? 2 : 1,
    };
  }
  if (unitType === 'ram') {
    return {
      baseScorePerKill,
      multAdd,
      dmg: level >= 4 ? 2 : 1,
      crushDmg: level >= 4 ? 3 : 2,
      range: 3,
    };
  }
  // blast
  return {
    baseScorePerKill,
    multAdd,
    dmg: level >= 3 ? 3 : 2,
    crushDmg: 0,
    range: 1,
  };
}

export function isBossStage(stage: number): boolean {
  return stage > 0 && stage % 3 === 0;
}

function randomFrom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE;
}

function pickWeightedEnchantment(): TileEnchantment {
  const roll = Math.random();
  if (roll < 0.28) return 'gilded';
  if (roll < 0.56) return 'bomb';
  if (roll < 0.8) return 'glass';
  return 'prism';
}

function makeBlightCell(kind: BlightKind, hpOverride?: number): Cell {
  const hp =
    hpOverride ??
    (kind === 'rift'
      ? 4
      : kind === 'hive'
      ? 2
      : kind === 'thorn'
      ? 2
      : kind === 'husk'
      ? 2
      : 1);
  return {
    id: nextUid(kind),
    faction: 'blight',
    color: 'red',
    blightKind: kind,
    hp,
    maxHp: hp,
  };
}

function makeUnitCell(
  unitType: UnitType,
  direction: Direction,
  hasBastionPlate: boolean,
  enchant?: TileEnchantment
): Cell {
  const spec = UNIT_SPECS[unitType];
  const shield = spec.baseShield + (hasBastionPlate && spec.baseShield > 0 ? 1 : 0);
  return {
    id: nextUid(unitType),
    faction: 'unit',
    color: spec.color,
    unitType,
    shieldHp: shield,
    maxShield: shield,
    direction,
    ...(enchant ? { enchant } : {}),
  };
}

function makeRockCell(): Cell {
  return {
    id: nextUid('rock'),
    faction: 'rock',
    color: 'red',
  };
}

export function countEmptyCells(board: Board, core: CorePos = DEFAULT_CORE_POS): number {
  let count = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c] === null && !isCoreCell(r, c, core)) count += 1;
    }
  }
  return count;
}

export function countBlightCells(board: Board): number {
  let count = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      // Rifts are objectives, not part of the corruption flood.
      if (cell?.faction === 'blight' && cell.blightKind !== 'rift') count += 1;
    }
  }
  return count;
}

export interface RiftInfo {
  r: number;
  c: number;
  hp: number;
  maxHp: number;
}

// The wave's objective. Exactly one rift is on the board per wave.
export function getRiftInfo(board: Board): RiftInfo | null {
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction === 'blight' && cell.blightKind === 'rift') {
        return { r, c, hp: cell.hp ?? 4, maxHp: cell.maxHp ?? 4 };
      }
    }
  }
  return null;
}

// Safety net for non-deployment damage (bombs, revives): if the rift is gone,
// close the wave immediately instead of waiting for another deployment.
function settleWaveIfRiftGone(state: RunState): RunState {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'DEPLOY') return state;
  if (getRiftInfo(state.board)) return state;
  const stageCleared = state.wave.index >= state.wave.total;
  return {
    ...state,
    wave: {
      ...state.wave,
      phase: stageCleared ? 'STAGE_CLEAR' : 'WAVE_CLEAR',
      intents: [],
    },
  };
}

export function countFriendlyUnits(board: Board): number {
  let count = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]?.faction === 'unit') count += 1;
    }
  }
  return count;
}

function spawnBlightWave(
  board: Board,
  sporeCount: number,
  hiveCount: number,
  thornCount: number,
  hiveHp = 2,
  core: CorePos = DEFAULT_CORE_POS
): void {
  const empty: Coord[] = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      // Keep the Core Beacon and its four neighbours clear on spawn so the player
      // always gets at least one card of grace before the core can be hit.
      const nearCore = Math.abs(r - core.r) + Math.abs(c - core.c) <= 1;
      if (board[r][c] === null && !isCoreCell(r, c, core) && !nearCore) empty.push({ r, c });
    }
  }
  const pool = shuffle(empty);
  let idx = 0;

  // Prefer placing Hives slightly inward when possible
  const innerPool = shuffle(
    empty.filter(
      (pt) =>
        pt.r >= 1 && pt.r <= GRID_SIZE - 2 && pt.c >= 1 && pt.c <= GRID_SIZE - 2
    )
  );
  let hivesPlaced = 0;
  for (const pt of innerPool) {
    if (hivesPlaced >= hiveCount) break;
    if (board[pt.r][pt.c] === null) {
      board[pt.r][pt.c] = makeBlightCell('hive', hiveHp);
      hivesPlaced += 1;
    }
  }
  while (hivesPlaced < hiveCount && idx < pool.length) {
    const pt = pool[idx++];
    if (board[pt.r][pt.c] === null) {
      board[pt.r][pt.c] = makeBlightCell('hive', hiveHp);
      hivesPlaced += 1;
    }
  }

  let thornsPlaced = 0;
  while (thornsPlaced < thornCount && idx < pool.length) {
    const pt = pool[idx++];
    if (board[pt.r][pt.c] === null) {
      board[pt.r][pt.c] = makeBlightCell('thorn', 2);
      thornsPlaced += 1;
    }
  }

  let sporesPlaced = 0;
  while (sporesPlaced < sporeCount && idx < pool.length) {
    const pt = pool[idx++];
    if (board[pt.r][pt.c] === null) {
      board[pt.r][pt.c] = makeBlightCell('spore', 1);
      sporesPlaced += 1;
    }
  }
}

export function populateStageBoard(
  existingBoard: Board | null,
  stage: number,
  boss: BossState | null,
  hasBastionPlate: boolean
): { board: Board; terrain: TerrainGrid } {
  const board = existingBoard ? cloneBoard(existingBoard) : createEmptyBoard();
  const terrain = createEmptyTerrain();
  const theme = getStageTheme(stage);
  const affix = getStageAffix(stage);
  // Boss stages always defend the classic center core with extra HP
  const corePos = boss || isBossStageNumber(stage) ? { r: 3, c: 3 } : { r: theme.core.r, c: theme.core.c };
  const rockKeys = new Set(theme.rocks.map((pt) => `${pt.r},${pt.c}`));

  if (stage === 1 && !existingBoard) {
    // Seed 2 starter friendly anchors so Flank Sentinels have immediate Turn 1 playability
    board[2][1] = makeUnitCell('pulse', 'right', hasBastionPlate);
    board[4][5] = makeUnitCell('pulse', 'left', hasBastionPlate);
    // Seed initial Blight siege cluster (1 Hive + 9 Spores)
    spawnBlightWave(board, 9, 1, 0, 2, corePos);
  } else {
    // Carry over surviving friendly units (restored to max shield) and clear old leftover blight
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = board[r][c];
        if (!cell) continue;
        if (cell.faction === 'blight') {
          board[r][c] = null;
        } else if (cell.faction === 'rock') {
          // Rock obstacles persist between stages
          continue;
        } else {
          const baseShield = UNIT_SPECS[cell.unitType || 'pulse'].baseShield;
          const fullShield = Math.max(1, baseShield + (hasBastionPlate ? 1 : 0));
          board[r][c] = { ...cell, shieldHp: fullShield, maxShield: fullShield };
        }
      }
    }
    // Lay this stage's rock skeleton (skip cells occupied by carried units)
    for (const pt of theme.rocks) {
      if (board[pt.r][pt.c] === null && !isCoreCell(pt.r, pt.c, corePos)) {
        board[pt.r][pt.c] = makeRockCell();
      }
    }
    // Ensure at least 1 friendly anchor exists
    if (countFriendlyUnits(board) === 0) {
      board[3][1] = makeUnitCell('pulse', 'right', hasBastionPlate);
    }
    const hiveCount = boss?.id === 'blight_matriarch' ? 2 : stage >= 4 ? 2 : 1;
    let hiveHp = boss?.id === 'blight_matriarch' || stage >= 5 ? 3 : 2;
    if (affix?.id === 'hive_harden') hiveHp += 1;
    let thornCount =
      boss?.id === 'thorn_carapace' ? 5 : stage >= 2 ? Math.min(4, stage - 1) : 0;
    if (affix?.id === 'thorn_tide') thornCount += 2;
    // Garrison auto-kills add free output every turn — compensate with denser spore waves
    const sporeCount = Math.min(16, 10 + stage);
    spawnBlightWave(board, sporeCount, hiveCount, thornCount, hiveHp, corePos);
  }

  // Place special terrain tiles (never under rocks or the Core Beacon)
  const allCoords: Coord[] = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!isCoreCell(r, c, corePos) && !rockKeys.has(`${r},${c}`)) allCoords.push({ r, c });
    }
  }
  const terrainPool = shuffle(allCoords);
  let multCount = stage >= 3 ? 3 : 2;
  if (affix?.id === 'barren_veins') multCount = Math.max(1, multCount - 1);
  let veinCount = 2;
  if (affix?.id === 'rich_seam') veinCount += 2;
  let tIdx = 0;
  for (let i = 0; i < multCount && tIdx < terrainPool.length; i += 1, tIdx += 1) {
    const pt = terrainPool[tIdx];
    terrain[pt.r][pt.c] = 'mult_x2';
  }
  for (let i = 0; i < veinCount && tIdx < terrainPool.length; i += 1, tIdx += 1) {
    const pt = terrainPool[tIdx];
    terrain[pt.r][pt.c] = 'gold_vein';
  }
  for (let i = 0; i < theme.repair && tIdx < terrainPool.length; i += 1, tIdx += 1) {
    const pt = terrainPool[tIdx];
    terrain[pt.r][pt.c] = 'repair';
  }
  for (let i = 0; i < theme.barrier && tIdx < terrainPool.length; i += 1, tIdx += 1) {
    const pt = terrainPool[tIdx];
    terrain[pt.r][pt.c] = 'barrier';
  }

  return { board, terrain };
}

// Persistent unit templates (one per type) used by the energy deployment panel.
// Re-rolled each wave so enchant odds match the old hand-generation curve.
export function createLoadout(stage = 1, enchantModStacks = 0): HandTile[] {
  const loadout: HandTile[] = ALL_UNIT_TYPES.map((unitType) => ({
    uid: nextUid('unit'),
    unitType,
    color: UNIT_SPECS[unitType].color,
    direction: randomFrom(DIRECTIONS),
    placed: false,
  }));

  const firstChance = Math.min(0.92, 0.36 + (stage - 1) * 0.08 + enchantModStacks * 0.22);
  const secondChance = Math.min(0.65, (stage >= 2 ? 0.16 : 0.06) + enchantModStacks * 0.16);
  const indices = shuffle([0, 1, 2, 3]);
  if (Math.random() < firstChance) loadout[indices[0]].enchant = pickWeightedEnchantment();
  if (Math.random() < secondChance) loadout[indices[1]].enchant = pickWeightedEnchantment();
  return loadout;
}

export function getUnitEnergyCost(unitType: UnitType): number {
  return UNIT_ENERGY_COST[unitType];
}

export function canAffordUnit(state: RunState, unitType: UnitType): boolean {
  return (
    state.wave.phase === 'DEPLOY' &&
    state.wave.budget.energy >= UNIT_ENERGY_COST[unitType]
  );
}

export function canPlaceTileAt(
  board: Board,
  r: number,
  c: number,
  core: CorePos = DEFAULT_CORE_POS
): boolean {
  return inBounds(r, c) && !isCoreCell(r, c, core) && board[r][c] === null;
}

// Deployment may also target a cell held by one of your own units — the old
// body is sacrificed and the new unit lands with its full placement effect.
export function canDeployOn(
  board: Board,
  r: number,
  c: number,
  core: CorePos = DEFAULT_CORE_POS
): boolean {
  if (!inBounds(r, c) || isCoreCell(r, c, core)) return false;
  const cell = board[r][c];
  return cell === null || cell.faction === 'unit';
}

const EIGHT_DIRS: Array<{ dr: number; dc: number }> = [
  { dr: -1, dc: -1 },
  { dr: -1, dc: 0 },
  { dr: -1, dc: 1 },
  { dr: 0, dc: -1 },
  { dr: 0, dc: 1 },
  { dr: 1, dc: -1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: 1 },
];

// Network Strike: hit a corruption cell directly, fired from your grid —
// the target must be adjacent (8-dir) to a friendly unit or the Core.
export function canStrikeAt(
  board: Board,
  r: number,
  c: number,
  core: CorePos = DEFAULT_CORE_POS
): boolean {
  if (!inBounds(r, c) || board[r][c]?.faction !== 'blight') return false;
  for (const d of EIGHT_DIRS) {
    const nr = r + d.dr;
    const nc = c + d.dc;
    if (!inBounds(nr, nc)) continue;
    if (isCoreCell(nr, nc, core)) return true;
    if (board[nr][nc]?.faction === 'unit') return true;
  }
  return false;
}

export function canSwapCells(
  board: Board,
  a: Coord,
  b: Coord,
  core: CorePos = DEFAULT_CORE_POS
): boolean {
  if (!inBounds(a.r, a.c) || !inBounds(b.r, b.c)) return false;
  if (isCoreCell(a.r, a.c, core) || isCoreCell(b.r, b.c, core)) return false;
  if (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) return false;
  const cellA = board[a.r][a.c];
  const cellB = board[b.r][b.c];
  if (cellA?.blightKind === 'rift' || cellB?.blightKind === 'rift') return false;
  if (cellA?.faction === 'rock' || cellB?.faction === 'rock') return false;
  return cellA !== null || cellB !== null;
}

export function hasAnyValidMove(
  board: Board,
  hand: HandTile[],
  heldTile: HandTile | null,
  swapsRemaining: number,
  core: CorePos = DEFAULT_CORE_POS
): boolean {
  const hasPlaceableTile =
    hand.some((t) => !t.placed) || (heldTile !== null && !heldTile.placed);
  if (hasPlaceableTile && countEmptyCells(board, core) > 0) {
    return true;
  }
  if (swapsRemaining > 0) {
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (r + 1 < GRID_SIZE && canSwapCells(board, { r, c }, { r: r + 1, c }, core)) return true;
        if (c + 1 < GRID_SIZE && canSwapCells(board, { r, c }, { r, c: c + 1 }, core)) return true;
      }
    }
  }
  return false;
}

export function getNextTurnThreatCoords(
  board: Board,
  terrain?: TerrainGrid,
  core: CorePos = DEFAULT_CORE_POS
): Coord[] {
  const threatKeys = new Set<string>();
  const coords: Coord[] = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (!cell || cell.faction !== 'blight') continue;
      for (const d of ORTHO_DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (
          inBounds(nr, nc) &&
          board[nr][nc] === null &&
          !isCoreCell(nr, nc, core) &&
          !(terrain && terrain[nr][nc] === 'barrier')
        ) {
          const k = `${nr},${nc}`;
          if (!threatKeys.has(k)) {
            threatKeys.add(k);
            coords.push({ r: nr, c: nc });
          }
        }
      }
    }
  }
  return coords;
}

interface CombatOutcome {
  damageMap: Map<string, number>;
  targetCoords: Coord[];
  pushArrowCoords: Coord[];
  wallCrushCount: number;
  enchantBombTriggered: boolean;
  enchantBombCoords: Coord[];
  crossBombCoords: Coord[];
}

function addDamage(damageMap: Map<string, number>, r: number, c: number, dmg: number) {
  const key = `${r},${c}`;
  damageMap.set(key, (damageMap.get(key) || 0) + dmg);
}

export function simulateCombatPlacement(
  state: RunState,
  simBoard: Board,
  tile: HandTile,
  r: number,
  c: number,
  mutateBoard: boolean
): {
  feedback: ClearFeedback | null;
  preview: ClearPreviewEvaluation;
  arcMultGain: number;
  goldEarned: number;
  newCombo: number;
  newPurgeCounter: number;
  fullPurgeTriggered: boolean;
  growthBonusGain: number;
  crushesGain: number;
} {
  const hasWallAnchor = state.relics.includes('wall_anchor');
  const hasBastionPlate = state.relics.includes('bastion_plate');
  const hasSolarEcho = state.relics.includes('solar_echo');
  const level = state.unitLevels[tile.unitType] || 1;
  const stats = getUnitStats(tile.unitType, level);
  const enchant = tile.enchant;
  const bonusDmg = enchant === 'prism' ? 1 : 0;

  const damageMap = new Map<string, number>();
  const targetCoordKeys = new Set<string>();
  const targetCoords: Coord[] = [];
  const pushArrowCoords: Coord[] = [];
  let wallCrushCount = 0;
  let blastOvercharged = false;

  const markTarget = (pt: Coord) => {
    const k = `${pt.r},${pt.c}`;
    if (!targetCoordKeys.has(k)) {
      targetCoordKeys.add(k);
      targetCoords.push(pt);
    }
  };

  // Place unit if it is a persistent unit (flank, pulse, ram)
  if (tile.unitType !== 'blast') {
    simBoard[r][c] = makeUnitCell(tile.unitType, tile.direction, hasBastionPlate, enchant);
  }

  // 1. Unit combat effect
  let flankBeamCount = 0;
  if (tile.unitType === 'flank') {
    for (const d of ALL_8_DIRS) {
      const trapped: Coord[] = [];
      let nr = r + d.dr;
      let nc = c + d.dc;
      while (inBounds(nr, nc)) {
        const cell = simBoard[nr][nc];
        if (!cell) break;
        if (cell.faction === 'blight') {
          trapped.push({ r: nr, c: nc });
          nr += d.dr;
          nc += d.dc;
          continue;
        }
        // Found friendly anchor
        if (trapped.length > 0) {
          flankBeamCount += 1;
          for (const pt of trapped) {
            markTarget(pt);
            addDamage(damageMap, pt.r, pt.c, stats.dmg + bonusDmg);
          }
        }
        break;
      }
      // Wall Anchor relic allows pincering directly against the board edge!
      if (hasWallAnchor && !inBounds(nr, nc) && trapped.length > 0) {
        flankBeamCount += 1;
        for (const pt of trapped) {
          markTarget(pt);
          addDamage(damageMap, pt.r, pt.c, stats.dmg + bonusDmg);
        }
      }
    }
  } else if (tile.unitType === 'pulse') {
    for (const d of ORTHO_DIRS) {
      for (let dist = 1; dist <= stats.range; dist += 1) {
        const nr = r + d.dr * dist;
        const nc = c + d.dc * dist;
        if (!inBounds(nr, nc)) break;
        markTarget({ r: nr, c: nc });
        const cell = simBoard[nr][nc];
        if (cell?.faction === 'blight') {
          addDamage(damageMap, nr, nc, stats.dmg + bonusDmg);
        }
      }
    }
  } else if (tile.unitType === 'ram') {
    const delta = DIR_DELTAS[tile.direction];
    const reach = hasSolarEcho ? 5 : stats.range;
    let firstHitIdx = -1;

    for (let step = 1; step <= reach; step += 1) {
      const nr = r + delta.dr * step;
      const nc = c + delta.dc * step;
      if (!inBounds(nr, nc)) break;
      pushArrowCoords.push({ r: nr, c: nc });
      if (simBoard[nr][nc] !== null) {
        firstHitIdx = step;
        break;
      }
    }

    if (firstHitIdx !== -1) {
      const chain: Coord[] = [];
      let step = firstHitIdx;
      while (chain.length < 3) {
        const nr = r + delta.dr * step;
        const nc = c + delta.dc * step;
        if (!inBounds(nr, nc) || simBoard[nr][nc] === null) break;
        chain.push({ r: nr, c: nc });
        // A rift is rooted: it stops the push chain instead of sliding.
        if (simBoard[nr][nc]?.blightKind === 'rift') break;
        step += 1;
      }

      const endR = r + delta.dr * step;
      const endC = c + delta.dc * step;
      const hasRootedRift = chain.some(
        (pt) => simBoard[pt.r][pt.c]?.blightKind === 'rift'
      );
      const canSlide =
        !hasRootedRift &&
        inBounds(endR, endC) &&
        simBoard[endR][endC] === null &&
        !isCoreCell(endR, endC, state.core);

      if (canSlide) {
        // Slide chain 1 cell forward
        if (mutateBoard) {
          for (let i = chain.length - 1; i >= 0; i -= 1) {
            const pt = chain[i];
            simBoard[pt.r + delta.dr][pt.c + delta.dc] = simBoard[pt.r][pt.c];
            simBoard[pt.r][pt.c] = null;
          }
        }
        for (const pt of chain) {
          const targetPt = mutateBoard
            ? { r: pt.r + delta.dr, c: pt.c + delta.dc }
            : pt;
          const targetCell = simBoard[targetPt.r][targetPt.c];
          markTarget(targetPt);
          if (targetCell?.faction === 'blight') {
            addDamage(damageMap, targetPt.r, targetPt.c, stats.dmg + bonusDmg);
          }
        }
      } else {
        // Wall Crush or Stopper Collision!
        wallCrushCount += 1;
        const crushDmg = stats.crushDmg + bonusDmg + (hasSolarEcho ? 1 : 0);
        for (const pt of chain) {
          markTarget(pt);
          const targetCell = simBoard[pt.r][pt.c];
          if (targetCell?.faction === 'blight') {
            addDamage(damageMap, pt.r, pt.c, crushDmg);
          }
        }
        // Also damage the stopper if it's an enemy Blight
        if (inBounds(endR, endC) && simBoard[endR][endC]?.faction === 'blight') {
          markTarget({ r: endR, c: endC });
          addDamage(damageMap, endR, endC, crushDmg);
        }
      }
    }
  } else {
    // Blast Charge (3x3 AoE)
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        markTarget({ r: nr, c: nc });
        const cell = simBoard[nr][nc];
        if (cell?.faction === 'blight') {
          addDamage(damageMap, nr, nc, stats.dmg + bonusDmg);
        }
      }
    }
    // SYNERGY — Blast Overcharge: a Pulse Tower adjacent to the blast feeds it +1 DMG
    let pulseAdjacent = false;
    for (const d of ORTHO_DIRS) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      const nb = inBounds(nr, nc) ? simBoard[nr][nc] : null;
      if (nb?.faction === 'unit' && nb.unitType === 'pulse') pulseAdjacent = true;
    }
    if (pulseAdjacent) {
      blastOvercharged = true;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && simBoard[nr][nc]?.faction === 'blight') {
            addDamage(damageMap, nr, nc, 1);
          }
        }
      }
    }
  }

  // Chain Bomb Enchantment adds 3x3 secondary blast if any blight hit or blast unit
  const enchantBombCoords: Coord[] = [];
  const hasAnyHit = damageMap.size > 0;
  let enchantBombTriggered = false;
  if (enchant === 'bomb' && (hasAnyHit || tile.unitType === 'blast')) {
    enchantBombTriggered = true;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        markTarget({ r: nr, c: nc });
        if (simBoard[nr][nc]?.faction === 'blight') {
          addDamage(damageMap, nr, nc, 2);
          enchantBombCoords.push({ r: nr, c: nc });
        }
      }
    }
  }

  // Resolve preliminary kills to check if Orbital Strike (cross_bomb) fires on every 3rd purge
  let prelimKillCount = 0;
  for (const [k, dmg] of damageMap.entries()) {
    const [kr, kc] = k.split(',').map(Number);
    const cell = simBoard[kr][kc];
    if (cell?.faction === 'blight' && (cell.hp || 1) <= dmg) {
      prelimKillCount += 1;
    }
  }

  const crossBombCoords: Coord[] = [];
  const willTriggerRelics: RelicId[] = [];
  const willTriggerOrbital =
    state.relics.includes('cross_bomb') &&
    prelimKillCount > 0 &&
    (state.purgeCounter + 1) % 3 === 0;

  if (willTriggerOrbital) {
    willTriggerRelics.push('cross_bomb');
    for (let rr = 2; rr <= 4; rr += 1) {
      for (let cc = 2; cc <= 4; cc += 1) {
        crossBombCoords.push({ r: rr, c: cc });
        markTarget({ r: rr, c: cc });
        if (simBoard[rr][cc]?.faction === 'blight') {
          addDamage(damageMap, rr, cc, 2);
        }
      }
    }
  }

  // Compute final kills & damaged coords
  const killCoords: Coord[] = [];
  const damageCoords: Coord[] = [];
  const purgedColors: Record<string, BlockColor> = {};
  let hivesDestroyed = 0;
  let thornsDestroyed = 0;
  let terrainMultCount = state.terrain[r]?.[c] === 'mult_x2' ? 1 : 0;
  let terrainGoldCount = state.terrain[r]?.[c] === 'gold_vein' ? 1 : 0;

  for (const [k, dmg] of damageMap.entries()) {
    const [kr, kc] = k.split(',').map(Number);
    const cell = simBoard[kr][kc];
    if (!cell || cell.faction !== 'blight') continue;
    const hp = cell.hp || 1;
    if (hp <= dmg) {
      killCoords.push({ r: kr, c: kc });
      purgedColors[k] = 'red';
      if (cell.blightKind === 'hive') hivesDestroyed += 1;
      if (cell.blightKind === 'thorn') thornsDestroyed += 1;

      const tType = state.terrain[kr]?.[kc];
      if (tType === 'mult_x2') terrainMultCount += 1;
      if (tType === 'gold_vein') terrainGoldCount += 1;

      if (mutateBoard) {
        simBoard[kr][kc] = null;
      }
    } else {
      damageCoords.push({ r: kr, c: kc });
      if (mutateBoard) {
        simBoard[kr][kc] = { ...cell, hp: hp - dmg };
      }
    }
  }

  const purgedCount = killCoords.length;
  const blightBefore = countBlightCells(state.board);
  const currentMult = Number((1 + state.combo * 0.5 + state.stageArcMult).toFixed(2));

  if (purgedCount === 0 && damageCoords.length === 0) {
    // Placement only (no enemy hit)
    return {
      feedback: null,
      preview: {
        targetCoords,
        killCoords: [],
        damageCoords: [],
        pushArrowCoords,
        willTriggerRelics: [],
        willTriggerEnchants: [],
        estimatedBase: 10,
        estimatedMult: currentMult,
        estimatedPoints: 10,
        estimatedGold: terrainGoldCount * 2,
        willTriggerBoostTile: terrainMultCount > 0,
        willTriggerGoldVein: terrainGoldCount > 0,
        wallCrushCount,
      },
      arcMultGain: 0,
      goldEarned: terrainGoldCount * 2,
      newCombo: state.combo,
      newPurgeCounter: state.purgeCounter,
      fullPurgeTriggered: false,
      growthBonusGain: 0,
      crushesGain: 0,
    };
  }

  // Scoring calculation!
  const newCombo = purgedCount > 0 ? state.combo + 1 : state.combo;
  const newPurgeCounter = purgedCount > 0 ? state.purgeCounter + 1 : state.purgeCounter;
  const scoreSteps: ScoreStep[] = [];

  let runningBase = 0;
  let runningMult = Number((1 + newCombo * 0.5 + state.stageArcMult).toFixed(2));

  // Growth relics: the permanent run-long stockpile applies to every scoring action
  let growthBonusGain = 0;
  let crushesGain = 0;
  if (state.growthBaseBonus > 0) {
    runningBase += state.growthBaseBonus;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Growth Stockpile',
      labelZh: '成长储备',
      valueText: `+${state.growthBaseBonus}`,
      runningBase,
      runningMult,
      accentColor: '#F59E0B',
    });
  }

  // Base damage/purge points
  if (purgedCount > 0) {
    const modKey: BlockModId =
      tile.unitType === 'flank'
        ? 'mod_flank_power'
        : tile.unitType === 'pulse'
        ? 'mod_pulse_power'
        : tile.unitType === 'ram'
        ? 'mod_ram_power'
        : 'mod_blast_power';
    const modBonus = (state.blockMods[modKey] || 0) * 35;
    const perKill = stats.baseScorePerKill + modBonus;
    const killBase = purgedCount * perKill;

    runningBase += killBase;
    runningMult = Number((runningMult + stats.multAdd).toFixed(2));

    const uCopy = UNIT_COPY[tile.unitType];
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: `${uCopy.nameEn} ×${purgedCount}`,
      labelZh: `${uCopy.nameZh} 净化 ×${purgedCount}`,
      valueText: `+${killBase} · +${stats.multAdd}×`,
      runningBase,
      runningMult,
      accentColor: '#12C482',
      unitType: tile.unitType,
    });
  } else {
    // Chip damage step
    const chipBase = damageCoords.length * 45;
    runningBase += chipBase;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: `Armor Hit ×${damageCoords.length}`,
      labelZh: `破甲伤害 ×${damageCoords.length}`,
      valueText: `+${chipBase}`,
      runningBase,
      runningMult,
      accentColor: '#2596FF',
      unitType: tile.unitType,
    });
  }

  if (state.relics.includes('blight_samples') && purgedCount > 0) {
    const milestones = Math.floor(newPurgeCounter / 10) - Math.floor(state.purgeCounter / 10);
    if (milestones > 0) {
      const sampleGain = milestones * 15;
      growthBonusGain += sampleGain;
      runningBase += sampleGain;
      scoreSteps.push({
        id: nextUid('step'),
        labelEn: 'Blight Samples',
        labelZh: '净化样本',
        valueText: `+${sampleGain}`,
        runningBase,
        runningMult,
        accentColor: '#12C482',
        relicId: 'blight_samples',
      });
    }
  }

  if (hivesDestroyed > 0) {
    const hivePts = hivesDestroyed * 250;
    runningBase += hivePts;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: `Hive Crushed ×${hivesDestroyed}`,
      labelZh: `摧毁母巢 ×${hivesDestroyed}`,
      valueText: `+${hivePts}`,
      runningBase,
      runningMult,
      accentColor: '#9333EA',
    });
  }

  if (wallCrushCount > 0 && tile.unitType === 'ram') {
    // Diminishing score per stage — repeatedly farming Rock terrain walls must not stay lucrative
    const crushPerWall =
      state.stage <= 1 ? 110 : state.stage === 2 ? 70 : state.stage === 3 ? 40 : 20;
    const crushBase = wallCrushCount * crushPerWall;
    runningBase += crushBase;
    runningMult = Number((runningMult + 0.4).toFixed(2));
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Wall Crush',
      labelZh: '撞墙碾压',
      valueText: `+${crushBase} · +0.4×`,
      runningBase,
      runningMult,
      accentColor: '#D97706',
    });
  }

  if (state.relics.includes('siege_drills') && wallCrushCount > 0) {
    crushesGain = wallCrushCount;
    const drillGain = wallCrushCount * 8;
    growthBonusGain += drillGain;
    runningBase += drillGain;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Siege Drills',
      labelZh: '围城钻机',
      valueText: `+${drillGain}`,
      runningBase,
      runningMult,
      accentColor: '#D97706',
      relicId: 'siege_drills',
    });
  }

  let goldEarned = terrainGoldCount * 2 + hivesDestroyed;
  if (hivesDestroyed > 0 && state.relics.includes('midas_touch') === false) {
    // Hives always drop +1g
  }

  // ---- UNIT SYNERGIES (formation bonuses that reward mixed setups) ----
  // Chain Pincer: a Flank Sentinel pincering through 2+ lanes scores per extra lane
  if (tile.unitType === 'flank' && flankBeamCount >= 2) {
    const chainBonus = (flankBeamCount - 1) * 40;
    runningBase += chainBonus;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: `Chain Pincer ×${flankBeamCount}`,
      labelZh: `链式夹击 ×${flankBeamCount}`,
      valueText: `+${chainBonus}`,
      runningBase,
      runningMult,
      accentColor: '#34D399',
    });
  }
  // Ram Escort: crushing a wall next to covering friendly units pays engineering support
  if (tile.unitType === 'ram' && wallCrushCount > 0) {
    let escorts = 0;
    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && simBoard[nr][nc]?.faction === 'unit') escorts += 1;
      }
    }
    if (escorts > 0) {
      goldEarned += 1;
      runningBase += 60;
      scoreSteps.push({
        id: nextUid('step'),
        labelEn: `Ram Escort ×${escorts}`,
        labelZh: `工程护航 ×${escorts}`,
        valueText: '+60 · +1g',
        runningBase,
        runningMult,
        accentColor: '#F59E0B',
      });
    }
  }
  // Blast Overcharge: adjacent Pulse Tower feeds the charge extra damage
  if (blastOvercharged) {
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Blast Overcharge',
      labelZh: '爆破供能',
      valueText: '+1 DMG',
      runningBase,
      runningMult,
      accentColor: '#22D3EE',
    });
  }

  const willTriggerEnchants: TileEnchantment[] = [];
  if (enchant === 'bomb' && enchantBombTriggered) {
    willTriggerEnchants.push('bomb');
    runningBase += 150;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Chain Bomb',
      labelZh: '爆破附魔',
      valueText: '+150',
      runningBase,
      runningMult,
      accentColor: '#E11D48',
    });
  }
  if (enchant === 'gilded' && purgedCount > 0) {
    willTriggerEnchants.push('gilded');
    const gildedGold = Math.max(2, purgedCount);
    goldEarned += gildedGold;
    runningBase += 80;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Gilded Core',
      labelZh: '镀金附魔',
      valueText: `+80 · +${gildedGold}g`,
      runningBase,
      runningMult,
      accentColor: '#D97706',
    });
  }
  if (enchant === 'prism') {
    willTriggerEnchants.push('prism');
    runningMult = Number((runningMult + 1.0).toFixed(2));
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Overdrive Prism',
      labelZh: '超载棱镜',
      valueText: '+1.0×',
      runningBase,
      runningMult,
      accentColor: '#7C3AED',
    });
  }
  if (enchant === 'glass') {
    willTriggerEnchants.push('glass');
    runningBase += 120;
    runningMult = Number((runningMult * 1.5).toFixed(2));
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Crystal Lens',
      labelZh: '水晶附魔',
      valueText: '+120 · ×1.5',
      runningBase,
      runningMult,
      accentColor: '#0EA5E9',
    });
  }

  // Relics!
  if (state.relics.includes('twin_resonance') && purgedCount >= 3) {
    willTriggerRelics.push('twin_resonance');
    runningBase += 350;
    runningMult = Number((runningMult * 1.5).toFixed(2));
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Multi-Purge',
      labelZh: '连杀共振',
      valueText: '+350 · ×1.5',
      runningBase,
      runningMult,
      accentColor: '#7C3AED',
      relicId: 'twin_resonance',
    });
  }

  if (state.relics.includes('midas_touch') && hivesDestroyed + thornsDestroyed > 0) {
    const bounty = (hivesDestroyed + thornsDestroyed) * 2;
    goldEarned += bounty;
    willTriggerRelics.push('midas_touch');
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Bounty Hunter',
      labelZh: '赏金猎手',
      valueText: `+${bounty}g`,
      runningBase,
      runningMult,
      accentColor: '#059669',
      relicId: 'midas_touch',
    });
  }

  let arcMultGain = 0;
  if (
    state.relics.includes('cobalt_prism') &&
    purgedCount > 0 &&
    (tile.unitType === 'pulse' || tile.unitType === 'blast')
  ) {
    arcMultGain = Number((purgedCount * 0.15).toFixed(2));
    runningMult = Number((runningMult + arcMultGain).toFixed(2));
    willTriggerRelics.push('cobalt_prism');
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Arc Amplifier',
      labelZh: '脉冲增幅仪',
      valueText: `+${arcMultGain}×`,
      runningBase,
      runningMult,
      accentColor: '#2563EB',
      relicId: 'cobalt_prism',
    });
  }

  if (hasSolarEcho && wallCrushCount > 0 && tile.unitType === 'ram') {
    runningBase += 250;
    runningMult = Number((runningMult + 0.5).toFixed(2));
    willTriggerRelics.push('solar_echo');
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Ram Momentum',
      labelZh: '冲锋号角',
      valueText: '+250 · +0.5×',
      runningBase,
      runningMult,
      accentColor: '#D97706',
      relicId: 'solar_echo',
    });
  }

  if (terrainGoldCount > 0) {
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Gold Vein',
      labelZh: '金币矿脉',
      valueText: `+${terrainGoldCount * 2}g`,
      runningBase,
      runningMult,
      accentColor: '#D97706',
    });
  }

  if (terrainMultCount > 0) {
    const factor = Math.pow(2, terrainMultCount);
    runningMult = Number((runningMult * factor).toFixed(2));
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: terrainMultCount > 1 ? `Boost Tile ×${factor}` : 'Boost Tile',
      labelZh: terrainMultCount > 1 ? `倍率地格 ×${factor}` : '倍率地格',
      valueText: `×${factor}`,
      runningBase,
      runningMult,
      accentColor: '#0891B2',
    });
  }

  if (state.relics.includes('last_stand') && blightBefore >= 18 && purgedCount > 0) {
    runningMult = Number((runningMult * 2).toFixed(2));
    willTriggerRelics.push('last_stand');
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Last Stand',
      labelZh: '背水一战',
      valueText: '×2',
      runningBase,
      runningMult,
      accentColor: '#E11D48',
      relicId: 'last_stand',
    });
  }

  if (willTriggerOrbital) {
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'Orbital Strike',
      labelZh: '轨道炮打击',
      valueText: '3×3!',
      runningBase,
      runningMult,
      accentColor: '#E11D48',
      relicId: 'cross_bomb',
    });
  }

  // Full Board Purge check!
  const remainingBlightPreview = blightBefore - purgedCount;
  const fullPurgeTriggered = purgedCount > 0 && remainingBlightPreview <= 0;
  if (fullPurgeTriggered) {
    runningBase += 500;
    goldEarned += 2;
    scoreSteps.push({
      id: nextUid('step'),
      labelEn: 'FULL PURGE!',
      labelZh: '全图肃清！',
      valueText: '+500 · +2g',
      runningBase,
      runningMult,
      accentColor: '#059669',
    });
  }

  const totalActionPoints = Math.round(runningBase * runningMult);
  scoreSteps.push({
    id: nextUid('step'),
    labelEn: 'Total',
    labelZh: '合计得分',
    valueText: `+${totalActionPoints.toLocaleString()}`,
    runningBase,
    runningMult,
    accentColor: '#059669',
    isFinal: true,
  });

  if (mutateBoard && fullPurgeTriggered) {
    // Respawn a fresh Blight surge so player can continue fighting or cash out
    spawnBlightWave(simBoard, 4, 1, state.stage >= 3 ? 1 : 0, 2, state.core);
  }

  return {
    feedback: {
      purgedCoords: killCoords,
      damagedCoords: damageCoords,
      purgedColors,
      triggeredRelics: willTriggerRelics,
      unitType: tile.unitType,
      baseScore: runningBase,
      multiplier: runningMult,
      totalPoints: totalActionPoints,
      goldEarned,
      purgedCount,
      hivesDestroyed,
      wallCrushCount,
      fullPurgeTriggered,
      crossBombCoords,
      enchantBombCoords,
      scoreSteps,
    },
    preview: {
      targetCoords,
      killCoords,
      damageCoords,
      pushArrowCoords,
      willTriggerRelics,
      willTriggerEnchants,
      estimatedBase: runningBase,
      estimatedMult: runningMult,
      estimatedPoints: totalActionPoints + 10,
      estimatedGold: goldEarned,
      willTriggerBoostTile: terrainMultCount > 0,
      willTriggerGoldVein: terrainGoldCount > 0,
      wallCrushCount,
    },
    arcMultGain,
    goldEarned,
    newCombo,
    newPurgeCounter,
    fullPurgeTriggered,
    growthBonusGain,
    crushesGain,
  };
}

export function evaluatePlacePreview(
  state: RunState,
  tile: HandTile,
  r: number,
  c: number
): ClearPreviewEvaluation {
  const currentMult = Number((1 + state.combo * 0.5 + state.stageArcMult).toFixed(2));
  if (!canPlaceTileAt(state.board, r, c, state.core)) {
    return {
      targetCoords: [],
      killCoords: [],
      damageCoords: [],
      pushArrowCoords: [],
      willTriggerRelics: [],
      willTriggerEnchants: [],
      estimatedBase: 0,
      estimatedMult: currentMult,
      estimatedPoints: 0,
      estimatedGold: 0,
      willTriggerBoostTile: false,
      willTriggerGoldVein: false,
      wallCrushCount: 0,
    };
  }
  const sim = cloneBoard(state.board);
  return simulateCombatPlacement(state, sim, tile, r, c, false).preview;
}

export function evaluateSwapPreview(
  state: RunState,
  a: Coord,
  b: Coord
): { valid: boolean; triggersFlankCount: number } {
  if (!canSwapCells(state.board, a, b, state.core)) {
    return { valid: false, triggersFlankCount: 0 };
  }
  return { valid: true, triggersFlankCount: 0 };
}

// Blight now acts during the player's turn: once after every deployed card.
// Directions are intent-driven (creep toward the Core Beacon) instead of random,
// so the highlighted threat cells are a real, plannable warning.
function orderDirsTowardCore(
  r: number,
  c: number,
  core: CorePos
): Array<{ dr: number; dc: number }> {
  return ORTHO_DIRS.map((d, idx) => {
    const nr = r + d.dr;
    const nc = c + d.dc;
    const dist = Math.abs(nr - core.r) + Math.abs(nc - core.c);
    // Stable per-cell jitter keeps the creep organic without breaking predictability
    const jitter = Math.abs(Math.sin(nr * 12.9898 + nc * 78.233));
    return { d, score: dist + jitter * 0.35, idx };
  })
    .sort((a, b) => a.score - b.score || a.idx - b.idx)
    .map((s) => s.d);
}

function applyBlightTick(
  state: RunState,
  board: Board,
  core: { r: number; c: number; hp: number },
  terrain?: TerrainGrid
): TurnEndSummary {
  const shieldDmg = state.boss?.id === 'shield_breaker' ? 2 : 1;
  const stage = state.stage;
  const infectedCoords: Coord[] = [];
  const blockedCoords: Coord[] = [];
  const convertedCoords: Coord[] = [];
  const movedCoords: Coord[] = [];
  const infectedSet = new Set<string>();
  let coreDamage = 0;
  let coreHitThisTick = false;
  const affixId = getStageAffix(stage)?.id;

  const tryInfectOrAttack = (nr: number, nc: number, kind: BlightKind): boolean => {
    if (!inBounds(nr, nc)) return false;
    if (isCoreCell(nr, nc, core)) {
      // Blight batters the Core Beacon instead of occupying its cell (max 1/tick)
      if (!coreHitThisTick) {
        coreHitThisTick = true;
        core.hp = Math.max(0, core.hp - 1);
        coreDamage = 1;
      }
      return true;
    }
    const target = board[nr][nc];
    if (target === null) {
      if (terrain && terrain[nr][nc] === 'barrier') return false;
      const k = `${nr},${nc}`;
      if (infectedSet.has(k)) return false;
      infectedSet.add(k);
      board[nr][nc] = makeBlightCell(kind, kind === 'thorn' ? 2 : 1);
      infectedCoords.push({ r: nr, c: nc });
      return true;
    }
    if (target.faction === 'unit') {
      const nextShield = (target.shieldHp || 1) - shieldDmg;
      blockedCoords.push({ r: nr, c: nc });
      if (nextShield <= 0) {
        // Devoured: a breached unit is consumed and sprouts as Blight
        board[nr][nc] = makeBlightCell('spore', 1);
        convertedCoords.push({ r: nr, c: nc });
      } else {
        board[nr][nc] = { ...target, shieldHp: nextShield };
      }
      return true;
    }
    return false;
  };

  const hives: Coord[] = [];
  const normalBlight: Coord[] = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction === 'blight') {
        if (cell.blightKind === 'hive') hives.push({ r, c });
        else normalBlight.push({ r, c });
      }
    }
  }

  // Hives fire once per tick (twice from stage 5); from stage 3 they bud Thorns
  const hiveShots = stage >= 5 ? 2 : 1;
  const hiveSpawnKind: BlightKind = stage >= 3 ? 'thorn' : 'spore';
  for (const hPt of hives) {
    for (let shot = 0; shot < hiveShots; shot += 1) {
      let fired = false;
      for (const d of orderDirsTowardCore(hPt.r, hPt.c, core)) {
        if (tryInfectOrAttack(hPt.r + d.dr, hPt.c + d.dc, hiveSpawnKind)) {
          fired = true;
          break;
        }
      }
      if (!fired) break;
    }
  }

  // Stage 4+: one blight per tick crawls a step toward the Core (advancing front)
  if (stage >= 4 && normalBlight.length > 0) {
    const creepOrdered = [...normalBlight].sort((a, b) => {
      const da = Math.abs(a.r - core.r) + Math.abs(a.c - core.c);
      const db = Math.abs(b.r - core.r) + Math.abs(b.c - core.c);
      return da - db;
    });
    for (const pt of creepOrdered) {
      const cell = board[pt.r][pt.c];
      if (!cell || cell.faction !== 'blight') continue;
      const curDist = Math.abs(pt.r - core.r) + Math.abs(pt.c - core.c);
      let moved = false;
      for (const d of orderDirsTowardCore(pt.r, pt.c, core)) {
        const nr = pt.r + d.dr;
        const nc = pt.c + d.dc;
        if (
          inBounds(nr, nc) &&
          board[nr][nc] === null &&
          !isCoreCell(nr, nc, core) &&
          !(terrain && terrain[nr][nc] === 'barrier') &&
          Math.abs(nr - core.r) + Math.abs(nc - core.c) < curDist
        ) {
          board[nr][nc] = cell;
          board[pt.r][pt.c] = null;
          movedCoords.push({ r: nr, c: nc });
          moved = true;
          break;
        }
      }
      if (moved) break;
    }
  }

  // Normals: split the old per-turn spread budget across the turn's card ticks
  const perTurnBudget =
    normalBlight.length > 0
      ? Math.min(5, Math.max(1, Math.ceil(normalBlight.length / 3))) +
        (state.boss?.id === 'blight_matriarch' ? 2 : 0) +
        (affixId === 'spore_surge' ? 3 : 0)
      : 0;
  const tickBudget = Math.max(1, Math.round(perTurnBudget / 3));
  let done = 0;
  // Blight nearest the Core acts first, concentrating pressure at the center
  const ordered = [...normalBlight].sort((a, b) => {
    const da = Math.abs(a.r - core.r) + Math.abs(a.c - core.c);
    const db = Math.abs(b.r - core.r) + Math.abs(b.c - core.c);
    return da - db;
  });
  for (const pt of ordered) {
    if (done >= tickBudget) break;
    for (const d of orderDirsTowardCore(pt.r, pt.c, core)) {
      const spawnKind: BlightKind =
        state.boss?.id === 'thorn_carapace' && Math.random() < 0.35 ? 'thorn' : 'spore';
      if (tryInfectOrAttack(pt.r + d.dr, pt.c + d.dc, spawnKind)) {
        done += 1;
        break;
      }
    }
  }

  const blightCountAfter = countBlightCells(board);
  return {
    infectedCoords,
    blockedCoords,
    gravityShifted: false,
    overloadTriggered: blightCountAfter >= BLIGHT_OVERLOAD_LIMIT,
    blightCountAfter,
    coreDamage,
    convertedCoords,
    movedCoords,
  };
}

// Garrison auto-actions: after every enemy tick, garrisoned units fire on their
// own so a defensive board keeps producing output while the player's energy is spent.
// Pulse Tower snipes the nearest Blight within its ray range (1 DMG);
// Flank Sentinel bayonets one orthogonally-adjacent Blight (1 DMG);
// Ram Titan / Blast Charge hold position.
function performGarrisonActions(state: RunState, board: Board): { kills: number; hits: number } {
  let kills = 0;
  let hits = 0;

  const garrison: Array<{ r: number; c: number; unitType: UnitType; level: number }> = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction === 'unit' && cell.unitType) {
        garrison.push({
          r,
          c,
          unitType: cell.unitType,
          level: state.unitLevels[cell.unitType] || 1,
        });
      }
    }
  }

  const strikeBlight = (nr: number, nc: number): boolean => {
    const target = board[nr][nc];
    if (!target || target.faction !== 'blight') return false;
    hits += 1;
    const hp = target.hp || 1;
    if (hp <= 1) {
      board[nr][nc] = null;
      kills += 1;
    } else {
      board[nr][nc] = { ...target, hp: hp - 1 };
    }
    return true;
  };

  for (const g of garrison) {
    const cell = board[g.r][g.c];
    if (!cell || cell.faction !== 'unit') continue;

    if (g.unitType === 'pulse') {
      // Nearest Blight within Manhattan range, ties break toward smaller row/col
      const range = getUnitStats('pulse', g.level).range;
      let best: Coord | null = null;
      let bestDist = Infinity;
      for (let r = 0; r < GRID_SIZE; r += 1) {
        for (let c = 0; c < GRID_SIZE; c += 1) {
          if (board[r][c]?.faction !== 'blight') continue;
          const dist = Math.abs(r - g.r) + Math.abs(c - g.c);
          if (dist >= 1 && dist <= range && dist < bestDist) {
            bestDist = dist;
            best = { r, c };
          }
        }
      }
      if (best) strikeBlight(best.r, best.c);
    } else if (g.unitType === 'flank') {
      for (const d of ORTHO_DIRS) {
        const nr = g.r + d.dr;
        const nc = g.c + d.dc;
        if (!inBounds(nr, nc)) continue;
        if (strikeBlight(nr, nc)) break; // one bayonet strike per sentinel
      }
    }
    // ram & blast hold position
  }

  return { kills, hits };
}

// (legacy turn-based advance removed — replaced by the wave engine below)

// (legacy hold action removed — deployment is now energy-gated)

// ==========================================================================
// WAVE ENGINE — energy deployment + deterministic enemy intents
// ==========================================================================

// Recompute the telegraph for the current board. Pure & deterministic: the
// tick replays the exact same plan, so "what you see is what hits you".
//
// INFECTION MODEL — corruption no longer walks. Every living Blight cell
// (including the Rift, the source) pushes a creeping front outward:
//   1) Anything the front already touches gets battered (Core & units).
//   2) Then the front engulfs the nearest empty cells, spreading one ring
//      at a time. Units consumed this way rise again as corrupted Husks.
export function computeEnemyIntents(
  state: RunState,
  board: Board,
  core: { r: number; c: number; hp: number }
): EnemyIntent[] {
  const intents: EnemyIntent[] = [];
  const bossId = state.boss?.id;
  const coreDmg = bossId ? 2 : 1;
  const shieldDmg = bossId === 'shield_breaker' ? 2 : 1;

  // Infection front: every cell orthogonally adjacent to living corruption.
  const frontier = new Map<string, { r: number; c: number; sources: Coord[] }>();
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (!cell || cell.faction !== 'blight') continue;
      for (const d of ORTHO_DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (!inBounds(nr, nc)) continue;
        const occupant = board[nr][nc];
        const isCore = isCoreCell(nr, nc, core);
        // The front can reach: empty ground, friendly units (to consume),
        // and the Core itself. Other corruption/rocks are impassable.
        const reachable = isCore || occupant === null || occupant.faction === 'unit';
        if (!reachable) continue;
        const k = `${nr},${nc}`;
        const entry = frontier.get(k) ?? { r: nr, c: nc, sources: [] as Coord[] };
        entry.sources.push({ r, c });
        frontier.set(k, entry);
      }
    }
  }

  const distToCore = (pt: { r: number; c: number }) =>
    Math.abs(pt.r - core.r) + Math.abs(pt.c - core.c);
  const ordered = [...frontier.values()].sort(
    (a, b) => distToCore(a) - distToCore(b) || a.r - b.r || a.c - b.c
  );

  // 1) The corruption batters whatever it already touches.
  let coreStrikes = 0;
  let unitStrikes = 0;
  for (const pt of ordered) {
    const occupant = board[pt.r][pt.c];
    if (isCoreCell(pt.r, pt.c, core)) {
      if (coreStrikes >= 2) continue;
      coreStrikes += 1;
      intents.push({
        id: nextUid('intent'),
        origin: pt.sources[0],
        target: { r: pt.r, c: pt.c },
        kind: 'strike_core',
        dmg: coreDmg,
      });
    } else if (occupant?.faction === 'unit') {
      if (unitStrikes >= 3) continue;
      unitStrikes += 1;
      intents.push({
        id: nextUid('intent'),
        origin: pt.sources[0],
        target: { r: pt.r, c: pt.c },
        kind: 'strike_unit',
        dmg: shieldDmg,
      });
    }
  }

  // 2) The mother spits fresh corruption around herself as she crawls; the
  //    rest of the front engulfs the nearest empty cells to the Core.
  //    An enraged mother (at or below half HP) pushes the front harder.
  const riftInfo = getRiftInfo(board);
  const usedTargets = new Set(intents.map((i) => `${i.target.r},${i.target.c}`));
  let spreadBudget =
    2 + (state.wave.index >= 2 ? 1 : 0) + (state.stage >= 3 ? 1 : 0);
  const enraged = riftInfo && riftInfo.hp <= Math.ceil(riftInfo.maxHp / 2);
  if (enraged) spreadBudget += 1;
  if (riftInfo) {
    const mother = { r: riftInfo.r, c: riftInfo.c };
    const spit = ordered
      .filter(
        (pt) =>
          !isCoreCell(pt.r, pt.c, core) &&
          board[pt.r][pt.c] === null &&
          Math.abs(pt.r - mother.r) + Math.abs(pt.c - mother.c) === 1 &&
          !usedTargets.has(`${pt.r},${pt.c}`)
      )
      .slice(0, enraged ? 2 : 1);
    for (const pt of spit) {
      usedTargets.add(`${pt.r},${pt.c}`);
      intents.push({
        id: nextUid('intent'),
        origin: mother,
        target: { r: pt.r, c: pt.c },
        kind: 'spawn',
      });
    }
  }

  // 3) The mother crawls one step through her own corruption, always toward
  //    the Core. She eats an adjacent Blight cell to move and leaves fresh
  //    spores in her wake, so her zone never shrinks. If the player blasts
  //    her path before the tick resolves, the crawl fizzles.
  if (riftInfo) {
    const mother = { r: riftInfo.r, c: riftInfo.c };
    const motherDist = distToCore(mother);
    let crawl: { r: number; c: number } | null = null;
    for (const d of ORTHO_DIRS) {
      const nr = mother.r + d.dr;
      const nc = mother.c + d.dc;
      if (!inBounds(nr, nc)) continue;
      const occupant = board[nr][nc];
      if (!occupant || occupant.faction !== 'blight' || occupant.blightKind === 'rift') {
        continue;
      }
      const pt = { r: nr, c: nc };
      if (distToCore(pt) < motherDist) {
        if (
          !crawl ||
          distToCore(pt) < distToCore(crawl) ||
          (distToCore(pt) === distToCore(crawl) && pt.r < crawl.r)
        ) {
          crawl = pt;
        }
      }
    }
    if (crawl) {
      intents.push({
        id: nextUid('intent'),
        origin: mother,
        target: crawl,
        kind: 'advance',
      });
    }
  }

  for (const pt of ordered) {
    if (spreadBudget <= 0) break;
    if (isCoreCell(pt.r, pt.c, core)) continue;
    if (board[pt.r][pt.c] !== null) continue; // unit strikes already queued
    if (usedTargets.has(`${pt.r},${pt.c}`)) continue;
    spreadBudget -= 1;
    usedTargets.add(`${pt.r},${pt.c}`);
    intents.push({
      id: nextUid('intent'),
      origin: pt.sources[0],
      target: { r: pt.r, c: pt.c },
      kind: 'spawn',
    });
  }

  return intents;
}

function refreshIntents(state: RunState): RunState {
  return {
    ...state,
    wave: {
      ...state.wave,
      intents: computeEnemyIntents(state, state.board, state.core),
    },
  };
}

// The infection starts as a tight blob around the wave's Rift, laid out in
// BFS ring order so the corruption visibly radiates from that single point.
function spawnWaveBlob(
  board: Board,
  spec: WaveEnemySpec,
  core: { r: number; c: number },
  rift: Coord | null
): void {
  if (!rift) return;
  const ringOrder: Coord[] = [];
  const seen = new Set<string>([`${rift.r},${rift.c}`]);
  let ring: Coord[] = [rift];
  while (ring.length > 0 && ringOrder.length < 12) {
    const next: Coord[] = [];
    for (const pt of ring) {
      for (const d of ORTHO_DIRS) {
        const nr = pt.r + d.dr;
        const nc = pt.c + d.dc;
        if (!inBounds(nr, nc) || isCoreCell(nr, nc, core)) continue;
        if (board[nr][nc] !== null) continue;
        const k = `${nr},${nc}`;
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ r: nr, c: nc });
        ringOrder.push({ r: nr, c: nc });
      }
    }
    ring = next;
  }

  let idx = 0;
  const place = (kind: BlightKind, hp: number) => {
    while (idx < ringOrder.length) {
      const pt = ringOrder[idx];
      idx += 1;
      if (board[pt.r][pt.c] === null) {
        board[pt.r][pt.c] = makeBlightCell(kind, hp);
        return;
      }
    }
  };
  for (let i = 0; i < spec.hives; i += 1) place('hive', spec.hiveHp);
  for (let i = 0; i < spec.thorns; i += 1) place('thorn', 2);
  for (let i = 0; i < spec.spores; i += 1) place('spore', 1);
}

// The mother is the stage's single win condition. It anchors at a random
// valid cell, so each run offers a different tactical layout.
function spawnWaveRift(
  board: Board,
  spec: WaveEnemySpec,
  core: { r: number; c: number },
  motherHp: number
): Coord | null {
  const candidates: Coord[] = [];
  const seen = new Set<string>();
  const consider = (r: number, c: number) => {
    if (!inBounds(r, c) || isCoreCell(r, c, core)) return;
    if (board[r][c] !== null) return;
    if (Math.abs(r - core.r) + Math.abs(c - core.c) < 3) return;
    const k = `${r},${c}`;
    if (seen.has(k)) return;
    seen.add(k);
    candidates.push({ r, c });
  };

  for (const rift of spec.rifts) {
    consider(rift.r, rift.c);
    for (const d of ORTHO_DIRS) consider(rift.r + d.dr, rift.c + d.dc);
  }
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) consider(r, c);
  }

  const pt = shuffle(candidates)[0];
  if (!pt) return null;
  board[pt.r][pt.c] = makeBlightCell('rift', motherHp);
  return pt;
}

export function startWave(state: RunState, waveIndex = 1): RunState {
  const plan = getWavePlan(state.stage);
  const spec = plan.waves[Math.min(waveIndex - 1, plan.waves.length - 1)];
  const total = getTotalWaves(state.stage);
  const board = cloneBoard(state.board);
  const riftCoord = spawnWaveRift(board, spec, state.core, getMotherMaxHp(state.stage));
  spawnWaveBlob(board, spec, state.core, riftCoord);

  const base = getWaveEnergy(state.stage, waveIndex - 1);
  const carryover = waveIndex > 1 ? Math.min(3, Math.max(0, state.wave.budget.energy)) : 0;
  const budget: DeployBudget = {
    energy: base + carryover,
    maxEnergy: base + carryover,
    carryoverCap: 3,
  };
  const bossId = getWaveBoss(state.stage) ?? spec.bossId ?? null;
  const boss = bossId ? { id: bossId } : null;
  const loadout = createLoadout(state.stage, state.blockMods.mod_enchant_craft || 0);

  const wave: WaveState = {
    index: waveIndex,
    total,
    phase: 'DEPLOY',
    budget,
    intents: [],
    kills: 0,
    coreDamage: 0,
    surgeCount: 0,
    tickCount: 0,
  };

  const next: RunState = {
    ...state,
    board,
    loadout,
    boss,
    wave,
    swapsRemaining: 1,
    purgedThisTurn: false,
    combo: 0,
    comboShieldUsedThisStage: false,
  };
  return refreshIntents(next);
}

export function applyDeployUnit(
  state: RunState,
  unitType: UnitType,
  r: number,
  c: number,
  direction?: Direction
): { nextState: RunState; feedback: ClearFeedback | null } | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'DEPLOY') return null;
  const cost = UNIT_ENERGY_COST[unitType];
  if (state.wave.budget.energy < cost) return null;
  // Empty cells deploy normally; cells held by your own units are REPLACE
  // deployments (the old body is sacrificed, the new unit lands in its place).
  if (!canDeployOn(state.board, r, c, state.core)) return null;

  const template = state.loadout.find((t) => t.unitType === unitType);
  const tile: HandTile = {
    uid: nextUid('deploy'),
    unitType,
    color: UNIT_SPECS[unitType].color,
    direction: direction ?? template?.direction ?? 'up',
    enchant: template?.enchant,
    placed: false,
  };

  const board = cloneBoard(state.board);
  const terrain = cloneTerrain(state.terrain);
  board[r][c] = null; // replace-deploy: clear the sacrificed body first
  const evalRes = simulateCombatPlacement(state, board, tile, r, c, true);

  let addedScore = 10;
  const purgeCounter = evalRes.newPurgeCounter;
  let stageArcMult = state.stageArcMult;
  const coins = state.coins + evalRes.goldEarned;
  const newCombo = evalRes.newCombo;
  const growthBaseBonus = state.growthBaseBonus + evalRes.growthBonusGain;
  const crushesThisRun = state.crushesThisRun + evalRes.crushesGain;
  let purgedThisTurn = state.purgedThisTurn;

  if (terrain[r]?.[c] === 'gold_vein') terrain[r][c] = null;
  if (evalRes.feedback) {
    if (evalRes.feedback.purgedCount > 0) purgedThisTurn = true;
    addedScore += evalRes.feedback.totalPoints;
    stageArcMult = Number((stageArcMult + evalRes.arcMultGain).toFixed(2));
    for (const pt of evalRes.feedback.purgedCoords) {
      if (terrain[pt.r]?.[pt.c] === 'gold_vein') terrain[pt.r][pt.c] = null;
    }
  }

  const next: RunState = {
    ...state,
    board,
    terrain,
    coins,
    stageScore: state.stageScore + addedScore,
    totalScore: state.totalScore + addedScore,
    combo: newCombo,
    purgeCounter,
    stageArcMult,
    growthBaseBonus,
    crushesThisRun,
    purgedThisTurn,
    wave: {
      ...state.wave,
      budget: { ...state.wave.budget, energy: state.wave.budget.energy - cost },
    },
  };
  return { nextState: refreshIntents(next), feedback: evalRes.feedback };
}

// Continuous loop: one enemy action tick, replayed from the telegraph the
// player saw before deploying. The wave ends when the Rift is destroyed.
export function resolveEnemyTick(
  state: RunState,
  intentsOverride?: EnemyIntent[]
): AssaultResult {
  const board = cloneBoard(state.board);
  const core = { ...state.core };
  const events: AssaultEvent[] = [];
  const intents = intentsOverride ?? state.wave.intents;
  let coreDamage = 0;
  let garrisonKills = 0;
  let garrisonHits = 0;
  let garrisonScore = 0;

  const riftAtStart = getRiftInfo(board);

  // If the deployment already shattered the rift, the wave is over: no final
  // enemy swing. This makes the killing blow feel immediate and rewarding.
  if (riftAtStart) {
    for (const intent of intents) {
      const source = board[intent.origin.r]?.[intent.origin.c];
      if (!source || source.faction !== 'blight') continue;

      if (intent.kind === 'strike_core') {
        const dmg = intent.dmg ?? 1;
        core.hp = Math.max(0, core.hp - dmg);
        coreDamage += dmg;
        events.push({ kind: 'strike_core', from: intent.origin, to: intent.target, dmg });
      } else if (intent.kind === 'strike_unit') {
        const target = board[intent.target.r][intent.target.c];
        if (target?.faction === 'unit') {
          const dmg = intent.dmg ?? 1;
          const nextShield = (target.shieldHp || 1) - dmg;
          const event: AssaultEvent = {
            kind: 'strike_unit',
            from: intent.origin,
            to: intent.target,
            dmg,
          };
          if (nextShield <= 0) {
            board[intent.target.r][intent.target.c] = makeBlightCell('husk', 2);
            event.killedUnit = true;
          } else {
            board[intent.target.r][intent.target.c] = { ...target, shieldHp: nextShield };
          }
          events.push(event);
        }
      } else if (intent.kind === 'advance') {
        // Mother crawl: she eats an adjacent Blight cell to move into it and
        // leaves fresh spores in her wake. Fizzles if her path was purged.
        const dest = board[intent.target.r][intent.target.c];
        const isMother = source.blightKind === 'rift';
        const pathClear =
          isMother &&
          dest !== null &&
          dest.faction === 'blight' &&
          dest.blightKind !== 'rift';
        if (pathClear) {
          board[intent.target.r][intent.target.c] = source;
          board[intent.origin.r][intent.origin.c] = makeBlightCell('spore', 1);
          events.push({ kind: 'advance', from: intent.origin, to: intent.target });
        }
      } else {
        // Infection creep: engulf the telegraphed cell. Whatever is there when
        // the front arrives takes the hit — a fresh deployment blocks the
        // spread by soaking the hit instead.
        const tr = intent.target.r;
        const tc = intent.target.c;
        const occupant = board[tr][tc];
        if (isCoreCell(tr, tc, core)) {
          const dmg = intent.dmg ?? 1;
          core.hp = Math.max(0, core.hp - dmg);
          coreDamage += dmg;
          events.push({ kind: 'strike_core', from: intent.origin, to: intent.target, dmg });
        } else if (occupant?.faction === 'unit') {
          const dmg = intent.dmg ?? 1;
          const nextShield = (occupant.shieldHp || 1) - dmg;
          const event: AssaultEvent = {
            kind: 'strike_unit',
            from: intent.origin,
            to: intent.target,
            dmg,
          };
          if (nextShield <= 0) {
            board[tr][tc] = makeBlightCell('husk', 2);
            event.killedUnit = true;
          } else {
            board[tr][tc] = { ...occupant, shieldHp: nextShield };
          }
          events.push(event);
        } else if (occupant === null) {
          board[tr][tc] = makeBlightCell('spore', 1);
          events.push({ kind: 'spawn', from: intent.origin, to: intent.target });
        }
      }
    }

    // Garrison units return fire after every enemy action.
    const garrison = performGarrisonActions(state, board);
    garrisonKills = garrison.kills;
    garrisonHits = garrison.hits;
    const garrisonMult = 1 + state.combo * 0.5 + state.stageArcMult;
    garrisonScore =
      garrisonKills > 0 || garrisonHits > 0
        ? Math.round((garrisonKills * 70 + garrisonHits * 15) * garrisonMult)
        : 0;
  }

  // ===== POWER GRID: the Core and every garrison unit generate energy. =====
  // Core: +1 every tick (baseline income). Units: +1 every 2nd tick, phases
  // staggered per unit so income is smooth; merged elites (3+ shield) fire
  // every tick. Income only flows while the siege is still on.
  const tickCount = state.wave.tickCount + 1;
  let energyProduced = 0;
  const blightCountAfterPre = countBlightCells(board);
  const coreBreachedPre = core.hp <= 0;
  const overloadedPre = blightCountAfterPre >= BLIGHT_OVERLOAD_LIMIT;
  const riftAlivePre = getRiftInfo(board) !== null;
  if (riftAlivePre && !coreBreachedPre && !overloadedPre) {
    energyProduced += 1; // Core baseline
    let unitIdx = 0;
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = board[r][c];
        if (!cell || cell.faction !== 'unit') continue;
        const elite = (cell.maxShield ?? cell.shieldHp ?? 1) >= 3;
        if (elite || (tickCount + unitIdx) % 2 === 0) energyProduced += 1;
        unitIdx += 1;
      }
    }
  }

  const blightCountAfter = countBlightCells(board);
  const coreBreached = core.hp <= 0;
  const overloaded = blightCountAfter >= BLIGHT_OVERLOAD_LIMIT;
  const riftAfter = getRiftInfo(board);
  const waveCleared = !coreBreached && !overloaded && riftAfter === null;
  const stageCleared = waveCleared && state.wave.index >= state.wave.total;

  // The wave no longer ends because the player ran dry. Instead, an empty
  // budget triggers a SURGE: +2 energy so the player can keep deploying, while
  // the infection front keeps creeping outward. Grid income lands first.
  let surgeCount = state.wave.surgeCount;
  let surged = false;
  let energy = Math.min(
    state.wave.budget.maxEnergy,
    state.wave.budget.energy + energyProduced
  );
  if (riftAfter && !coreBreached && !overloaded && !waveCleared && energy < 2) {
    surged = true;
    surgeCount += 1;
    energy = Math.min(state.wave.budget.maxEnergy, energy + 2);
  }

  let phase: RunState['phase'] = state.phase;
  let gameOverReason: RunState['gameOverReason'] = null;
  if (coreBreached) {
    phase = 'GAME_OVER';
    gameOverReason = 'core_breached';
  } else if (overloaded) {
    phase = 'GAME_OVER';
    gameOverReason = 'blight_overload';
  }

  const nextWave: WaveState = {
    ...state.wave,
    phase: stageCleared ? 'STAGE_CLEAR' : waveCleared ? 'WAVE_CLEAR' : 'DEPLOY',
    budget: { ...state.wave.budget, energy },
    intents: [],
    coreDamage,
    kills: state.wave.kills + garrisonKills,
    surgeCount,
    tickCount,
  };

  const nextState: RunState = {
    ...state,
    board,
    core,
    phase,
    gameOverReason,
    wave: nextWave,
    stageScore: state.stageScore + garrisonScore,
    totalScore: state.totalScore + garrisonScore,
    combo: garrisonKills > 0 ? state.combo + 1 : state.combo,
  };

  return {
    nextState:
      nextState.phase === 'PLAYING' && nextState.wave.phase === 'DEPLOY'
        ? refreshIntents(nextState)
        : nextState,
    events,
    coreDamage,
    waveCleared,
    stageCleared,
    surged,
    energyProduced,
  };
}

export interface DeployTickResult {
  nextState: RunState;
  feedback: ClearFeedback | null;
  tick: AssaultResult;
}

// One deployment = one enemy action. The telegraph shown before placing is
// replayed against the post-placement board, so blocking a lane works exactly
// as previewed. After the tick the next telegraph is refreshed automatically.
export function deployAndTick(
  state: RunState,
  unitType: UnitType,
  r: number,
  c: number,
  direction?: Direction
): DeployTickResult | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'DEPLOY') return null;
  const telegraphed = state.wave.intents;
  const deployed = applyDeployUnit(state, unitType, r, c, direction);
  if (!deployed) return null;
  const tick = resolveEnemyTick(deployed.nextState, telegraphed);
  return { nextState: tick.nextState, feedback: deployed.feedback, tick };
}

export function advanceWave(state: RunState): RunState {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'WAVE_CLEAR') return state;
  if (state.wave.index >= state.wave.total) {
    return { ...state, wave: { ...state.wave, phase: 'STAGE_CLEAR' } };
  }
  return startWave(state, state.wave.index + 1);
}

export interface NetworkStrikeResult {
  nextState: RunState;
  destroyed: Coord[];
  damaged: boolean;
  points: number;
  tick: AssaultResult;
}

// NETWORK STRIKE — fire directly at a corruption cell from your grid. Costs 2
// energy, deals 2 damage, and consumes the tick (the enemy acts right after),
// exactly like a deployment. The card in hand stays selected: striking is a
// basic action of the network, not a card.
export function strikeAndTick(
  state: RunState,
  r: number,
  c: number
): NetworkStrikeResult | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'DEPLOY') return null;
  if (state.wave.budget.energy < 2) return null;
  if (!canStrikeAt(state.board, r, c, state.core)) return null;

  const telegraphed = state.wave.intents;
  const board = cloneBoard(state.board);
  const cell = board[r][c]!;
  const hp = cell.hp || 1;
  const mult = 1 + state.combo * 0.5 + state.stageArcMult;
  const destroyed: Coord[] = [];
  let damaged = false;
  let points = 0;
  if (hp <= 2) {
    board[r][c] = null;
    destroyed.push({ r, c });
    points = Math.round(70 * mult);
  } else {
    board[r][c] = { ...cell, hp: hp - 2 };
    damaged = true;
    points = Math.round(15 * mult);
  }

  const intermediate: RunState = {
    ...state,
    board,
    stageScore: state.stageScore + points,
    totalScore: state.totalScore + points,
    combo: destroyed.length > 0 ? state.combo + 1 : state.combo,
    wave: {
      ...state.wave,
      budget: { ...state.wave.budget, energy: state.wave.budget.energy - 2 },
      kills: state.wave.kills + destroyed.length,
    },
  };
  const tick = resolveEnemyTick(intermediate, telegraphed);
  return { nextState: tick.nextState, destroyed, damaged, points, tick };
}

export function rateStage(state: RunState): { stars: 0 | 1 | 2 | 3; goldBonus: number } {
  const hpRatio = state.core.hp / Math.max(1, state.core.maxHp);
  let stars: 0 | 1 | 2 | 3 = 1;
  if (hpRatio >= 0.8) stars = 2;
  if (hpRatio >= 0.99) stars = 3;
  const goldBonus = stars * 3 + Math.floor(state.wave.budget.energy / 2);
  return { stars, goldBonus };
}

export function applySwapCells(
  state: RunState,
  a: Coord,
  b: Coord
): { nextState: RunState } | null {
  if (state.phase !== 'PLAYING' || state.swapsRemaining <= 0) return null;
  if (!canSwapCells(state.board, a, b, state.core)) return null;

  const board = cloneBoard(state.board);
  const tmp = board[a.r][a.c];
  board[a.r][a.c] = board[b.r][b.c];
  board[b.r][b.c] = tmp;

  const nextSwaps = state.swapsRemaining - 1;
  return {
    nextState: refreshIntents({ ...state, board, swapsRemaining: nextSwaps }),
  };
}

// Merge two adjacent same-type units into an elite: +1 rank (max 3), +1 maxShield
// per rank, shields fully restored, the second unit's cell is freed. Counts as
// the turn's swap action. This is the valve against board clutter.
export function applyMergeUnits(
  state: RunState,
  a: Coord,
  b: Coord
): { nextState: RunState; mergedAt: Coord; removedAt: Coord; points: number } | null {
  if (state.phase !== 'PLAYING' || state.swapsRemaining <= 0) return null;
  if (!canSwapCells(state.board, a, b, state.core)) return null;
  const cellA = state.board[a.r][a.c];
  const cellB = state.board[b.r][b.c];
  if (!cellA || !cellB) return null;
  if (cellA.faction !== 'unit' || cellB.faction !== 'unit') return null;
  if (!cellA.unitType || cellA.unitType !== cellB.unitType) return null;

  const board = cloneBoard(state.board);
  const keep = board[a.r][a.c]!;
  const other = board[b.r][b.c]!;
  const rank = Math.min(3, Math.max(keep.rank || 1, other.rank || 1) + 1);
  const spec = UNIT_SPECS[keep.unitType!];
  const bastionBonus =
    state.relics.includes('bastion_plate') && spec.baseShield > 0 ? 1 : 0;
  const maxShield = spec.baseShield + bastionBonus + (rank - 1);
  board[a.r][a.c] = {
    ...keep,
    rank,
    maxShield,
    shieldHp: maxShield,
  };
  board[b.r][b.c] = null;

  const points = 30;
  const nextSwaps = state.swapsRemaining - 1;
  return {
    nextState: refreshIntents({
      ...state,
      board,
      swapsRemaining: nextSwaps,
      stageScore: state.stageScore + points,
      totalScore: state.totalScore + points,
    }),
    mergedAt: a,
    removedAt: b,
    points,
  };
}

// (legacy discard removed — cards no longer exist in the energy model)

export function applySingleBomb(
  state: RunState,
  centerR: number,
  centerC: number
): {
  nextState: RunState;
  clearedCoords: Coord[];
  clearedColors: Record<string, BlockColor>;
  points: number;
  goldEarned: number;
} {
  const board = cloneBoard(state.board);
  const terrain = cloneTerrain(state.terrain);
  const clearedCoords: Coord[] = [];
  const clearedColors: Record<string, BlockColor> = {};
  let goldEarned = 0;
  let blightKilled = 0;
  let hivesKilled = 0;

  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      const r = centerR + dr;
      const c = centerC + dc;
      if (!inBounds(r, c)) continue;
      clearedCoords.push({ r, c });
      const cell = board[r][c];
      if (cell?.faction === 'blight') {
        const nextHp = (cell.hp || 1) - 3;
        if (nextHp <= 0) {
          clearedColors[`${r},${c}`] = 'red';
          blightKilled += 1;
          if (cell.blightKind === 'hive') {
            hivesKilled += 1;
            goldEarned += 1;
          }
          board[r][c] = null;
        } else {
          board[r][c] = { ...cell, hp: nextHp };
        }
      }
      if (terrain[r][c] === 'gold_vein') {
        goldEarned += 2;
        terrain[r][c] = null;
      }
    }
  }

  if (state.relics.includes('midas_touch') && hivesKilled > 0) {
    goldEarned += hivesKilled * 2;
  }

  const mult = 1 + state.combo * 0.5 + state.stageArcMult;
  const points = blightKilled > 0 ? Math.round((blightKilled * 95 + hivesKilled * 200) * mult) : 0;

  if (countBlightCells(board) === 0) {
    spawnBlightWave(board, 4, 1, 0, 2, state.core);
  }

  const idx = state.consumables.indexOf('single_bomb');
  const nextConsumables = [...state.consumables];
  if (idx !== -1) nextConsumables.splice(idx, 1);

  return {
    nextState: settleWaveIfRiftGone({
      ...state,
      phase: 'PLAYING',
      board,
      terrain,
      consumables: nextConsumables,
      stageScore: state.stageScore + points,
      totalScore: state.totalScore + points,
      coins: state.coins + goldEarned,
      gameOverReason: null,
    }),
    clearedCoords,
    clearedColors,
    points,
    goldEarned,
  };
}

export function applyReviveBlast(state: RunState): {
  nextState: RunState;
  clearedCoords: Coord[];
  clearedColors: Record<string, BlockColor>;
} {
  const board = cloneBoard(state.board);
  const clearedCoords: Coord[] = [];
  const clearedColors: Record<string, BlockColor> = {};

  for (let r = 2; r <= 4; r += 1) {
    for (let c = 2; c <= 4; c += 1) {
      clearedCoords.push({ r, c });
      if (board[r][c]?.faction === 'blight') {
        clearedColors[`${r},${c}`] = 'red';
        board[r][c] = null;
      }
    }
  }

  // Also purge up to 5 extra spores if Blight is still near overload limit
  const extraSpores: Coord[] = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]?.faction === 'blight') extraSpores.push({ r, c });
    }
  }
  for (const pt of shuffle(extraSpores).slice(0, 5)) {
    clearedCoords.push(pt);
    clearedColors[`${pt.r},${pt.c}`] = 'red';
    board[pt.r][pt.c] = null;
  }

  const nextLoadout = createLoadout(state.stage, state.blockMods.mod_enchant_craft || 0);

  return {
    nextState: settleWaveIfRiftGone({
      ...state,
      phase: 'PLAYING',
      board,
      core: { ...state.core, hp: state.core.maxHp },
      loadout: nextLoadout,
      swapsRemaining: Math.max(1, state.swapsRemaining),
      reviveUsed: true,
      gameOverReason: null,
    }),
    clearedCoords,
    clearedColors,
  };
}

export function createNewRun(luckyStart = false): RunState {
  const startingRelics: RelicId[] = luckyStart ? [randomFrom(RARE_RELIC_IDS)] : [];
  const unitLevels = createInitialUnitLevels();
  const { board, terrain } = populateStageBoard(
    null,
    1,
    null,
    startingRelics.includes('bastion_plate')
  );
  // Clear the seed blight so wave 1's own spawn is the only threat on the board.
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]?.faction === 'blight') board[r][c] = null;
    }
  }
  const corePos = getStageCorePos(1);
  const base: RunState = {
    phase: 'PLAYING',
    board,
    terrain,
    core: { r: corePos.r, c: corePos.c, hp: CORE_MAX_HP, maxHp: CORE_MAX_HP },
    loadout: createLoadout(1, 0),
    swapsRemaining: 1,
    stage: 1,
    boss: null,
    wave: {
      index: 1,
      total: getTotalWaves(1),
      phase: 'DEPLOY',
      budget: { energy: 6, maxEnergy: 6, carryoverCap: 3 },
      intents: [],
      kills: 0,
      coreDamage: 0,
      surgeCount: 0,
      tickCount: 0,
    },
    stageScore: 0,
    totalScore: 0,
    coins: 4,
    combo: 0,
    purgedThisTurn: false,
    relics: startingRelics,
    consumables: ['core_repair'],
    blockMods: createInitialBlockMods(),
    unitLevels,
    comboShieldUsedThisStage: false,
    purgeCounter: 0,
    stageArcMult: 0,
    crushesThisRun: 0,
    growthBaseBonus: 0,
    reviveUsed: false,
    stageStars: 0,
    shopOfferings: [],
    shopRerollUsedPaid: false,
    shopRerollUsedAd: false,
    shopTakeAllUsed: false,
    gameOverReason: null,
  };
  return startWave(base, 1);
}

export function generateShopOfferings(state: RunState): ShopCard[] {
  const unownedRelics = ALL_RELIC_IDS.filter((id) => !state.relics.includes(id));
  const cards: ShopCard[] = [];
  const usedKeys = new Set<string>();

  const tryPickCard = (
    preferred: 'relic' | 'unit_upgrade' | 'consumable' | 'block_mod',
    preferHighRarityRelic = false
  ): ShopCard => {
    const canOfferRelic = unownedRelics.length > 0 && state.relics.length < MAX_RELICS;
    const canOfferConsumable = state.consumables.length < MAX_CONSUMABLES;

    let category = preferred;
    if (category === 'relic' && !canOfferRelic) category = 'unit_upgrade';
    if (category === 'consumable' && !canOfferConsumable) category = 'unit_upgrade';

    if (category === 'relic') {
      let candidates = unownedRelics.filter((r) => !usedKeys.has(`relic:${r}`));
      if (preferHighRarityRelic) {
        const highRarity = candidates.filter((r) => RELIC_COPY[r].rarity !== 'common');
        if (highRarity.length > 0) candidates = highRarity;
      }
      if (candidates.length > 0) {
        const picked = randomFrom(candidates);
        usedKeys.add(`relic:${picked}`);
        return {
          uid: nextUid('shop'),
          category: 'relic',
          itemId: picked,
          rarity: RELIC_COPY[picked].rarity,
        };
      }
    }

    if (category === 'unit_upgrade') {
      const candidates = ALL_UNIT_TYPES.filter((u) => !usedKeys.has(`unit:${u}`));
      const picked = candidates.length > 0 ? randomFrom(candidates) : randomFrom(ALL_UNIT_TYPES);
      usedKeys.add(`unit:${picked}`);
      return {
        uid: nextUid('shop'),
        category: 'unit_upgrade',
        itemId: picked,
        rarity: UNIT_SPECS[picked].rarity,
      };
    }

    if (category === 'consumable') {
      const candidates = ALL_CONSUMABLE_IDS.filter((c) => !usedKeys.has(`consumable:${c}`));
      if (candidates.length > 0) {
        const picked = randomFrom(candidates);
        usedKeys.add(`consumable:${picked}`);
        return {
          uid: nextUid('shop'),
          category: 'consumable',
          itemId: picked,
          rarity: CONSUMABLE_COPY[picked].rarity,
        };
      }
    }

    const modCandidates = ALL_BLOCK_MOD_IDS.filter((m) => !usedKeys.has(`block_mod:${m}`));
    const pickedMod =
      modCandidates.length > 0 ? randomFrom(modCandidates) : randomFrom(ALL_BLOCK_MOD_IDS);
    usedKeys.add(`block_mod:${pickedMod}`);
    return {
      uid: nextUid('shop'),
      category: 'block_mod',
      itemId: pickedMod,
      rarity: BLOCK_MOD_COPY[pickedMod].rarity,
    };
  };

  cards.push(tryPickCard('relic', state.boss !== null));
  cards.push(tryPickCard('unit_upgrade'));
  cards.push(
    tryPickCard(
      state.consumables.length < MAX_CONSUMABLES && Math.random() < 0.48
        ? 'consumable'
        : 'block_mod'
    )
  );

  return cards;
}

export function transitionToShop(
  state: RunState,
  earlyCashOut: boolean
): { nextState: RunState; stageGoldBonus: number } {
  const baseClearGold = 4;
  const bossBountyGold = state.boss !== null ? 6 : 0;
  const rating = rateStage(state);
  const earlyBonus = earlyCashOut ? Math.round(state.wave.budget.energy * 2) : 0;
  const interestStacks = state.blockMods.mod_interest || 0;
  const interestGold =
    interestStacks > 0
      ? Math.min(5 * interestStacks, Math.floor(state.coins / 5) * interestStacks)
      : 0;
  const stageGoldBonus =
    baseClearGold + bossBountyGold + rating.goldBonus + earlyBonus + interestGold;

  const updatedCoins = state.coins + stageGoldBonus;
  const offerings = generateShopOfferings({ ...state, coins: updatedCoins });

  return {
    nextState: {
      ...state,
      phase: 'SHOP',
      coins: updatedCoins,
      stageStars: rating.stars,
      shopOfferings: offerings,
      shopRerollUsedPaid: false,
      shopRerollUsedAd: false,
      shopTakeAllUsed: false,
    },
    stageGoldBonus,
  };
}

export function advanceToNextStage(state: RunState): RunState {
  const nextStage = state.stage + 1;
  const { board, terrain } = populateStageBoard(
    state.board,
    nextStage,
    null,
    state.relics.includes('bastion_plate')
  );
  // The wave plan owns enemy placement — strip any seed blight from the map.
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]?.faction === 'blight') board[r][c] = null;
    }
  }
  const corePos = getStageCorePos(nextStage);
  const base: RunState = {
    ...state,
    phase: 'PLAYING',
    board,
    terrain,
    stage: nextStage,
    boss: null, // a boss only arrives on a stage's final wave
    // Core HP persists across stages — damage is permanent and only repairs heal it.
    core: {
      r: corePos.r,
      c: corePos.c,
      maxHp: CORE_MAX_HP,
      hp: Math.min(state.core.hp, CORE_MAX_HP),
    },
    stageScore: 0,
    stageStars: 0,
    combo: 0,
    stageArcMult: 0,
    comboShieldUsedThisStage: false,
    swapsRemaining: 1,
    purgedThisTurn: false,
    wave: {
      index: 1,
      total: getTotalWaves(nextStage),
      phase: 'DEPLOY',
      budget: { energy: 6, maxEnergy: 6, carryoverCap: 3 },
      intents: [],
      kills: 0,
      coreDamage: 0,
      surgeCount: 0,
      tickCount: 0,
    },
    shopOfferings: [],
    gameOverReason: null,
  };
  return startWave(base, 1);
}

export function claimShopCard(state: RunState, card: ShopCard): RunState {
  if (card.category === 'relic') {
    const id = card.itemId as RelicId;
    if (state.relics.includes(id) || state.relics.length >= MAX_RELICS) {
      return { ...state, coins: state.coins + 4 };
    }
    return { ...state, relics: [...state.relics, id] };
  }

  if (card.category === 'unit_upgrade') {
    const id = card.itemId as UnitType;
    return {
      ...state,
      unitLevels: {
        ...state.unitLevels,
        [id]: (state.unitLevels[id] || 1) + 1,
      },
    };
  }

  if (card.category === 'consumable') {
    const id = card.itemId as ConsumableId;
    if (state.consumables.length >= MAX_CONSUMABLES) {
      return { ...state, coins: state.coins + 3 };
    }
    return { ...state, consumables: [...state.consumables, id] };
  }

  const modId = card.itemId as BlockModId;
  return {
    ...state,
    blockMods: {
      ...state.blockMods,
      [modId]: (state.blockMods[modId] || 0) + 1,
    },
  };
}
