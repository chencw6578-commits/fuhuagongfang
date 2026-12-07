import {
  ALL_BLOCK_MOD_IDS,
  ALL_CONSUMABLE_IDS,
  ALL_RELIC_IDS,
  ALL_UNIT_TYPES,
  CAMPAIGN_FINAL_STAGE,
  CORE_SHOCKWAVE_BASE_CD,
  DIFFICULTY_SPECS,
  ENEMY_BASE_STATS,
  getShopCardPrice,
  RARE_RELIC_IDS,
  SHOP_ENERGY_BOOST_AMOUNT,
  SHOP_ENERGY_BOOST_COST,
  SHOP_REROLL_GOLD_COST,
  UNIT_SPECS,
} from './catalog';
import { BLOCK_MOD_COPY, CONSUMABLE_COPY, RELIC_COPY, UNIT_COPY } from './i18n';
import {
  getStageAffix,
  getStageCorePos,
  getStageTheme,
  isBossStageNumber,
} from './stageThemes';
import {
  BeatOutcome,
  Board,
  BossState,
  Cell,
  CombatBeamFx,
  CombatExplosionFx,
  CombatFloatFx,
  CombatPushFx,
  ConsumableId,
  Coord,
  DifficultyId,
  Direction,
  DraftCard,
  EnemyInstance,
  EnemyKind,
  MetaUpgradeId,
  RelicId,
  RunState,
  ShopCard,
  TerrainGrid,
  UnitInstance,
  UnitType,
  WaveState,
} from './types';
import {
  buildWaveSpawnQueue,
  getTotalWaves,
  getWaveBoss,
  getWaveEntrySpec,
} from './wavePlan';

export const GRID_SIZE = 9;
export const CORE_MAX_HP = 20;
export const MAX_RELICS = 5;
export const MAX_CONSUMABLES = 2;
export const ENERGY_CARRYOVER_CAP = 3;

export type SynergyId = 'pulse_blast' | 'flank_pulse' | 'ram_flank' | 'ram_bastion';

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
  { dr: -1, dc: 1 },
  { dr: 0, dc: 1 },
  { dr: 1, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: -1 },
  { dr: 0, dc: -1 },
  { dr: -1, dc: -1 },
];

let idSeq = 1;
export function nextUid(prefix = 'id'): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
}

export function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE;
}

export function isCoreCell(r: number, c: number, core: { r: number; c: number }): boolean {
  return r === core.r && c === core.c;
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
  return board.map((row) =>
    row.map((cell) => {
      if (!cell) return null;
      return {
        ...cell,
        ...(cell.unit ? { unit: { ...cell.unit } } : {}),
        ...(cell.enemy ? { enemy: { ...cell.enemy } } : {}),
      };
    })
  );
}

export function cloneTerrain(terrain: TerrainGrid): TerrainGrid {
  return terrain.map((row) => [...row]);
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

export function rotateDirection(dir: Direction): Direction {
  const idx = DIRECTIONS.indexOf(dir);
  return DIRECTIONS[(idx + 1) % DIRECTIONS.length];
}

export function createInitialUnitLevels(): Record<UnitType, number> {
  return { flank: 1, pulse: 1, ram: 1, blast: 1 };
}

export function createInitialBlockMods(): Record<string, number> {
  return {
    mod_flank_power: 0,
    mod_pulse_power: 0,
    mod_blast_power: 0,
    mod_ram_power: 0,
    mod_interest: 0,
    mod_enchant_craft: 0,
  };
}

export function getUnitMaxShield(
  unitType: UnitType,
  star: 1 | 2 | 3,
  relics: RelicId[],
  extraShield = 0
): number {
  const base = UNIT_SPECS[unitType].baseShield;
  const starBonus = star === 1 ? 0 : star === 2 ? 2 : 5;
  const relicBonus =
    (relics.includes('bastion_plate') ? 2 : 0) +
    (relics.includes('combo_shield') ? 2 : 0);
  return base + starBonus + relicBonus + extraShield;
}

export function getUnitActiveSynergies(board: Board, r: number, c: number): SynergyId[] {
  const cell = board[r]?.[c];
  if (!cell || cell.faction !== 'unit' || !cell.unit) return [];
  const uType = cell.unit.unitType;
  const synergies: SynergyId[] = [];
  const hasAdj = (targetType: UnitType) =>
    ORTHO_DIRS.some((d) => {
      const nb = board[r + d.dr]?.[c + d.dc];
      return nb?.faction === 'unit' && nb.unit && !nb.unit.offline && nb.unit.unitType === targetType;
    });
  const hasNear = (targetType: UnitType, radius = 2) => {
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        if (Math.abs(dr) + Math.abs(dc) > radius) continue;
        const nb = board[r + dr]?.[c + dc];
        if (nb?.faction === 'unit' && nb.unit && !nb.unit.offline && nb.unit.unitType === targetType) {
          return true;
        }
      }
    }
    return false;
  };

  if (uType === 'blast' && hasAdj('pulse')) synergies.push('pulse_blast');
  if (uType === 'pulse' && hasAdj('blast')) synergies.push('pulse_blast');
  if (uType === 'pulse' && hasAdj('flank')) synergies.push('flank_pulse');
  if (uType === 'flank' && hasAdj('pulse')) synergies.push('flank_pulse');
  if (uType === 'ram' && hasNear('flank', 2)) synergies.push('ram_flank');
  if (uType === 'flank' && hasNear('ram', 2)) synergies.push('ram_flank');
  if (uType === 'ram' && (hasAdj('pulse') || hasAdj('blast'))) synergies.push('ram_bastion');
  if ((uType === 'pulse' || uType === 'blast') && hasAdj('ram')) synergies.push('ram_bastion');

  return synergies;
}

export function getEffectiveUnitMaxShield(
  state: Pick<RunState, 'relics' | 'terrain' | 'board' | 'metaShieldBonus'>,
  unit: Pick<UnitInstance, 'unitType' | 'star'>,
  r?: number,
  c?: number
): number {
  let extra = 0;
  if (unit.star >= 2 && (state.metaShieldBonus || 0) > 0) {
    extra += state.metaShieldBonus || 0;
  }
  if (r !== undefined && c !== undefined) {
    if (state.terrain[r]?.[c] === 'overclock_rune') extra += 1;
    if (unit.unitType === 'ram' && getUnitActiveSynergies(state.board, r, c).includes('ram_bastion')) {
      extra += 2;
    }
  }
  return getUnitMaxShield(unit.unitType, unit.star, state.relics, extra);
}

export function getUnitCombatStats(
  state: RunState,
  unit: UnitInstance,
  r?: number,
  c?: number
): { dmg: number; crushDmg: number; range: number; fireInterval: number; activeSynergies: SynergyId[] } {
  const spec = UNIT_SPECS[unit.unitType];
  const level = state.unitLevels[unit.unitType] || 1;
  const starDmgBonus = unit.star === 1 ? 0 : unit.star === 2 ? 1 : 3;
  const levelDmgBonus = Math.max(0, level - 2);
  const lastStandBonus =
    state.relics.includes('last_stand') && state.core.hp <= Math.ceil(state.core.maxHp / 2)
      ? 1
      : 0;
  const tile = r !== undefined && c !== undefined ? state.terrain[r]?.[c] : null;
  const powerPadBonus = tile === 'power_pad' ? 1 : 0;
  const overclockRuneBonus = tile === 'overclock_rune' && spec.fireInterval === 1 ? 1 : 0;
  const unitOverclockBonus = unit.overclocked ? 2 : 0;
  const activeSynergies =
    r !== undefined && c !== undefined ? getUnitActiveSynergies(state.board, r, c) : [];
  const pulseBlastBonus =
    unit.unitType === 'blast' && activeSynergies.includes('pulse_blast') ? 1 : 0;

  let modDmgBonus = 0;
  if (unit.unitType === 'flank') modDmgBonus = state.blockMods.mod_flank_power || 0;
  if (unit.unitType === 'blast') modDmgBonus = state.blockMods.mod_blast_power || 0;
  if (unit.unitType === 'ram') modDmgBonus = state.blockMods.mod_ram_power || 0;

  const dmg =
    spec.baseDmg +
    starDmgBonus +
    levelDmgBonus +
    lastStandBonus +
    powerPadBonus +
    overclockRuneBonus +
    unitOverclockBonus +
    pulseBlastBonus +
    modDmgBonus;

  let range = spec.range;
  if (unit.unitType === 'pulse') {
    range =
      spec.range +
      (unit.star - 1) +
      (level >= 2 ? 1 : 0) +
      (activeSynergies.includes('flank_pulse') ? 1 : 0) +
      (state.blockMods.mod_pulse_power || 0);
  } else if (unit.unitType === 'flank') {
    range = spec.range + (unit.star - 1) + (level >= 2 ? 1 : 0);
  } else if (unit.unitType === 'ram') {
    range =
      spec.range +
      (unit.star >= 2 ? 1 : 0) +
      (level >= 2 ? 1 : 0) +
      (state.relics.includes('solar_echo') ? 2 : 0);
  } else if (unit.unitType === 'blast') {
    range = unit.star >= 2 ? 14 : spec.range + (level >= 2 ? 2 : 0);
  }

  const crushDmg =
    unit.unitType === 'ram'
      ? 2 +
        (unit.star - 1) +
        (state.relics.includes('solar_echo') ? 2 : 0) +
        (state.blockMods.mod_ram_power || 0)
      : 0;

  let fireInterval =
    (unit.unitType === 'ram' || unit.unitType === 'blast') && unit.star >= 3
      ? 1
      : spec.fireInterval;
  if (tile === 'overclock_rune' && fireInterval > 1) {
    fireInterval = Math.max(1, fireInterval - 1);
  }

  return { dmg, crushDmg, range, fireInterval, activeSynergies };
}

export function getUnitSellRefund(unitType: UnitType, star: 1 | 2 | 3): number {
  const base = UNIT_SPECS[unitType].cost;
  if (star === 1) return base;
  if (star === 2) return base * 2 - 1;
  return base * 4 - 2;
}

export function makeUnitCell(
  unitType: UnitType,
  star: 1 | 2 | 3,
  direction: Direction,
  relics: RelicId[],
  extraShield = 0
): Cell {
  const maxShield = getUnitMaxShield(unitType, star, relics, extraShield);
  return {
    id: nextUid('unit'),
    faction: 'unit',
    unit: {
      id: nextUid('u'),
      unitType,
      star,
      direction,
      shieldHp: maxShield,
      maxShield,
      offline: false,
      cooldown: 0,
      overclocked: false,
      damageDealt: 0,
      kills: 0,
    },
  };
}

export function makeRockCell(): Cell {
  return { id: nextUid('rock'), faction: 'rock' };
}

function makeRiftCell(riftIndex: number): Cell {
  return { id: nextUid('rift'), faction: 'rift', riftIndex };
}

export function makeEnemyCell(
  kind: EnemyKind,
  hp: number,
  coreDmg: number,
  shieldDmg: number,
  moveInterval: number,
  bossId?: BossState['id'],
  spawnedFrom?: Coord,
  shield?: number
): Cell {
  const initShield = shield ?? (kind === 'warden' ? 3 : 0);
  return {
    id: nextUid(kind),
    faction: 'enemy',
    enemy: {
      id: nextUid('e'),
      kind,
      hp,
      maxHp: hp,
      coreDmg,
      shieldDmg,
      moveInterval,
      moveCounter: 0,
      stunnedBeats: 0,
      slowedBeats: 0,
      ...(initShield > 0 ? { shield: initShield, maxShield: initShield } : {}),
      ...(spawnedFrom ? { spawnedFrom } : {}),
      ...(bossId ? { bossId } : {}),
      ...(kind === 'hive' || kind === 'boss' ? { spawnTimer: 2 } : {}),
      ...(kind === 'boss' ? { abilityCounter: 0, enraged: false } : {}),
    },
  };
}

// ============================================================================
// PATHFINDING & PREDICTED ROUTES
// ============================================================================

/**
 * 步长代价：普通格 10、险隘地形 14、玩家单位 26。
 * 单位只是"软障碍"——敌人会优先绕开，但不会被彻底堵死，
 * 因此保留了啃塔/破墙推进的战术空间，不会制造新的卡死。
 */
export const LANE_STEP_COST = 10;
export const LANE_STEP_COST_BARRIER = 14;
export const LANE_STEP_COST_UNIT = 26;

/** Consecutive failed spawn placements before the engine force-spawns anywhere. */
export const SPAWN_FAIL_FORCE_THRESHOLD = 3;
/** Consecutive beats with zero battlefield progress before the wave resolves. */
export const STALL_BREAKTHROUGH_BEATS = 36;
/**
 * Hard cap on how long a single wave may run. Measured normal waves peak
 * around 58 beats, so this is a generous backstop that only triggers when a
 * wave is genuinely stuck (e.g. a spawner locking itself in place).
 */
export const MAX_WAVE_BEATS = 150;

export function computeDistanceMap(
  board: Board,
  terrain: TerrainGrid,
  core: { r: number; c: number },
  _avoidEnemies = false,
  /** 是否把玩家单位计入距离场（塔能改变路线时开启） */
  includeUnits = false
): number[][] {
  const dist: number[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 9999)
  );
  const queue: Array<{ r: number; c: number; d: number }> = [
    { r: core.r, c: core.c, d: 0 },
  ];
  dist[core.r][core.c] = 0;

  while (queue.length > 0) {
    queue.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c);
    const cur = queue.shift()!;
    if (cur.d > dist[cur.r][cur.c]) continue;

    for (const dir of ORTHO_DIRS) {
      const nr = cur.r + dir.dr;
      const nc = cur.c + dir.dc;
      if (!inBounds(nr, nc)) continue;
      const cell = board[nr][nc];
      if (cell?.faction === 'rock' || cell?.faction === 'rift') continue;

      // Deterministic lane cost. With includeUnits the player's towers become soft
      // obstacles (higher step cost) so enemies prefer detouring around them.
      let stepCost: number = terrain[nr][nc] === 'barrier' ? LANE_STEP_COST_BARRIER : LANE_STEP_COST;
      if (includeUnits && cell?.faction === 'unit' && cell.unit && !cell.unit.offline) {
        stepCost = LANE_STEP_COST_UNIT;
      }
      const nd = cur.d + stepCost;
      if (nd < dist[nr][nc]) {
        dist[nr][nc] = nd;
        queue.push({ r: nr, c: nc, d: nd });
      }
    }
  }

  return dist;
}

function pickBestRouteStep(
  cur: Coord,
  dist: number[][],
  core: { r: number; c: number },
  board: Board
): Coord | null {
  const curDist = dist[cur.r][cur.c];
  const candidates: Array<{ r: number; c: number; d: number; manhattan: number }> = [];
  for (const dir of ORTHO_DIRS) {
    const nr = cur.r + dir.dr;
    const nc = cur.c + dir.dc;
    if (!inBounds(nr, nc)) continue;
    const cell = board[nr][nc];
    if (cell?.faction === 'rock' || cell?.faction === 'rift') continue;
    if (dist[nr][nc] < curDist) {
      candidates.push({
        r: nr,
        c: nc,
        d: dist[nr][nc],
        manhattan: Math.abs(nr - core.r) + Math.abs(nc - core.c),
      });
    }
  }
  candidates.sort((a, b) => a.d - b.d || a.manhattan - b.manhattan || a.r - b.r || a.c - b.c);
  const best = candidates[0];
  return best && best.d < 9000 ? { r: best.r, c: best.c } : null;
}

/**
 * Where a ground enemy should go next.
 * - `move`  : step into an empty cell (or the Core, which the caller resolves)
 * - `chew`  : the next cell holds a live tower, so the enemy stays and gnaws it
 * - `none`  : no legal descent, the enemy has to wait
 */
export type EnemyRouteAction =
  | { kind: 'move'; dest: Coord; cost: number }
  | { kind: 'chew'; target: Coord; cost: number }
  | { kind: 'none'; cost: number };

/**
 * Pick the square a downed (offline) tower can be vaulted over.
 * Only cells that are strictly closer to the Core than the enemy currently is
 * are considered — that keeps every enemy move a strict descent along the
 * distance field, which is what makes oscillation between two cells impossible.
 */
function pickVaultTarget(
  pos: Coord,
  unit: Coord,
  dist: number[][],
  board: Board,
  curDist: number
): Coord | null {
  const candidates: Coord[] = [];
  // Straight over the wreck, then the two cells flanking it.
  const dr = unit.r - pos.r;
  const dc = unit.c - pos.c;
  candidates.push({ r: unit.r + dr, c: unit.c + dc });
  for (const d of ORTHO_DIRS) {
    const vr = unit.r + d.dr;
    const vc = unit.c + d.dc;
    if (vr === pos.r && vc === pos.c) continue;
    candidates.push({ r: vr, c: vc });
  }

  let best: Coord | null = null;
  let bestDist = Infinity;
  for (const cand of candidates) {
    if (!inBounds(cand.r, cand.c)) continue;
    if (cand.r === pos.r && cand.c === pos.c) continue;
    if (board[cand.r][cand.c] !== null) continue;
    const d = dist[cand.r][cand.c];
    if (d >= curDist || d >= 9000) continue;
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return best;
}

/**
 * Decide how a ground enemy advances this beat.
 *
 * Every returned action strictly decreases the Core distance, so an enemy can
 * never bounce between two squares (which used to hang the wave forever when a
 * destroyed tower blocked the lane).
 */
export function pickGroundRouteAction(
  pos: Coord,
  dist: number[][],
  core: { r: number; c: number },
  board: Board
): EnemyRouteAction {
  const curDist = dist[pos.r][pos.c];
  let best: EnemyRouteAction = { kind: 'none', cost: Infinity };

  const consider = (action: EnemyRouteAction) => {
    if (action.cost < best.cost) best = action;
  };

  for (const dir of ORTHO_DIRS) {
    const nr = pos.r + dir.dr;
    const nc = pos.c + dir.dc;
    if (!inBounds(nr, nc)) continue;
    const cell = board[nr][nc];
    if (cell?.faction === 'rock' || cell?.faction === 'rift') continue;
    const d = dist[nr][nc];
    if (d >= curDist || d >= 9000) continue;

    if (!cell || isCoreCell(nr, nc, core)) {
      consider({ kind: 'move', dest: { r: nr, c: nc }, cost: d });
      continue;
    }
    if (cell.faction === 'unit' && cell.unit) {
      if (!cell.unit.offline) {
        // Live tower: chewing it is only worth it when no open lane is closer.
        consider({ kind: 'chew', target: { r: nr, c: nc }, cost: d });
        continue;
      }
      // Downed tower: vault over it, but only towards the Core.
      const vaulted = pickVaultTarget(pos, { r: nr, c: nc }, dist, board, curDist);
      if (vaulted) {
        consider({ kind: 'move', dest: vaulted, cost: dist[vaulted.r][vaulted.c] });
      }
    }
  }

  return best;
}

export function tracePathToCore(
  board: Board,
  terrain: TerrainGrid,
  core: { r: number; c: number },
  start: Coord,
  precomputedDist?: number[][]
): Coord[] {
  const dist = precomputedDist ?? computeDistanceMap(board, terrain, core);
  const path: Coord[] = [start];
  let cur = start;

  for (let step = 0; step < 36; step += 1) {
    if (Math.abs(cur.r - core.r) + Math.abs(cur.c - core.c) <= 1) {
      path.push({ r: core.r, c: core.c });
      break;
    }
    // No `seen` filter here: with towers as soft obstacles the optimal route can
    // legitimately curve back around, and blocking revisits would truncate the
    // preview mid-path.
    const next = pickBestRouteStep(cur, dist, core, board);
    if (!next) break;
    path.push(next);
    cur = next;
  }

  return path;
}

export function getPredictedEnemyPaths(state: RunState): Coord[][] {
  const paths: Coord[][] = [];
  // Include player units so the preview reflects the route enemies will actually
  // take once the player's towers are in the way (towers are soft obstacles).
  const distMap = computeDistanceMap(state.board, state.terrain, state.core, false, true);
  const coveredLaneCells = new Set<string>();

  // 1. Always trace canonical Rift -> Core lanes first
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = state.board[r][c];
      if (cell?.faction !== 'rift') continue;
      const entryCandidates: Array<{ r: number; c: number; d: number; manhattan: number }> = [];
      for (const d of ORTHO_DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (!inBounds(nr, nc)) continue;
        const nb = state.board[nr][nc];
        if (nb?.faction === 'rock' || nb?.faction === 'rift' || isCoreCell(nr, nc, state.core)) {
          continue;
        }
        entryCandidates.push({
          r: nr,
          c: nc,
          d: distMap[nr][nc],
          manhattan: Math.abs(nr - state.core.r) + Math.abs(nc - state.core.c),
        });
      }
      entryCandidates.sort((a, b) => a.d - b.d || a.manhattan - b.manhattan || a.r - b.r || a.c - b.c);
      const entry = entryCandidates[0];
      if (entry && entry.d < 9000) {
        const p = tracePathToCore(state.board, state.terrain, state.core, { r: entry.r, c: entry.c }, distMap);
        const fullPath = [{ r, c }, ...p];
        fullPath.forEach((pt) => coveredLaneCells.add(`${pt.r},${pt.c}`));
        paths.push(fullPath);
      }
    }
  }

  // 2. Also show paths for any enemies displaced off the main lane (e.g. Ram shove or Hive spawn)
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = state.board[r][c];
      if (cell?.faction === 'enemy' && !coveredLaneCells.has(`${r},${c}`)) {
        const p = tracePathToCore(state.board, state.terrain, state.core, { r, c }, distMap);
        p.forEach((pt) => coveredLaneCells.add(`${pt.r},${pt.c}`));
        paths.push(p);
      }
    }
  }

  return paths;
}

export function computeAirDistanceMap(
  board: Board,
  core: { r: number; c: number }
): number[][] {
  const dist: number[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 9999)
  );
  const queue: Array<{ r: number; c: number; d: number }> = [
    { r: core.r, c: core.c, d: 0 },
  ];
  dist[core.r][core.c] = 0;

  while (queue.length > 0) {
    queue.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c);
    const cur = queue.shift()!;
    if (cur.d > dist[cur.r][cur.c]) continue;

    for (const dir of ORTHO_DIRS) {
      const nr = cur.r + dir.dr;
      const nc = cur.c + dir.dc;
      if (!inBounds(nr, nc)) continue;
      if (board[nr][nc]?.faction === 'rift') continue;
      const nd = cur.d + 10;
      if (nd < dist[nr][nc]) {
        dist[nr][nc] = nd;
        queue.push({ r: nr, c: nc, d: nd });
      }
    }
  }

  return dist;
}

function pickBestAirRouteStep(
  cur: Coord,
  airDist: number[][],
  core: { r: number; c: number },
  board: Board,
  seen?: Set<string>
): Coord | null {
  const curDist = airDist[cur.r][cur.c];
  const candidates: Array<{ r: number; c: number; d: number; manhattan: number; steps: number }> = [];

  for (const dir of ORTHO_DIRS) {
    for (let step = 1; step <= 4; step += 1) {
      const nr = cur.r + dir.dr * step;
      const nc = cur.c + dir.dc * step;
      if (!inBounds(nr, nc)) break;
      const cell = board[nr][nc];
      if (cell?.faction === 'rift') break;
      if (cell?.faction === 'rock') {
        // Void Wisps fly/phase straight over rock obstacles to the first non-rock tile beyond
        continue;
      }
      if (seen && seen.has(`${nr},${nc}`)) break;
      if (airDist[nr][nc] < curDist || isCoreCell(nr, nc, core)) {
        candidates.push({
          r: nr,
          c: nc,
          d: airDist[nr][nc],
          manhattan: Math.abs(nr - core.r) + Math.abs(nc - core.c),
          steps: step,
        });
      }
      break;
    }
  }

  candidates.sort(
    (a, b) =>
      a.d - b.d ||
      a.manhattan - b.manhattan ||
      a.steps - b.steps ||
      a.r - b.r ||
      a.c - b.c
  );
  const best = candidates[0];
  return best && best.d < 9000 ? { r: best.r, c: best.c } : null;
}

export function getPredictedAirPaths(state: RunState): Coord[][] {
  const hasWispQueued = state.wave.spawnQueue.some((q) => q.kind === 'wisp');
  let hasWispOnBoard = false;
  for (let r = 0; r < GRID_SIZE && !hasWispOnBoard; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (state.board[r][c]?.faction === 'enemy' && state.board[r][c]?.enemy?.kind === 'wisp') {
        hasWispOnBoard = true;
        break;
      }
    }
  }
  if (!hasWispQueued && !hasWispOnBoard) return [];

  const airDist = computeAirDistanceMap(state.board, state.core);
  const paths: Coord[][] = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (state.board[r][c]?.faction !== 'rift') continue;
      const entry = pickBestAirRouteStep({ r, c }, airDist, state.core, state.board);
      if (!entry) continue;
      const path: Coord[] = [{ r, c }, entry];
      let cur = entry;
      const seen = new Set<string>([`${r},${c}`, `${entry.r},${entry.c}`]);
      for (let s = 0; s < 30; s += 1) {
        if (isCoreCell(cur.r, cur.c, state.core)) break;
        const next = pickBestAirRouteStep(cur, airDist, state.core, state.board, seen);
        if (!next) break;
        seen.add(`${next.r},${next.c}`);
        path.push(next);
        cur = next;
      }
      paths.push(path);
    }
  }

  return paths;
}

// ============================================================================
// FLANK LINK & PREVIEW HELPERS (SHARED BY ENGINE & CANVAS)
// ============================================================================

export function computeFlankLinks(
  board: Board,
  core: { r: number; c: number },
  hasWallAnchor: boolean,
  unitLevels: Record<UnitType, number>
): Array<{ from: Coord; to: Coord; star: 1 | 2 | 3; isWallLink: boolean; source: Coord }> {
  const links: Array<{
    from: Coord;
    to: Coord;
    star: 1 | 2 | 3;
    isWallLink: boolean;
    source: Coord;
  }> = [];
  const seenPairs = new Set<string>();

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction !== 'unit' || !cell.unit || cell.unit.offline) continue;
      if (cell.unit.unitType !== 'flank') continue;

      const star = cell.unit.star;
      const range = 4 + (star - 1) + ((unitLevels.flank || 1) >= 2 ? 1 : 0);

      for (const d of ALL_8_DIRS) {
        let hitEnemy = false;
        for (let step = 1; step <= range; step += 1) {
          const nr = r + d.dr * step;
          const nc = c + d.dc * step;
          if (!inBounds(nr, nc)) {
            if (hasWallAnchor && hitEnemy && step > 1) {
              links.push({
                from: { r, c },
                to: { r: nr - d.dr * 0.45, c: nc - d.dc * 0.45 },
                star,
                isWallLink: true,
                source: { r, c },
              });
            }
            break;
          }
          if (isCoreCell(nr, nc, core)) break;
          const nb = board[nr][nc];
          if (nb?.faction === 'rock' || nb?.faction === 'rift') {
            if (hasWallAnchor && hitEnemy && step > 1) {
              links.push({
                from: { r, c },
                to: { r: nr - d.dr * 0.45, c: nc - d.dc * 0.45 },
                star,
                isWallLink: true,
                source: { r, c },
              });
            }
            break;
          }
          if (nb?.faction === 'enemy') {
            hitEnemy = true;
            continue;
          }
          if (nb?.faction === 'unit' && nb.unit && !nb.unit.offline && nb.unit.unitType === 'flank') {
            const keyA = `${r},${c}`;
            const keyB = `${nr},${nc}`;
            const pairKey = keyA < keyB ? `${keyA}|${keyB}` : `${keyB}|${keyA}`;
            if (!seenPairs.has(pairKey)) {
              seenPairs.add(pairKey);
              const pairStar = Math.max(star, nb.unit.star) as 1 | 2 | 3;
              links.push({
                from: { r, c },
                to: { r: nr, c: nc },
                star: pairStar,
                isWallLink: false,
                source: { r, c },
              });
            }
            break;
          }
        }
      }
    }
  }

  return links;
}

export function previewUnitReach(
  state: RunState,
  unitType: UnitType,
  star: 1 | 2 | 3,
  direction: Direction,
  r: number,
  c: number
): { targetCoords: Coord[]; linkTargets: Coord[] } {
  const tempUnit: UnitInstance = {
    id: 'preview',
    unitType,
    star,
    direction,
    shieldHp: 3,
    maxShield: 3,
    offline: false,
    cooldown: 0,
  };
  const stats = getUnitCombatStats(state, tempUnit, r, c);
  const targetCoords: Coord[] = [];
  const linkTargets: Coord[] = [];

  if (unitType === 'pulse') {
    const dirs = star >= 3 ? ALL_8_DIRS : ORTHO_DIRS;
    for (const d of dirs) {
      for (let dist = 1; dist <= stats.range; dist += 1) {
        const nr = r + d.dr * dist;
        const nc = c + d.dc * dist;
        if (!inBounds(nr, nc) || isCoreCell(nr, nc, state.core)) break;
        if (state.board[nr][nc]?.faction === 'rock') break;
        targetCoords.push({ r: nr, c: nc });
      }
    }
  } else if (unitType === 'flank') {
    for (const d of ALL_8_DIRS) {
      for (let dist = 1; dist <= stats.range; dist += 1) {
        const nr = r + d.dr * dist;
        const nc = c + d.dc * dist;
        if (!inBounds(nr, nc) || isCoreCell(nr, nc, state.core)) break;
        const nb = state.board[nr][nc];
        if (nb?.faction === 'rock' || nb?.faction === 'rift') break;
        if (nb?.faction === 'unit' && nb.unit && !nb.unit.offline && nb.unit.unitType === 'flank') {
          linkTargets.push({ r: nr, c: nc });
          for (let s = 1; s < dist; s += 1) {
            targetCoords.push({ r: r + d.dr * s, c: c + d.dc * s });
          }
          break;
        }
      }
    }
    if (targetCoords.length === 0) {
      for (const d of ALL_8_DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (inBounds(nr, nc) && !isCoreCell(nr, nc, state.core)) {
          targetCoords.push({ r: nr, c: nc });
        }
      }
    }
  } else if (unitType === 'ram') {
    const delta = DIR_DELTAS[direction];
    const perp = { dr: delta.dc, dc: delta.dr };
    const laneOffsets = star >= 3 ? [-1, 0, 1] : [0];
    for (const off of laneOffsets) {
      for (let step = 1; step <= stats.range; step += 1) {
        const nr = r + delta.dr * step + perp.dr * off;
        const nc = c + delta.dc * step + perp.dc * off;
        if (!inBounds(nr, nc) || isCoreCell(nr, nc, state.core)) break;
        if (state.board[nr][nc]?.faction === 'rock') break;
        targetCoords.push({ r: nr, c: nc });
      }
    }
  } else {
    // Blast mortar shows 3x3 around hover or range preview
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc)) targetCoords.push({ r: nr, c: nc });
      }
    }
  }

  return { targetCoords, linkTargets };
}

// ============================================================================
// STAGE & WAVE INITIALIZATION
// ============================================================================

export function populateStageBoard(
  existingBoard: Board | null,
  stage: number,
  relics: RelicId[]
): { board: Board; terrain: TerrainGrid } {
  const board = existingBoard ? cloneBoard(existingBoard) : createEmptyBoard();
  const terrain = createEmptyTerrain();
  const theme = getStageTheme(stage);
  const affix = getStageAffix(stage);
  const corePos = getStageCorePos(stage);
  const rockKeys = new Set(theme.rocks.map((pt) => `${pt.r},${pt.c}`));
  const displacedUnits: Array<{ r: number; c: number; cell: Cell }> = [];

  if (existingBoard) {
    // Carry over surviving friendly units (restored to max shield) and strip old enemies/rifts/rocks
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = board[r][c];
        if (!cell) continue;
        if (cell.faction === 'unit' && cell.unit) {
          const maxShield = getUnitMaxShield(cell.unit.unitType, cell.unit.star, relics);
          const refreshedCell: Cell = {
            ...cell,
            unit: {
              ...cell.unit,
              maxShield,
              shieldHp: maxShield,
              offline: false,
              cooldown: 0,
            },
          };
          if (isCoreCell(r, c, corePos) || rockKeys.has(`${r},${c}`)) {
            displacedUnits.push({ r, c, cell: refreshedCell });
            board[r][c] = null;
          } else {
            board[r][c] = refreshedCell;
          }
        } else {
          board[r][c] = null;
        }
      }
    }
  }

  // Place stage rocks
  for (const pt of theme.rocks) {
    if (!isCoreCell(pt.r, pt.c, corePos) && board[pt.r][pt.c] === null) {
      board[pt.r][pt.c] = makeRockCell();
    }
  }

  // Gather rift coordinates for this stage so displaced units & terrain pads avoid them
  const stageRiftKeys = new Set<string>();
  const totalWaves = getTotalWaves(stage);
  for (let w = 1; w <= totalWaves; w += 1) {
    for (const rf of getWaveEntrySpec(stage, w).rifts) {
      stageRiftKeys.add(`${rf.r},${rf.c}`);
    }
  }

  // Relocate any units displaced by new rocks or Core position to nearest safe open cell
  for (const item of displacedUnits) {
    const candidates: Array<{ r: number; c: number; score: number }> = [];
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (isCoreCell(r, c, corePos) || board[r][c] !== null) continue;
        const dist = Math.abs(r - item.r) + Math.abs(c - item.c);
        const riftPenalty = stageRiftKeys.has(`${r},${c}`) ? 20 : 0;
        candidates.push({ r, c, score: dist + riftPenalty });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    const best = candidates[0];
    if (best) {
      board[best.r][best.c] = item.cell;
    }
  }

  // Starter pair on Stage 1 flanking the (4,4) Core without overlapping it
  if (stage === 1 && !existingBoard) {
    board[3][3] = makeUnitCell('flank', 1, 'right', relics);
    board[3][5] = makeUnitCell('pulse', 1, 'left', relics);
  }

  // Place special terrain tiles (avoiding rocks, core, and stage rift spawns)
  const terrainCoords: Coord[] = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (
        !isCoreCell(r, c, corePos) &&
        !rockKeys.has(`${r},${c}`) &&
        !stageRiftKeys.has(`${r},${c}`)
      ) {
        terrainCoords.push({ r, c });
      }
    }
  }
  const pool = shuffle(terrainCoords);
  let idx = 0;
  for (let i = 0; i < theme.powerPads && idx < pool.length; i += 1, idx += 1) {
    terrain[pool[idx].r][pool[idx].c] = 'power_pad';
  }
  const veinTotal = theme.goldVeins + (affix?.id === 'rich_seam' ? 2 : 0);
  for (let i = 0; i < veinTotal && idx < pool.length; i += 1, idx += 1) {
    terrain[pool[idx].r][pool[idx].c] = 'gold_vein';
  }
  for (let i = 0; i < theme.repair && idx < pool.length; i += 1, idx += 1) {
    terrain[pool[idx].r][pool[idx].c] = 'repair';
  }
  for (let i = 0; i < theme.barrier && idx < pool.length; i += 1, idx += 1) {
    terrain[pool[idx].r][pool[idx].c] = 'barrier';
  }

  // Overclock Rune (1 per stage, near center lanes)
  if (idx < pool.length) {
    terrain[pool[idx].r][pool[idx].c] = 'overclock_rune';
    idx += 1;
  }

  // Volatile Fuel Barrels (1 on stages 1-2, 2 on stages 3+, placed on unoccupied mid-lane cells)
  const barrelCount = stage >= 3 ? 2 : 1;
  let barrelsPlaced = 0;
  for (let k = idx; k < pool.length && barrelsPlaced < barrelCount; k += 1) {
    const pt = pool[k];
    if (board[pt.r][pt.c] !== null) continue;
    const dist = Math.abs(pt.r - corePos.r) + Math.abs(pt.c - corePos.c);
    if (dist >= 2 && dist <= 5) {
      terrain[pt.r][pt.c] = 'volatile_barrel';
      barrelsPlaced += 1;
    }
  }

  return { board, terrain };
}

export function rollDraftTray(
  stage: number,
  veteranModStacks = 0,
  guaranteePair = false
): DraftCard[] {
  const cards: DraftCard[] = [];
  const star2Chance =
    stage >= 2 ? Math.min(0.55, 0.08 + (stage - 2) * 0.06 + veteranModStacks * 0.16) : 0;

  let picks: UnitType[];
  if (guaranteePair) {
    const pairType: UnitType = Math.random() < 0.5 ? 'flank' : 'pulse';
    const otherTypes = ALL_UNIT_TYPES.filter((t) => t !== pairType);
    const secondType = randomFrom(otherTypes);
    picks = [pairType, pairType, secondType, randomFrom(ALL_UNIT_TYPES)];
  } else {
    // Ensure at least 2 distinct unit types for smooth build flexibility
    const guaranteed = shuffle([...ALL_UNIT_TYPES]).slice(0, 2);
    picks = [
      guaranteed[0],
      guaranteed[1],
      randomFrom(ALL_UNIT_TYPES),
      randomFrom(ALL_UNIT_TYPES),
    ];
  }
  const ordered = shuffle(picks);

  for (let i = 0; i < 4; i += 1) {
    const unitType = ordered[i];
    const isStar2 = !guaranteePair && i === 0 && Math.random() < star2Chance;
    const star: 1 | 2 = isStar2 ? 2 : 1;
    const baseCost = UNIT_SPECS[unitType].cost;
    const cost = star === 2 ? baseCost * 2 - 1 : baseCost;
    cards.push({
      uid: nextUid('draft'),
      unitType,
      star,
      cost,
      direction: randomFrom(DIRECTIONS),
      purchased: false,
    });
  }

  return cards;
}

function placeWaveRifts(
  board: Board,
  desiredRifts: Coord[],
  core: { r: number; c: number }
): Coord[] {
  // Remove old rifts first
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]?.faction === 'rift') board[r][c] = null;
    }
  }

  const placed: Coord[] = [];
  desiredRifts.forEach((pt, idx) => {
    let chosen: Coord | null = null;
    if (
      inBounds(pt.r, pt.c) &&
      !isCoreCell(pt.r, pt.c, core) &&
      board[pt.r][pt.c] === null
    ) {
      chosen = pt;
    } else {
      // Find nearest empty perimeter or open cell away from core
      let bestDist = Infinity;
      for (let r = 0; r < GRID_SIZE; r += 1) {
        for (let c = 0; c < GRID_SIZE; c += 1) {
          if (isCoreCell(r, c, core) || board[r][c] !== null) continue;
          const d = Math.abs(r - pt.r) + Math.abs(c - pt.c);
          if (d < bestDist) {
            bestDist = d;
            chosen = { r, c };
          }
        }
      }
    }
    if (chosen) {
      board[chosen.r][chosen.c] = makeRiftCell(idx);
      placed.push(chosen);
    }
  });

  return placed;
}

export function startWave(state: RunState, waveIndex = 1): RunState {
  const board = cloneBoard(state.board);
  // Restore all friendly units cleanly at wave start
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction === 'unit' && cell.unit) {
        const maxShield = getEffectiveUnitMaxShield(state, cell.unit, r, c);
        board[r][c] = {
          ...cell,
          unit: {
            ...cell.unit,
            maxShield,
            shieldHp: maxShield,
            offline: false,
            cooldown: 0,
            overclocked: false,
          },
        };
      } else if (cell?.faction === 'enemy') {
        board[r][c] = null;
      }
    }
  }

  const spec = getWaveEntrySpec(state.stage, waveIndex, state.difficulty, state.endlessMode);
  const validRifts = placeWaveRifts(board, spec.rifts, state.core);
  const spawnQueue = buildWaveSpawnQueue(
    state.stage,
    waveIndex,
    validRifts,
    state.difficulty,
    state.endlessMode
  );
  const total = getTotalWaves(state.stage);

  const carryover =
    waveIndex > 1 ? Math.min(ENERGY_CARRYOVER_CAP, Math.max(0, state.wave.energy)) : 0;
  const shopSurge = waveIndex === 1 ? state.nextStageBonusEnergy || 0 : 0;
  const waveEnergy = spec.energyGrant + state.bonusMaxEnergy + carryover + shopSurge;

  const wave: WaveState = {
    index: waveIndex,
    total,
    phase: 'PREP',
    energy: waveEnergy,
    maxEnergy: waveEnergy,
    rerollCost: 1,
    freeRerolls: 1,
    beat: 0,
    spawnQueue,
    enemiesKilled: 0,
    totalEnemiesInWave: spawnQueue.length,
    freezeBeats: 0,
    orbitalCounter: 0,
    coreSkillCooldown: 0,
    killsSinceEnergy: 0,
    priorityTargetId: null,
    spawnFailBeats: 0,
    stallBeats: 0,
  };

  const bossId = waveIndex === total ? getWaveBoss(state.stage) : null;

  return {
    ...state,
    board,
    boss: bossId ? { id: bossId } : null,
    nextStageBonusEnergy: waveIndex === 1 ? 0 : state.nextStageBonusEnergy,
    draft: rollDraftTray(
      state.stage,
      state.blockMods.mod_enchant_craft || 0,
      state.stage === 1 && waveIndex === 1
    ),
    wave,
  };
}

export function createNewRun(
  luckyStart = false,
  difficulty: DifficultyId = 'standard',
  metaUpgrades?: Partial<Record<MetaUpgradeId, number>>
): RunState {
  const startingRelics: RelicId[] = luckyStart ? [randomFrom(RARE_RELIC_IDS)] : [];
  const corePlatingLv = metaUpgrades?.core_plating || 0;
  const starterEnergyLv = metaUpgrades?.starter_energy || 0;
  const reserveGoldLv = metaUpgrades?.reserve_gold || 0;
  const blueprintLv = metaUpgrades?.blueprint_mastery || 0;
  const tacticalKitLv = metaUpgrades?.tactical_kit || 0;

  const unitLevels = createInitialUnitLevels();
  if (blueprintLv >= 2) {
    unitLevels.flank = 2;
    unitLevels.pulse = 2;
  }
  if (blueprintLv >= 3) {
    unitLevels.ram = 2;
    unitLevels.blast = 2;
  }

  const startingConsumables: ConsumableId[] = ['core_repair'];
  if (tacticalKitLv >= 1 && startingConsumables.length < MAX_CONSUMABLES) {
    startingConsumables.push('single_bomb');
  }
  if (tacticalKitLv >= 3 && startingConsumables.length < MAX_CONSUMABLES) {
    startingConsumables.push('extra_swap');
  }

  const { board, terrain } = populateStageBoard(null, 1, startingRelics);
  const corePos = getStageCorePos(1);
  const maxHp = CORE_MAX_HP + corePlatingLv * 2;

  const base: RunState = {
    phase: 'PLAYING',
    board,
    terrain,
    core: { r: corePos.r, c: corePos.c, hp: maxHp, maxHp },
    draft: [],
    stage: 1,
    boss: null,
    wave: {
      index: 1,
      total: getTotalWaves(1),
      phase: 'PREP',
      energy: 7 + starterEnergyLv,
      maxEnergy: 7 + starterEnergyLv,
      rerollCost: 1,
      freeRerolls: 1,
      beat: 0,
      spawnQueue: [],
      enemiesKilled: 0,
      totalEnemiesInWave: 0,
      freezeBeats: 0,
      orbitalCounter: 0,
      coreSkillCooldown: 0,
      killsSinceEnergy: 0,
      priorityTargetId: null,
      spawnFailBeats: 0,
      stallBeats: 0,
    },
    coins: 6 + reserveGoldLv * 3,
    totalKills: 0,
    totalScore: 0,
    damageByType: { flank: 0, pulse: 0, ram: 0, blast: 0 },
    relics: startingRelics,
    consumables: startingConsumables,
    blockMods: createInitialBlockMods() as Record<
      RunState['blockMods'] extends Record<infer K, number> ? K : never,
      number
    >,
    unitLevels,
    bonusMaxEnergy: starterEnergyLv,
    reviveUsed: false,
    stageStars: 0,
    coreDamagedThisStage: 0,
    shopOfferings: [],
    shopRerollUsedPaid: false,
    shopRerollUsedAd: false,
    shopTakeAllUsed: false,
    nextStageBonusEnergy: 0,
    gameOverReason: null,
    difficulty,
    endlessMode: false,
    victoryPromptPending: false,
    metaShockwaveCdReduction: tacticalKitLv >= 2 ? 1 : 0,
    metaShieldBonus: blueprintLv >= 1 ? 1 : 0,
    tutorialStep: 0,
  };

  return startWave(base, 1);
}

// ============================================================================
// PREP PHASE ACTIONS (DRAFT, PLACE, MOVE, MERGE, SELL, ROTATE, REROLL)
// ============================================================================

export function canPlaceUnitAt(
  board: Board,
  r: number,
  c: number,
  core: { r: number; c: number }
): boolean {
  return inBounds(r, c) && !isCoreCell(r, c, core) && board[r][c] === null;
}

export function canMergeUnits(a: UnitInstance, b: UnitInstance): boolean {
  return a.unitType === b.unitType && a.star === b.star && a.star < 3;
}

export function buyAndPlaceDraftCard(
  state: RunState,
  cardUid: string,
  r: number,
  c: number,
  overrideDirection?: Direction
): { nextState: RunState; merged: boolean } | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return null;
  if (!inBounds(r, c) || isCoreCell(r, c, state.core)) return null;

  const card = state.draft.find((d) => d.uid === cardUid && !d.purchased);
  if (!card || state.wave.energy < card.cost) return null;

  const targetCell = state.board[r][c];
  const board = cloneBoard(state.board);
  let merged = false;

  if (targetCell === null) {
    const newCell = makeUnitCell(
      card.unitType,
      card.star,
      overrideDirection ?? card.direction,
      state.relics,
      card.star >= 2 ? state.metaShieldBonus || 0 : 0
    );
    board[r][c] = newCell;
    if (newCell.unit) {
      const effMax = getEffectiveUnitMaxShield({ ...state, board }, newCell.unit, r, c);
      newCell.unit.maxShield = effMax;
      newCell.unit.shieldHp = effMax;
    }
  } else if (
    targetCell.faction === 'unit' &&
    targetCell.unit &&
    targetCell.unit.unitType === card.unitType &&
    targetCell.unit.star === card.star &&
    targetCell.unit.star < 3
  ) {
    const nextStar = (targetCell.unit.star + 1) as 1 | 2 | 3;
    const upgradedUnit: UnitInstance = {
      ...targetCell.unit,
      star: nextStar,
      offline: false,
    };
    const maxShield = getEffectiveUnitMaxShield({ ...state, board }, upgradedUnit, r, c);
    board[r][c] = {
      ...targetCell,
      unit: {
        ...upgradedUnit,
        maxShield,
        shieldHp: maxShield,
      },
    };
    merged = true;
  } else {
    return null;
  }

  const nextDraft = state.draft.map((d) =>
    d.uid === cardUid ? { ...d, purchased: true } : d
  );

  return {
    nextState: {
      ...state,
      board,
      draft: nextDraft,
      // Placing the first tower of the run completes the "read the intel" step.
      tutorialStep: Math.max(state.tutorialStep ?? 0, 1),
      wave: {
        ...state.wave,
        energy: state.wave.energy - card.cost,
      },
    },
    merged,
  };
}

export function moveOrMergeBoardUnit(
  state: RunState,
  from: Coord,
  to: Coord
): { nextState: RunState; merged: boolean; swapped: boolean } | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return null;
  if (!inBounds(from.r, from.c) || !inBounds(to.r, to.c)) return null;
  if (from.r === to.r && from.c === to.c) return null;
  if (isCoreCell(to.r, to.c, state.core)) return null;

  const src = state.board[from.r][from.c];
  if (!src || src.faction !== 'unit' || !src.unit) return null;

  const dst = state.board[to.r][to.c];
  const board = cloneBoard(state.board);

  if (dst === null) {
    board[to.r][to.c] = src;
    board[from.r][from.c] = null;
    const effMax = getEffectiveUnitMaxShield({ ...state, board }, src.unit, to.r, to.c);
    board[to.r][to.c]!.unit!.maxShield = effMax;
    board[to.r][to.c]!.unit!.shieldHp = effMax;
    return { nextState: { ...state, board }, merged: false, swapped: false };
  }

  if (dst.faction === 'unit' && dst.unit) {
    if (canMergeUnits(src.unit, dst.unit)) {
      const nextStar = (dst.unit.star + 1) as 1 | 2 | 3;
      const mergedUnit: UnitInstance = {
        ...dst.unit,
        star: nextStar,
        offline: false,
        damageDealt: (dst.unit.damageDealt || 0) + (src.unit.damageDealt || 0),
        kills: (dst.unit.kills || 0) + (src.unit.kills || 0),
      };
      board[from.r][from.c] = null;
      board[to.r][to.c] = { ...dst, unit: mergedUnit };
      const maxShield = getEffectiveUnitMaxShield({ ...state, board }, mergedUnit, to.r, to.c);
      board[to.r][to.c]!.unit!.maxShield = maxShield;
      board[to.r][to.c]!.unit!.shieldHp = maxShield;
      return { nextState: { ...state, board }, merged: true, swapped: false };
    }
    // Otherwise cleanly swap positions so board arranging never feels stuck!
    board[to.r][to.c] = src;
    board[from.r][from.c] = dst;
    return { nextState: { ...state, board }, merged: false, swapped: true };
  }

  return null;
}

export function sellBoardUnit(
  state: RunState,
  coord: Coord
): { nextState: RunState; refund: number } | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return null;
  if (!inBounds(coord.r, coord.c)) return null;
  const cell = state.board[coord.r][coord.c];
  if (!cell || cell.faction !== 'unit' || !cell.unit) return null;

  const refund = getUnitSellRefund(cell.unit.unitType, cell.unit.star);
  const board = cloneBoard(state.board);
  board[coord.r][coord.c] = null;

  return {
    nextState: {
      ...state,
      board,
      wave: {
        ...state.wave,
        energy: Math.min(state.wave.maxEnergy + 6, state.wave.energy + refund),
      },
    },
    refund,
  };
}

export function rotateBoardUnit(
  state: RunState,
  coord: Coord,
  toDir?: Direction
): RunState | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return null;
  const cell = state.board[coord.r]?.[coord.c];
  if (!cell || cell.faction !== 'unit' || !cell.unit) return null;

  const board = cloneBoard(state.board);
  board[coord.r][coord.c] = {
    ...cell,
    unit: {
      ...cell.unit,
      direction: toDir ?? rotateDirection(cell.unit.direction),
    },
  };
  return { ...state, board };
}

export function mergeDraftCards(
  state: RunState,
  sourceUid: string,
  targetUid: string
): { nextState: RunState; newStar: 1 | 2 | 3 } | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return null;
  if (sourceUid === targetUid) return null;
  const src = state.draft.find((d) => d.uid === sourceUid && !d.purchased);
  const dst = state.draft.find((d) => d.uid === targetUid && !d.purchased);
  if (!src || !dst) return null;
  if (src.unitType !== dst.unitType || src.star !== dst.star || dst.star >= 3) {
    return null;
  }

  const nextStar = (dst.star + 1) as 1 | 2 | 3;
  const mergedCost = Math.max(1, src.cost + dst.cost - 1);
  const nextDraft = state.draft.map((d) => {
    if (d.uid === sourceUid) return { ...d, purchased: true };
    if (d.uid === targetUid) {
      return {
        ...d,
        star: nextStar,
        cost: mergedCost,
      };
    }
    return d;
  });

  return {
    nextState: {
      ...state,
      draft: nextDraft,
    },
    newStar: nextStar,
  };
}

export type QuickMergeAction =
  | { kind: 'board'; from: Coord; to: Coord; unitType: UnitType; nextStar: 2 | 3 }
  | { kind: 'draft_to_board'; cardUid: string; to: Coord; unitType: UnitType; nextStar: 2 | 3 }
  | { kind: 'draft_to_draft'; fromUid: string; toUid: string; unitType: UnitType; nextStar: 2 | 3 };

export function findQuickMergeAction(state: RunState): QuickMergeAction | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return null;

  const unitsOnBoard: Array<{ coord: Coord; unit: UnitInstance }> = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = state.board[r][c];
      if (cell?.faction === 'unit' && cell.unit && cell.unit.star < 3) {
        unitsOnBoard.push({ coord: { r, c }, unit: cell.unit });
      }
    }
  }

  // 1. Free board-to-board merge
  for (let i = 0; i < unitsOnBoard.length; i += 1) {
    for (let j = i + 1; j < unitsOnBoard.length; j += 1) {
      if (canMergeUnits(unitsOnBoard[i].unit, unitsOnBoard[j].unit)) {
        return {
          kind: 'board',
          from: unitsOnBoard[i].coord,
          to: unitsOnBoard[j].coord,
          unitType: unitsOnBoard[j].unit.unitType,
          nextStar: (unitsOnBoard[j].unit.star + 1) as 2 | 3,
        };
      }
    }
  }

  // 2. Affordable draft card onto matching board unit
  const activeDraft = state.draft.filter((d) => !d.purchased);
  for (const card of activeDraft) {
    if (state.wave.energy < card.cost || card.star >= 3) continue;
    const match = unitsOnBoard.find(
      (b) => b.unit.unitType === card.unitType && b.unit.star === card.star
    );
    if (match) {
      return {
        kind: 'draft_to_board',
        cardUid: card.uid,
        to: match.coord,
        unitType: card.unitType,
        nextStar: (card.star + 1) as 2 | 3,
      };
    }
  }

  // 3. Matching pair inside draft card tray
  for (let i = 0; i < activeDraft.length; i += 1) {
    for (let j = i + 1; j < activeDraft.length; j += 1) {
      const a = activeDraft[i];
      const b = activeDraft[j];
      if (a.unitType === b.unitType && a.star === b.star && b.star < 3) {
        return {
          kind: 'draft_to_draft',
          fromUid: a.uid,
          toUid: b.uid,
          unitType: b.unitType,
          nextStar: (b.star + 1) as 2 | 3,
        };
      }
    }
  }

  return null;
}

export function applyQuickMerge(state: RunState): { nextState: RunState; nextStar: 2 | 3 } | null {
  const action = findQuickMergeAction(state);
  if (!action) return null;
  if (action.kind === 'board') {
    const res = moveOrMergeBoardUnit(state, action.from, action.to);
    return res ? { nextState: res.nextState, nextStar: action.nextStar } : null;
  }
  if (action.kind === 'draft_to_board') {
    const res = buyAndPlaceDraftCard(state, action.cardUid, action.to.r, action.to.c);
    return res ? { nextState: res.nextState, nextStar: action.nextStar } : null;
  }
  const res = mergeDraftCards(state, action.fromUid, action.toUid);
  return res ? { nextState: res.nextState, nextStar: action.nextStar as 2 | 3 } : null;
}

export function rerollDraftTray(state: RunState): RunState | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return null;
  const usingFree = state.wave.freeRerolls > 0;
  if (!usingFree && state.wave.energy < state.wave.rerollCost) return null;

  return {
    ...state,
    draft: rollDraftTray(state.stage, state.blockMods.mod_enchant_craft || 0),
    wave: {
      ...state.wave,
      freeRerolls: usingFree ? state.wave.freeRerolls - 1 : 0,
      energy: usingFree ? state.wave.energy : state.wave.energy - state.wave.rerollCost,
    },
  };
}

function spawnScheduledEnemies(
  board: Board,
  spawnQueue: RunState['wave']['spawnQueue'],
  currentBeat: number,
  terrain: TerrainGrid,
  core: { r: number; c: number },
  forceFallback = false
): { stillQueued: RunState['wave']['spawnQueue']; spawned: Coord[]; failed: number } {
  const stillQueued: RunState['wave']['spawnQueue'] = [];
  const spawned: Coord[] = [];
  let failed = 0;
  const distForSpawn = computeDistanceMap(board, terrain, core);

  for (const item of spawnQueue) {
    if (item.delayBeats <= currentBeat) {
      let spot = findSpawnCellNearRift(board, item.riftCoord, core, distForSpawn);
      // Escalating fallback: after repeated placement failures, drop the "must
      // not outrun the route entry" rule so the wave can always make progress.
      if (!spot && forceFallback) {
        spot = findAnyFreeCell(board, core);
      }
      if (spot) {
        board[spot.r][spot.c] = makeEnemyCell(
          item.kind,
          item.hp,
          item.coreDmg,
          item.shieldDmg,
          item.moveInterval,
          item.bossId,
          item.riftCoord,
          item.shield
        );
        spawned.push(spot);
      } else {
        failed += 1;
        stillQueued.push({ ...item, delayBeats: currentBeat + 1 });
      }
    } else {
      stillQueued.push(item);
    }
  }
  return { stillQueued, spawned, failed };
}

export function startWaveBattle(state: RunState): RunState {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'PREP') return state;
  const board = cloneBoard(state.board);
  // Sync effective shields with final PREP positions (e.g. Ram Bastion / Overclock Rune)
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction === 'unit' && cell.unit) {
        const effMax = getEffectiveUnitMaxShield({ ...state, board }, cell.unit, r, c);
        cell.unit.maxShield = effMax;
        cell.unit.shieldHp = effMax;
      }
    }
  }
  const { stillQueued } = spawnScheduledEnemies(
    board,
    state.wave.spawnQueue,
    0,
    state.terrain,
    state.core
  );
  return {
    ...state,
    board,
    // Committing the first wave completes the "towers reshape the lane" step.
    tutorialStep: Math.max(state.tutorialStep ?? 0, 2),
    wave: {
      ...state.wave,
      phase: 'BATTLE',
      beat: 0,
      spawnQueue: stillQueued,
      priorityTargetId: null,
      spawnFailBeats: 0,
      stallBeats: 0,
    },
  };
}

export function setWaveFocusTarget(state: RunState, enemyId: string | null): RunState {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'BATTLE') return state;
  return {
    ...state,
    wave: {
      ...state.wave,
      priorityTargetId: enemyId,
    },
  };
}

// ============================================================================
// CONSUMABLES & BATTLE MICRO-CONTROLS (USABLE DURING BATTLE)
// ============================================================================

export const TACTICAL_BOMB_COST = 3;
export const TACTICAL_BOMB_DMG = 3;

export interface BombStrikeOutcome {
  nextState: RunState;
  explosion: CombatExplosionFx;
  extraExplosions: CombatExplosionFx[];
  kills: number;
  killedCoords: Coord[];
  floats: CombatFloatFx[];
}

function executeBombStrike(
  state: RunState,
  centerR: number,
  centerC: number,
  dmgAmount: number,
  options: {
    consumeItemIdx: number;
    energyCost: number;
    explosionColor: string;
    explosionKind: 'bomb' | 'mortar';
    scorePerKill: number;
  }
): BombStrikeOutcome | null {
  if (!inBounds(centerR, centerC)) return null;

  const board = cloneBoard(state.board);
  const terrain = cloneTerrain(state.terrain);
  const floats: CombatFloatFx[] = [];
  const extraExplosions: CombatExplosionFx[] = [];
  const killedCoords: Coord[] = [];
  let kills = 0;
  let coins = state.coins;
  let totalKills = state.totalKills;
  let bonusMaxEnergy = state.bonusMaxEnergy;
  let priorityTargetCleared = false;
  const priorityTargetId = state.wave.priorityTargetId ?? null;

  const dmgMap = new Map<string, number>();
  const stunCoords = new Set<string>();
  const addAreaDmg = (cr: number, cc: number, amount: number, stun = false) => {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r = cr + dr;
        const c = cc + dc;
        if (!inBounds(r, c)) continue;
        const k = `${r},${c}`;
        dmgMap.set(k, (dmgMap.get(k) || 0) + amount);
        if (stun) stunCoords.add(k);
        if (terrain[r][c] === 'volatile_barrel') {
          terrain[r][c] = null;
          extraExplosions.push({ center: { r, c }, radius: 1, color: '#F97316', kind: 'barrel' });
          floats.push({ coord: { r, c }, text: 'BOOM!', color: '#FB923C' });
          addAreaDmg(r, c, 4, true);
        }
      }
    }
  };

  addAreaDmg(centerR, centerC, dmgAmount, false);

  for (const [k, dmg] of dmgMap.entries()) {
    const [r, c] = k.split(',').map(Number);
    const cell = board[r][c];
    if (cell?.faction === 'enemy' && cell.enemy) {
      let hpDmg = dmg;
      let nextShield = cell.enemy.shield || 0;
      if (nextShield > 0) {
        const absorbed = Math.min(nextShield, 2);
        nextShield -= absorbed;
        hpDmg = Math.max(0, dmg - 2);
      }
      const nextHp = cell.enemy.hp - hpDmg;
      if (nextHp <= 0) {
        kills += 1;
        totalKills += 1;
        killedCoords.push({ r, c });
        if (priorityTargetId && cell.enemy.id === priorityTargetId) {
          priorityTargetCleared = true;
        }
        if (state.relics.includes('blight_samples') && totalKills % 12 === 0) {
          bonusMaxEnergy += 1;
        }
        const bounty =
          ENEMY_BASE_STATS[cell.enemy.kind].goldBounty +
          (state.relics.includes('midas_touch') && cell.enemy.kind !== 'spore'
            ? cell.enemy.kind === 'boss'
              ? 3
              : 1
            : 0);
        coins += bounty;
        board[r][c] = null;
        floats.push({ coord: { r, c }, text: `-${dmg}!`, color: options.explosionColor });
      } else {
        board[r][c] = {
          ...cell,
          enemy: {
            ...cell.enemy,
            hp: nextHp,
            ...(cell.enemy.maxShield ? { shield: nextShield } : {}),
            stunnedBeats: stunCoords.has(k) ? Math.max(cell.enemy.stunnedBeats, 1) : cell.enemy.stunnedBeats,
          },
        };
        floats.push({
          coord: { r, c },
          text: nextShield !== (cell.enemy.shield || 0) ? (nextShield === 0 ? 'SHATTER!' : '-🛡') : `-${hpDmg}`,
          color: nextShield !== (cell.enemy.shield || 0) ? '#22D3EE' : '#FDBA74',
        });
      }
    }
  }

  const nextConsumables = [...state.consumables];
  if (options.consumeItemIdx >= 0) {
    nextConsumables.splice(options.consumeItemIdx, 1);
  }

  return {
    nextState: {
      ...state,
      board,
      terrain,
      coins,
      totalKills,
      totalScore: state.totalScore + kills * options.scorePerKill,
      bonusMaxEnergy,
      consumables: nextConsumables,
      wave: {
        ...state.wave,
        energy: Math.max(0, state.wave.energy - options.energyCost),
        enemiesKilled: state.wave.enemiesKilled + kills,
        priorityTargetId: priorityTargetCleared ? null : state.wave.priorityTargetId,
      },
    },
    explosion: {
      center: { r: centerR, c: centerC },
      radius: 1,
      color: options.explosionColor,
      kind: options.explosionKind,
    },
    extraExplosions,
    kills,
    killedCoords,
    floats,
  };
}

export function applySingleBomb(
  state: RunState,
  centerR: number,
  centerC: number
): BombStrikeOutcome | null {
  const idx = state.consumables.indexOf('single_bomb');
  if (idx === -1) return null;
  return executeBombStrike(state, centerR, centerC, 4, {
    consumeItemIdx: idx,
    energyCost: 0,
    explosionColor: '#FB7185',
    explosionKind: 'bomb',
    scorePerKill: 120,
  });
}

export function throwTacticalBomb(
  state: RunState,
  centerR: number,
  centerC: number
): BombStrikeOutcome | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'BATTLE') return null;
  if (state.wave.energy < TACTICAL_BOMB_COST) return null;
  return executeBombStrike(state, centerR, centerC, TACTICAL_BOMB_DMG, {
    consumeItemIdx: -1,
    energyCost: TACTICAL_BOMB_COST,
    explosionColor: '#F97316',
    explosionKind: 'mortar',
    scorePerKill: 100,
  });
}

export function applyCoreRepairConsumable(state: RunState): RunState | null {
  const idx = state.consumables.indexOf('core_repair');
  if (idx === -1) return null;
  const nextConsumables = [...state.consumables];
  nextConsumables.splice(idx, 1);
  return {
    ...state,
    core: {
      ...state.core,
      hp: Math.min(state.core.maxHp, state.core.hp + 5),
    },
    consumables: nextConsumables,
  };
}

export function applyEnergyBatteryConsumable(state: RunState): RunState | null {
  const idx = state.consumables.indexOf('reroll_hand');
  if (idx === -1) return null;
  const nextConsumables = [...state.consumables];
  nextConsumables.splice(idx, 1);
  return {
    ...state,
    wave: {
      ...state.wave,
      energy: state.wave.energy + 4,
      maxEnergy: Math.max(state.wave.maxEnergy, state.wave.energy + 4),
    },
    consumables: nextConsumables,
  };
}

export function applyEmpFreezeConsumable(state: RunState): RunState | null {
  const idx = state.consumables.indexOf('extra_swap');
  if (idx === -1) return null;
  const nextConsumables = [...state.consumables];
  nextConsumables.splice(idx, 1);
  return {
    ...state,
    wave: {
      ...state.wave,
      freezeBeats: state.wave.freezeBeats + 2,
    },
    consumables: nextConsumables,
  };
}

export function triggerCoreShockwave(state: RunState): {
  nextState: RunState;
  explosions: CombatExplosionFx[];
  pushes: CombatPushFx[];
  floats: CombatFloatFx[];
  killedCoords: Coord[];
} | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'BATTLE') return null;
  if (state.wave.coreSkillCooldown > 0) return null;

  const board = cloneBoard(state.board);
  const terrain = cloneTerrain(state.terrain);
  const explosions: CombatExplosionFx[] = [
    { center: { r: state.core.r, c: state.core.c }, radius: 2, color: '#22D3EE', kind: 'shockwave' },
  ];
  const pushes: CombatPushFx[] = [];
  const floats: CombatFloatFx[] = [{ coord: state.core, text: 'SHOCKWAVE!', color: '#22D3EE' }];
  const killedCoords: Coord[] = [];

  let coins = state.coins;
  let totalKills = state.totalKills;
  let totalScore = state.totalScore;
  let bonusMaxEnergy = state.bonusMaxEnergy;
  let enemiesKilledThisWave = state.wave.enemiesKilled;

  // Collect enemies within Manhattan distance <= 2 of Core (farthest first so knockbacks don't collide)
  const targets: Array<{ r: number; c: number; dist: number }> = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const dist = Math.abs(r - state.core.r) + Math.abs(c - state.core.c);
      if (dist > 0 && dist <= 2) {
        if (terrain[r][c] === 'volatile_barrel') {
          terrain[r][c] = null;
          explosions.push({ center: { r, c }, radius: 1, color: '#F97316', kind: 'barrel' });
          floats.push({ coord: { r, c }, text: 'BOOM!', color: '#FB923C' });
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              const br = r + dr;
              const bc = c + dc;
              if (inBounds(br, bc) && board[br][bc]?.faction === 'enemy' && board[br][bc]?.enemy) {
                board[br][bc]!.enemy!.hp -= 4;
              }
            }
          }
        }
        if (board[r][c]?.faction === 'enemy') {
          targets.push({ r, c, dist });
        }
      }
    }
  }
  targets.sort((a, b) => b.dist - a.dist);

  for (const pt of targets) {
    const cell = board[pt.r][pt.c];
    if (!cell || cell.faction !== 'enemy' || !cell.enemy) continue;
    let hpDmg = 2;
    if ((cell.enemy.shield || 0) > 0) {
      cell.enemy.shield = Math.max(0, (cell.enemy.shield || 0) - 1);
      hpDmg = 0;
    }
    const nextHp = cell.enemy.hp - hpDmg;
    if (nextHp <= 0) {
      board[pt.r][pt.c] = null;
      killedCoords.push({ r: pt.r, c: pt.c });
      enemiesKilledThisWave += 1;
      totalKills += 1;
      totalScore += cell.enemy.kind === 'boss' ? 500 : 100;
      if (state.relics.includes('blight_samples') && totalKills % 12 === 0) {
        bonusMaxEnergy += 1;
      }
      const bounty =
        ENEMY_BASE_STATS[cell.enemy.kind].goldBounty +
        (state.relics.includes('midas_touch') && cell.enemy.kind !== 'spore'
          ? cell.enemy.kind === 'boss'
            ? 3
            : 1
          : 0);
      coins += bounty;
      floats.push({ coord: { r: pt.r, c: pt.c }, text: '-2!', color: '#67E8F9' });
    } else {
      cell.enemy.hp = nextHp;
      cell.enemy.stunnedBeats = Math.max(cell.enemy.stunnedBeats, 1);
      // Knockback 1 cell away from Core if empty
      const dr = Math.sign(pt.r - state.core.r);
      const dc = Math.sign(pt.c - state.core.c);
      const candidates: Coord[] = [];
      if (dr !== 0) candidates.push({ r: pt.r + dr, c: pt.c });
      if (dc !== 0) candidates.push({ r: pt.r, c: pt.c + dc });
      let pushed = false;
      for (const dst of candidates) {
        if (inBounds(dst.r, dst.c) && board[dst.r][dst.c] === null) {
          board[dst.r][dst.c] = cell;
          board[pt.r][pt.c] = null;
          pushes.push({ from: { r: pt.r, c: pt.c }, to: dst, unitCoord: state.core, isCrush: false });
          floats.push({ coord: dst, text: '-2 STUN', color: '#67E8F9' });
          pushed = true;
          break;
        }
      }
      if (!pushed) {
        floats.push({ coord: { r: pt.r, c: pt.c }, text: '-2 STUN', color: '#67E8F9' });
      }
    }
  }

  const cd = Math.max(3, CORE_SHOCKWAVE_BASE_CD - (state.metaShockwaveCdReduction || 0));
  return {
    nextState: {
      ...state,
      board,
      terrain,
      coins,
      totalKills,
      totalScore,
      bonusMaxEnergy,
      wave: {
        ...state.wave,
        enemiesKilled: enemiesKilledThisWave,
        coreSkillCooldown: cd,
      },
    },
    explosions,
    pushes,
    floats,
    killedCoords,
  };
}

export function overclockBattleUnit(state: RunState, coord: Coord): RunState | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'BATTLE') return null;
  if (state.wave.energy < 2) return null;
  const cell = state.board[coord.r]?.[coord.c];
  if (!cell || cell.faction !== 'unit' || !cell.unit || cell.unit.offline || cell.unit.overclocked) {
    return null;
  }
  const board = cloneBoard(state.board);
  board[coord.r][coord.c] = {
    ...cell,
    unit: {
      ...cell.unit,
      overclocked: true,
      cooldown: 0,
    },
  };
  return {
    ...state,
    board,
    wave: { ...state.wave, energy: state.wave.energy - 2 },
  };
}

export function rebootBattleUnit(state: RunState, coord: Coord): RunState | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'BATTLE') return null;
  if (state.wave.energy < 2) return null;
  const cell = state.board[coord.r]?.[coord.c];
  if (!cell || cell.faction !== 'unit' || !cell.unit) return null;
  if (!cell.unit.offline && cell.unit.shieldHp >= cell.unit.maxShield) return null;

  const board = cloneBoard(state.board);
  board[coord.r][coord.c] = {
    ...cell,
    unit: {
      ...cell.unit,
      offline: false,
      shieldHp: cell.unit.maxShield,
      cooldown: 0,
    },
  };
  return {
    ...state,
    board,
    wave: { ...state.wave, energy: state.wave.energy - 2 },
  };
}

export function rotateBattleRam(state: RunState, coord: Coord): RunState | null {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'BATTLE') return null;
  if (state.wave.energy < 1) return null;
  const cell = state.board[coord.r]?.[coord.c];
  if (!cell || cell.faction !== 'unit' || !cell.unit || cell.unit.unitType !== 'ram') return null;

  const board = cloneBoard(state.board);
  board[coord.r][coord.c] = {
    ...cell,
    unit: {
      ...cell.unit,
      direction: rotateDirection(cell.unit.direction),
    },
  };
  return {
    ...state,
    board,
    wave: { ...state.wave, energy: state.wave.energy - 1 },
  };
}

// ============================================================================
// REAL-TIME AUTO-COMBAT BEAT STEPPER
// ============================================================================

function findSpawnCellNearRift(
  board: Board,
  rift: Coord,
  core: { r: number; c: number },
  distMap: number[][]
): Coord | null {
  // The rift's 4 orthogonal neighbours are the natural entry points, but players
  // can camp all of them with towers. Measure how "deep" those gates are so we
  // never spawn an enemy closer to the Core than the legitimate route entry.
  let gateDist = Infinity;
  for (const dir of ORTHO_DIRS) {
    const nr = rift.r + dir.dr;
    const nc = rift.c + dir.dc;
    if (!inBounds(nr, nc) || isCoreCell(nr, nc, core)) continue;
    const cell = board[nr][nc];
    if (cell?.faction === 'rock' || cell?.faction === 'rift') continue;
    gateDist = Math.min(gateDist, distMap[nr][nc]);
  }

  // Search the whole board for a reachable empty cell that is not deeper than
  // the route entry, preferring cells close to the rift so enemies still look
  // like they are pouring out of it.
  const candidates: Array<{ pt: Coord; d: number; near: number; manhattan: number }> = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!inBounds(r, c) || isCoreCell(r, c, core)) continue;
      if (board[r][c] !== null) continue;
      const d = distMap[r][c];
      if (d >= 9000) continue; // unreachable from the Core
      if (d < gateDist) continue; // would be closer to the Core than the route entry
      candidates.push({
        pt: { r, c },
        d,
        near: Math.abs(r - rift.r) + Math.abs(c - rift.c),
        manhattan: Math.abs(r - core.r) + Math.abs(c - core.c),
      });
    }
  }
  candidates.sort(
    (a, b) =>
      a.near - b.near ||
      a.d - b.d ||
      a.manhattan - b.manhattan ||
      a.pt.r - b.pt.r ||
      a.pt.c - b.pt.c
  );
  return candidates[0]?.pt ?? null;
}

/** Last-resort spawn slot: any empty, non-Core cell on the board. */
function findAnyFreeCell(board: Board, core: { r: number; c: number }): Coord | null {
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!inBounds(r, c) || isCoreCell(r, c, core)) continue;
      if (board[r][c] === null) return { r, c };
    }
  }
  return null;
}

/**
 * Compact fingerprint of the battlefield used to detect "nothing is happening".
 * Changes whenever an enemy dies, spawns, moves, or loses HP.
 */
function computeProgressSignature(board: Board): string {
  let count = 0;
  let hpSum = 0;
  let posSig = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction !== 'enemy' || !cell.enemy) continue;
      count += 1;
      hpSum += cell.enemy.hp;
      posSig += (r * 9 + c) * 31;
    }
  }
  return `${count}|${hpSum}|${posSig}`;
}

export function stepCombatTick(state: RunState): BeatOutcome {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'BATTLE') {
    return {
      nextState: state,
      beams: [],
      explosions: [],
      pushes: [],
      floats: [],
      killedCoords: [],
      coreDamaged: 0,
      waveCleared: false,
      stageCleared: false,
      gameOver: false,
    };
  }

  const board = cloneBoard(state.board);
  const terrain = cloneTerrain(state.terrain);
  const core = { ...state.core };
  const beams: CombatBeamFx[] = [];
  const explosions: CombatExplosionFx[] = [];
  const pushes: CombatPushFx[] = [];
  const floats: CombatFloatFx[] = [];
  const killedCoords: Coord[] = [];
  const beat = state.wave.beat + 1;
  const progressSigBefore = computeProgressSignature(state.board);

  let coins = state.coins;
  let totalKills = state.totalKills;
  let totalScore = state.totalScore;
  let bonusMaxEnergy = state.bonusMaxEnergy;
  let enemiesKilledThisWave = state.wave.enemiesKilled;
  let coreDamagedThisStage = state.coreDamagedThisStage;
  let coreDamagedThisBeat = 0;
  let waveEnergy = state.wave.energy;
  let killsSinceEnergy = state.wave.killsSinceEnergy || 0;
  const damageByType: Record<UnitType, number> = {
    flank: state.damageByType?.flank || 0,
    pulse: state.damageByType?.pulse || 0,
    ram: state.damageByType?.ram || 0,
    blast: state.damageByType?.blast || 0,
  };

  interface DamagePacket {
    dmg: number;
    isHeavy: boolean;
    sourceUnitCoord?: Coord;
    sourceUnitType?: UnitType;
  }

  const damageBuckets = new Map<string, DamagePacket[]>();
  const stunSet = new Set<string>();
  const slowSet = new Set<string>();

  const recordDamage = (
    r: number,
    c: number,
    dmg: number,
    isHeavy: boolean,
    sourceUnitCoord?: Coord,
    sourceUnitType?: UnitType
  ) => {
    if (dmg <= 0) return;
    const k = `${r},${c}`;
    const list = damageBuckets.get(k) || [];
    list.push({ dmg, isHeavy, sourceUnitCoord, sourceUnitType });
    damageBuckets.set(k, list);
  };

  const detonateBarrelAt = (br: number, bc: number) => {
    if (!inBounds(br, bc) || terrain[br]?.[bc] !== 'volatile_barrel') return;
    terrain[br][bc] = null;
    explosions.push({ center: { r: br, c: bc }, radius: 1, color: '#F97316', kind: 'barrel' });
    floats.push({ coord: { r: br, c: bc }, text: 'BOOM!', color: '#FB923C' });
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const rr = br + dr;
        const cc2 = bc + dc;
        if (!inBounds(rr, cc2)) continue;
        if (terrain[rr][cc2] === 'volatile_barrel') {
          detonateBarrelAt(rr, cc2);
        }
        if (board[rr][cc2]?.faction === 'enemy') {
          recordDamage(rr, cc2, 4, true);
          stunSet.add(`${rr},${cc2}`);
        }
      }
    }
  };

  const hasTwinResonance = state.relics.includes('twin_resonance');
  const hasCobaltPrism = state.relics.includes('cobalt_prism');
  const hasWallAnchor = state.relics.includes('wall_anchor');
  const hasSolarEcho = state.relics.includes('solar_echo');
  const hasSeismicSpikes = state.relics.includes('siege_drills');

  // 2A. Flank Sentinel Electric Arc Fences
  const links = computeFlankLinks(board, core, hasWallAnchor, state.unitLevels);
  const linkedFlankCoords = new Set<string>();
  const flankArcCellSet = new Set<string>();

  for (const link of links) {
    linkedFlankCoords.add(`${link.from.r},${link.from.c}`);
    if (!link.isWallLink) linkedFlankCoords.add(`${link.to.r},${link.to.c}`);

    const dr = Math.sign(link.to.r - link.from.r);
    const dc = Math.sign(link.to.c - link.from.c);
    const steps = Math.max(
      Math.abs(Math.round(link.to.r - link.from.r)),
      Math.abs(Math.round(link.to.c - link.from.c))
    );
    const srcCell = board[link.source.r][link.source.c];
    const srcUnit = srcCell?.unit;
    if (!srcUnit) continue;
    const stats = getUnitCombatStats({ ...state, board, terrain }, srcUnit, link.source.r, link.source.c);
    const hitTargets: Coord[] = [];

    for (let s = 1; s <= steps; s += 1) {
      const rr = link.from.r + dr * s;
      const cc = link.from.c + dc * s;
      if (!inBounds(rr, cc)) break;
      flankArcCellSet.add(`${rr},${cc}`);
      if (board[rr][cc]?.faction === 'enemy') {
        hitTargets.push({ r: rr, c: cc });
      }
    }

    beams.push({
      from: link.from,
      to: link.to,
      color: '#4ADE80',
      kind: 'flank',
      star: link.star,
      hits: hitTargets,
    });

    const extraResonance = hasTwinResonance && hitTargets.length >= 3 ? 1 : 0;
    for (const ht of hitTargets) {
      recordDamage(ht.r, ht.c, stats.dmg + extraResonance, false, link.source, 'flank');
    }

    if (link.star >= 3 && hitTargets.length > 0) {
      const origin = hitTargets[0];
      for (const d of ALL_8_DIRS) {
        const nr = origin.r + d.dr;
        const nc = origin.c + d.dc;
        if (
          inBounds(nr, nc) &&
          board[nr][nc]?.faction === 'enemy' &&
          !hitTargets.some((t) => t.r === nr && t.c === nc)
        ) {
          recordDamage(nr, nc, 1, false, link.source, 'flank');
          beams.push({
            from: origin,
            to: { r: nr, c: nc },
            color: '#86EFAC',
            kind: 'flank',
            star: link.star,
            hits: [{ r: nr, c: nc }],
          });
          break;
        }
      }
    }
  }

  // Lone Flank Sentinels (not linked) zap 1 adjacent enemy
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction !== 'unit' || !cell.unit || cell.unit.offline) continue;
      if (cell.unit.unitType !== 'flank') continue;
      if (linkedFlankCoords.has(`${r},${c}`)) continue;

      const stats = getUnitCombatStats({ ...state, board, terrain }, cell.unit, r, c);
      for (const d of ALL_8_DIRS) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (inBounds(nr, nc) && board[nr][nc]?.faction === 'enemy') {
          recordDamage(nr, nc, stats.dmg, false, { r, c }, 'flank');
          beams.push({
            from: { r, c },
            to: { r: nr, c: nc },
            color: '#4ADE80',
            kind: 'flank',
            star: cell.unit.star,
            hits: [{ r: nr, c: nc }],
          });
          break;
        }
      }
    }
  }

  // 2B. Pulse Towers, Ram Titans, Blast Mortars
  const pulseKillChainPending: Coord[] = [];

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction !== 'unit' || !cell.unit || cell.unit.offline) continue;
      const unit = cell.unit;
      if (unit.unitType === 'flank') continue;

      const stats = getUnitCombatStats({ ...state, board, terrain }, unit, r, c);

      if (unit.unitType === 'pulse') {
        const dirs = unit.star >= 3 ? ALL_8_DIRS : ORTHO_DIRS;
        const allHitsThisPulse: Array<{ pt: Coord; enemy: EnemyInstance }> = [];
        for (const d of dirs) {
          let farthestPt: Coord | null = null;
          const rayHits: Coord[] = [];
          for (let dist = 1; dist <= stats.range; dist += 1) {
            const nr = r + d.dr * dist;
            const nc = c + d.dc * dist;
            if (!inBounds(nr, nc) || isCoreCell(nr, nc, core)) break;
            const target = board[nr][nc];
            if (target?.faction === 'rock' || target?.faction === 'rift') break;
            farthestPt = { r: nr, c: nc };
            if (terrain[nr][nc] === 'volatile_barrel') {
              detonateBarrelAt(nr, nc);
            }
            if (target?.faction === 'enemy' && target.enemy) {
              rayHits.push({ r: nr, c: nc });
              allHitsThisPulse.push({ pt: { r: nr, c: nc }, enemy: target.enemy });
            }
          }
          if (rayHits.length > 0 && farthestPt) {
            beams.push({
              from: { r, c },
              to: farthestPt,
              color: '#38BDF8',
              kind: 'pulse',
              star: unit.star,
              hits: rayHits,
            });
          }
        }
        const resonanceBonus = hasTwinResonance && allHitsThisPulse.length >= 3 ? 1 : 0;
        const hasFlankConduit = stats.activeSynergies.includes('flank_pulse');
        for (const h of allHitsThisPulse) {
          const armorBonus =
            hasCobaltPrism && (h.enemy.kind === 'thorn' || h.enemy.kind === 'hive' || h.enemy.kind === 'boss')
              ? 1
              : 0;
          const concussedBonus = (h.enemy.slowedBeats || 0) > 0 ? 1 : 0;
          const dmgTotal = stats.dmg + resonanceBonus + armorBonus + concussedBonus;
          recordDamage(h.pt.r, h.pt.c, dmgTotal, false, { r, c }, 'pulse');
          if (hasFlankConduit) {
            pulseKillChainPending.push(h.pt);
          }
        }
      } else if (unit.unitType === 'ram') {
        if (unit.cooldown > 0) {
          unit.cooldown -= 1;
          continue;
        }
        const delta = DIR_DELTAS[unit.direction];
        const perp = { dr: delta.dc, dc: delta.dr };
        const laneOffsets = unit.star >= 3 ? [-1, 0, 1] : [0];
        const pushSteps = unit.star >= 2 || hasSolarEcho ? 2 : 1;
        let fired = false;
        const ramHitCoords: Coord[] = [];
        const hasNearFlank = stats.activeSynergies.includes('ram_flank');

        for (const off of laneOffsets) {
          let hitCoord: Coord | null = null;
          for (let step = 1; step <= stats.range; step += 1) {
            const nr = r + delta.dr * step + perp.dr * off;
            const nc = c + delta.dc * step + perp.dc * off;
            if (!inBounds(nr, nc) || isCoreCell(nr, nc, core)) break;
            const target = board[nr][nc];
            if (target?.faction === 'rock' || target?.faction === 'rift') break;
            if (target?.faction === 'enemy') {
              hitCoord = { r: nr, c: nc };
              break;
            }
          }
          if (!hitCoord) continue;
          fired = true;

          const chain: Coord[] = [];
          for (let s = 0; s < 3; s += 1) {
            const cr = hitCoord.r + delta.dr * s;
            const cc = hitCoord.c + delta.dc * s;
            if (!inBounds(cr, cc) || board[cr][cc]?.faction !== 'enemy') break;
            chain.push({ r: cr, c: cc });
          }

          let actualPush = 0;
          let crushed = false;
          for (let p = 1; p <= pushSteps; p += 1) {
            const lead = chain[chain.length - 1];
            const checkR = lead.r + delta.dr * p;
            const checkC = lead.c + delta.dc * p;
            if (
              !inBounds(checkR, checkC) ||
              isCoreCell(checkR, checkC, core) ||
              board[checkR][checkC] !== null
            ) {
              crushed = true;
              break;
            }
            actualPush = p;
          }

          if (actualPush > 0) {
            for (let i = chain.length - 1; i >= 0; i -= 1) {
              const pt = chain[i];
              const nr = pt.r + delta.dr * actualPush;
              const nc = pt.c + delta.dc * actualPush;
              board[nr][nc] = board[pt.r][pt.c];
              board[pt.r][pt.c] = null;
              const oldKey = `${pt.r},${pt.c}`;
              const newKey = `${nr},${nc}`;
              if (damageBuckets.has(oldKey)) {
                const movedPackets = damageBuckets.get(oldKey)!;
                damageBuckets.set(newKey, [...(damageBuckets.get(newKey) || []), ...movedPackets]);
                damageBuckets.delete(oldKey);
              }
              if (terrain[nr][nc] === 'volatile_barrel') {
                detonateBarrelAt(nr, nc);
              }
              const arcCrossed =
                flankArcCellSet.has(newKey) || (crushed && hasNearFlank);
              const arcBonus = arcCrossed ? 2 : 0;
              recordDamage(
                nr,
                nc,
                stats.dmg + (crushed ? stats.crushDmg : 0) + arcBonus,
                true,
                { r, c },
                'ram'
              );
              ramHitCoords.push({ r: nr, c: nc });
              if ((crushed && hasSeismicSpikes) || arcCrossed) {
                stunSet.add(newKey);
              }
              if (arcCrossed) {
                floats.push({ coord: { r: nr, c: nc }, text: 'ARC SMASH!', color: '#A3E635' });
              }
              pushes.push({ from: pt, to: { r: nr, c: nc }, unitCoord: { r, c }, isCrush: crushed });
            }
          } else {
            for (const pt of chain) {
              const k = `${pt.r},${pt.c}`;
              const arcBonus = flankArcCellSet.has(k) || hasNearFlank ? 2 : 0;
              recordDamage(pt.r, pt.c, stats.dmg + stats.crushDmg + arcBonus, true, { r, c }, 'ram');
              ramHitCoords.push(pt);
              if (hasSeismicSpikes || arcBonus > 0) stunSet.add(k);
              if (arcBonus > 0) {
                floats.push({ coord: pt, text: 'ARC SMASH!', color: '#A3E635' });
              }
              pushes.push({ from: pt, to: pt, unitCoord: { r, c }, isCrush: true });
            }
          }

          if (crushed) {
            floats.push({ coord: hitCoord, text: 'CRUSH!', color: '#FACC15' });
          }
        }

        if (hasTwinResonance && ramHitCoords.length >= 3) {
          for (const pt of ramHitCoords) {
            recordDamage(pt.r, pt.c, 1, true, { r, c }, 'ram');
          }
        }

        if (fired) {
          unit.cooldown = stats.fireInterval - 1;
        }
      } else if (unit.unitType === 'blast') {
        if (unit.cooldown > 0) {
          unit.cooldown -= 1;
          continue;
        }
        const priorityTargetId = state.wave.priorityTargetId ?? null;
        let bestCenter: Coord | null = null;
        let bestHits = 0;
        let bestScore = -1;
        for (let cr = 0; cr < GRID_SIZE; cr += 1) {
          for (let cc = 0; cc < GRID_SIZE; cc += 1) {
            if (Math.abs(cr - r) + Math.abs(cc - c) > stats.range) continue;
            let cnt = 0;
            let prox = 0;
            let hasFocused = false;
            for (let dr = -1; dr <= 1; dr += 1) {
              for (let dc = -1; dc <= 1; dc += 1) {
                const rr = cr + dr;
                const cc2 = cc + dc;
                const targetCell = inBounds(rr, cc2) ? board[rr][cc2] : null;
                if (targetCell?.faction === 'enemy') {
                  cnt += 1;
                  prox += Math.max(0, 10 - (Math.abs(rr - core.r) + Math.abs(cc2 - core.c)));
                  if (priorityTargetId && targetCell.enemy?.id === priorityTargetId) {
                    hasFocused = true;
                  }
                }
              }
            }
            const score = cnt * 20 + prox + (hasFocused ? 1000 : 0);
            if (cnt > 0 && score > bestScore) {
              bestScore = score;
              bestHits = cnt;
              bestCenter = { r: cr, c: cc };
            }
          }
        }

        if (bestCenter) {
          const resonance = hasTwinResonance && bestHits >= 3 ? 1 : 0;
          const mortarHits: Coord[] = [];
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              const rr = bestCenter.r + dr;
              const cc2 = bestCenter.c + dc;
              if (!inBounds(rr, cc2)) continue;
              if (terrain[rr][cc2] === 'volatile_barrel') {
                detonateBarrelAt(rr, cc2);
              }
              const target = board[rr][cc2];
              if (target?.faction === 'enemy' && target.enemy) {
                mortarHits.push({ r: rr, c: cc2 });
                slowSet.add(`${rr},${cc2}`); // Concussed slow + Pulse synergy target
                const armorBonus =
                  hasCobaltPrism &&
                  (target.enemy.kind === 'thorn' ||
                    target.enemy.kind === 'hive' ||
                    target.enemy.kind === 'boss')
                    ? 1
                    : 0;
                recordDamage(
                  rr,
                  cc2,
                  stats.dmg + resonance + armorBonus,
                  true,
                  { r, c },
                  'blast'
                );
              }
            }
          }
          beams.push({
            from: { r, c },
            to: bestCenter,
            color: '#FB7185',
            kind: 'mortar',
            star: unit.star,
            hits: mortarHits,
          });
          explosions.push({ center: bestCenter, radius: 1, color: '#FB7185', kind: 'mortar' });
          unit.cooldown = stats.fireInterval - 1;
        }
      }
    }
  }

  // 2C. Orbital Laser Relic (every 3rd beat)
  let orbitalCounter = state.wave.orbitalCounter + 1;
  if (state.relics.includes('cross_bomb') && orbitalCounter >= 3) {
    const priorityTargetId = state.wave.priorityTargetId ?? null;
    let bestCenter: Coord | null = null;
    let bestScore = 0;
    for (let cr = 0; cr < GRID_SIZE; cr += 1) {
      for (let cc = 0; cc < GRID_SIZE; cc += 1) {
        let cnt = 0;
        let hasFocused = false;
        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            const targetCell = inBounds(cr + dr, cc + dc) ? board[cr + dr][cc + dc] : null;
            if (targetCell?.faction === 'enemy') {
              cnt += 1;
              if (priorityTargetId && targetCell.enemy?.id === priorityTargetId) {
                hasFocused = true;
              }
            }
          }
        }
        const score = cnt > 0 ? cnt + (hasFocused ? 1000 : 0) : 0;
        if (score > bestScore) {
          bestScore = score;
          bestCenter = { r: cr, c: cc };
        }
      }
    }
    if (bestCenter) {
      orbitalCounter = 0;
      beams.push({
        from: { r: 0, c: bestCenter.c },
        to: bestCenter,
        color: '#F43F5E',
        kind: 'orbital',
      });
      explosions.push({ center: bestCenter, radius: 1, color: '#F43F5E', kind: 'orbital' });
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const rr = bestCenter.r + dr;
          const cc2 = bestCenter.c + dc;
          if (!inBounds(rr, cc2)) continue;
          if (terrain[rr][cc2] === 'volatile_barrel') {
            detonateBarrelAt(rr, cc2);
          }
          if (board[rr][cc2]?.faction === 'enemy') {
            recordDamage(rr, cc2, 2, true);
          }
        }
      }
    }
  }

  // 3. Resolve all accumulated damage, boss Iron Carapace armor, unit MVP tracking & kills
  const killChainTriggers: Coord[] = [];
  const pulseConduitSet = new Set(pulseKillChainPending.map((pt) => `${pt.r},${pt.c}`));

  const applyKillRewards = (enemy: EnemyInstance, r: number, c: number, killerCoord?: Coord, dmgShown?: number) => {
    killedCoords.push({ r, c });
    enemiesKilledThisWave += 1;
    totalKills += 1;
    totalScore += enemy.kind === 'boss' ? 500 : 100;
    killsSinceEnergy += 1;
    if (killsSinceEnergy >= 5) {
      killsSinceEnergy = 0;
      if (waveEnergy < state.wave.maxEnergy) {
        waveEnergy += 1;
        floats.push({ coord: core, text: '+1⚡', color: '#22D3EE' });
      }
    }
    if (state.relics.includes('blight_samples') && totalKills % 12 === 0) {
      bonusMaxEnergy += 1;
    }
    if (killerCoord) {
      const killerUnit = board[killerCoord.r]?.[killerCoord.c]?.unit;
      if (killerUnit) {
        killerUnit.kills = (killerUnit.kills || 0) + 1;
      }
    }
    const bounty =
      ENEMY_BASE_STATS[enemy.kind].goldBounty +
      (state.relics.includes('midas_touch') && enemy.kind !== 'spore'
        ? enemy.kind === 'boss'
          ? 3
          : 1
        : 0);
    coins += bounty;
    board[r][c] = null;
    floats.push({
      coord: { r, c },
      text: bounty > 0 ? `+${bounty}g` : `-${dmgShown ?? 1}`,
      color: bounty > 0 ? '#FACC15' : '#34D399',
    });
  };

  const priorityTargetId = state.wave.priorityTargetId ?? null;

  for (const [k, packets] of damageBuckets.entries()) {
    const [r, c] = k.split(',').map(Number);
    const cell = board[r][c];
    if (!cell || cell.faction !== 'enemy' || !cell.enemy) continue;
    const isIronCarapaceBoss =
      cell.enemy.kind === 'boss' && cell.enemy.bossId === 'thorn_carapace';
    const isFocused = Boolean(priorityTargetId && cell.enemy.id === priorityTargetId);
    const firstTowerPktIdx = packets.findIndex((p) => p.sourceUnitType !== undefined);

    let totalHpDmg = 0;
    let totalShieldStripped = 0;
    let curShield = cell.enemy.shield || 0;
    let shieldShattered = false;
    let lastKillerCoord: Coord | undefined;

    packets.forEach((pkt, pktIdx) => {
      const focusBonus = isFocused && pktIdx === firstTowerPktIdx ? 1 : 0;
      const baseAmt = pkt.dmg + focusBonus;
      const effective = isIronCarapaceBoss && !pkt.isHeavy ? Math.max(1, baseAmt - 1) : baseAmt;

      let dealtCredit = 0;
      if (curShield > 0) {
        // Aegis Beetle shield: rapid/light hits strip 2+ shield, heavy single blasts only chip 1 shield
        const shieldBreakPower = pkt.isHeavy
          ? 1
          : Math.max(2, effective) + (hasCobaltPrism ? 1 : 0);
        const absorbed = Math.min(curShield, shieldBreakPower);
        curShield -= absorbed;
        totalShieldStripped += absorbed;
        dealtCredit = absorbed;
        if (curShield <= 0) {
          shieldShattered = true;
        }
      } else {
        totalHpDmg += effective;
        dealtCredit = effective;
      }

      if (pkt.sourceUnitType && dealtCredit > 0) {
        damageByType[pkt.sourceUnitType] += dealtCredit;
      }
      if (pkt.sourceUnitCoord && dealtCredit > 0) {
        const u = board[pkt.sourceUnitCoord.r]?.[pkt.sourceUnitCoord.c]?.unit;
        if (u) {
          u.damageDealt = (u.damageDealt || 0) + dealtCredit;
          lastKillerCoord = pkt.sourceUnitCoord;
        }
      }
    });

    if (totalHpDmg <= 0 && totalShieldStripped <= 0) continue;

    const nextHp = cell.enemy.hp - totalHpDmg;
    if (nextHp <= 0) {
      applyKillRewards(cell.enemy, r, c, lastKillerCoord, totalHpDmg);
      if (pulseConduitSet.has(k)) {
        killChainTriggers.push({ r, c });
      }
    } else {
      board[r][c] = {
        ...cell,
        enemy: {
          ...cell.enemy,
          hp: nextHp,
          ...(cell.enemy.maxShield !== undefined ? { shield: curShield } : {}),
          stunnedBeats: stunSet.has(k) ? Math.max(cell.enemy.stunnedBeats, 1) : cell.enemy.stunnedBeats,
          slowedBeats: slowSet.has(k)
            ? Math.max(cell.enemy.slowedBeats || 0, 2)
            : cell.enemy.slowedBeats,
        },
      };
      if (shieldShattered && totalHpDmg > 0) {
        floats.push({ coord: { r, c }, text: `SHATTER -${totalHpDmg}`, color: '#22D3EE' });
      } else if (shieldShattered) {
        floats.push({ coord: { r, c }, text: 'SHATTER!', color: '#22D3EE' });
      } else if (totalShieldStripped > 0) {
        floats.push({ coord: { r, c }, text: `-${totalShieldStripped}🛡`, color: '#38BDF8' });
      } else {
        floats.push({
          coord: { r, c },
          text: isFocused ? `🎯-${totalHpDmg}` : `-${totalHpDmg}`,
          color: isFocused ? '#FBBF24' : '#E2E8F0',
        });
      }
    }
  }

  // Arc Conduit synergy: Pulse kills zap 1 adjacent surviving enemy for 1 DMG
  for (const origin of killChainTriggers) {
    for (const d of ALL_8_DIRS) {
      const nr = origin.r + d.dr;
      const nc = origin.c + d.dc;
      const nb = board[nr]?.[nc];
      if (inBounds(nr, nc) && nb?.faction === 'enemy' && nb.enemy) {
        nb.enemy.hp -= 1;
        damageByType.pulse += 1;
        beams.push({
          from: origin,
          to: { r: nr, c: nc },
          color: '#34D399',
          kind: 'flank',
          star: 2,
          hits: [{ r: nr, c: nc }],
        });
        if (nb.enemy.hp <= 0) {
          applyKillRewards(nb.enemy, nr, nc, undefined, 1);
        } else {
          floats.push({ coord: { r: nr, c: nc }, text: '-1⚡', color: '#34D399' });
        }
        break;
      }
    }
  }

  // 4. Enemies Move & Attack (unless frozen by EMP)
  const freezeBeats = Math.max(0, state.wave.freezeBeats - 1);
  if (state.wave.freezeBeats <= 0) {
    const activeEnemies: Array<{ r: number; c: number; dist: number }> = [];
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (board[r][c]?.faction === 'enemy') {
          activeEnemies.push({
            r,
            c,
            dist: Math.abs(r - core.r) + Math.abs(c - core.c),
          });
        }
      }
    }
    activeEnemies.sort((a, b) => a.dist - b.dist || a.r - b.r || a.c - b.c);

    for (const pos of activeEnemies) {
      const cell = board[pos.r][pos.c];
      if (!cell || cell.faction !== 'enemy' || !cell.enemy) continue;
      const enemy = cell.enemy;

      // Stunned enemies skip spawning, abilities & movement this beat
      if (enemy.stunnedBeats > 0) {
        enemy.stunnedBeats -= 1;
        continue;
      }

      // Hive / Blight Matriarch Spawning
      if (enemy.kind === 'hive' || (enemy.kind === 'boss' && enemy.bossId === 'blight_matriarch')) {
        // A spawner must never drop its brood into the only cell it needs to
        // advance through — that would lock the spawner in place forever and
        // the wave could never resolve.
        const spawnDist = computeDistanceMap(board, terrain, core, false, true);
        const spawnAction = pickGroundRouteAction(pos, spawnDist, core, board);
        const advanceCell =
          spawnAction.kind === 'move'
            ? spawnAction.dest
            : spawnAction.kind === 'chew'
              ? spawnAction.target
              : null;
        const canSpawnInto = (sr: number, sc: number) =>
          !(advanceCell && advanceCell.r === sr && advanceCell.c === sc);

        // Blight Matriarch 50% HP Swarm Eruption
        if (enemy.kind === 'boss' && !enemy.enraged && enemy.hp <= Math.ceil(enemy.maxHp / 2)) {
          enemy.enraged = true;
          let spawnedBurst = 0;
          for (const d of ORTHO_DIRS) {
            const sr = pos.r + d.dr;
            const sc = pos.c + d.dc;
            if (!inBounds(sr, sc) || isCoreCell(sr, sc, core) || board[sr][sc] !== null) continue;
            if (!canSpawnInto(sr, sc)) continue;
            const sporeBase = ENEMY_BASE_STATS.spore;
            board[sr][sc] = makeEnemyCell(
              'spore',
              sporeBase.hp + Math.floor((state.stage - 1) / 2),
              sporeBase.coreDmg,
              sporeBase.shieldDmg,
              sporeBase.moveInterval,
              undefined,
              { r: pos.r, c: pos.c }
            );
            spawnedBurst += 1;
            if (spawnedBurst >= 2) break;
          }
          if (spawnedBurst > 0) {
            floats.push({ coord: { r: pos.r, c: pos.c }, text: 'ERUPTION!', color: '#F472B6' });
          }
        }

        const timer = (enemy.spawnTimer ?? 2) - 1;
        if (timer <= 0) {
          enemy.spawnTimer = 3;
          for (const d of ORTHO_DIRS) {
            const sr = pos.r + d.dr;
            const sc = pos.c + d.dc;
            if (!inBounds(sr, sc) || isCoreCell(sr, sc, core) || board[sr][sc] !== null) continue;
            if (!canSpawnInto(sr, sc)) continue;
            const sporeBase = ENEMY_BASE_STATS.spore;
            board[sr][sc] = makeEnemyCell(
              'spore',
              sporeBase.hp + Math.floor((state.stage - 1) / 2),
              sporeBase.coreDmg,
              sporeBase.shieldDmg,
              sporeBase.moveInterval,
              undefined,
              { r: pos.r, c: pos.c }
            );
            floats.push({ coord: { r: sr, c: sc }, text: 'SPAWN', color: '#E879F9' });
            break;
          }
        } else {
          enemy.spawnTimer = timer;
        }
      }

      // Boss Signature Active Skills (Storm Herald & Acid Siege)
      if (enemy.kind === 'boss') {
        enemy.abilityCounter = (enemy.abilityCounter || 0) + 1;
        if (enemy.bossId === 'plague_wind' && enemy.abilityCounter >= 4) {
          enemy.abilityCounter = 0;
          floats.push({ coord: { r: pos.r, c: pos.c }, text: 'GALE!', color: '#38BDF8' });
          // Accelerate nearby allies & strike nearest tower within range 3
          let struckUnit = false;
          for (let rr = 0; rr < GRID_SIZE; rr += 1) {
            for (let cc2 = 0; cc2 < GRID_SIZE; cc2 += 1) {
              const d = Math.abs(rr - pos.r) + Math.abs(cc2 - pos.c);
              if (d === 0 || d > 3) continue;
              const nb = board[rr][cc2];
              if (nb?.faction === 'enemy' && nb.enemy) {
                nb.enemy.moveCounter += 1;
              } else if (!struckUnit && nb?.faction === 'unit' && nb.unit && !nb.unit.offline) {
                struckUnit = true;
                nb.unit.shieldHp = Math.max(0, nb.unit.shieldHp - 2);
                if (nb.unit.shieldHp <= 0) nb.unit.offline = true;
                beams.push({
                  from: { r: pos.r, c: pos.c },
                  to: { r: rr, c: cc2 },
                  color: '#38BDF8',
                  kind: 'boss_skill',
                });
                floats.push({ coord: { r: rr, c: cc2 }, text: '-2🛡 GALE', color: '#38BDF8' });
              }
            }
          }
        } else if (enemy.bossId === 'shield_breaker' && enemy.abilityCounter >= 3) {
          enemy.abilityCounter = 0;
          let bestUnit: Coord | null = null;
          let bestDist = Infinity;
          for (let rr = 0; rr < GRID_SIZE; rr += 1) {
            for (let cc2 = 0; cc2 < GRID_SIZE; cc2 += 1) {
              const nb = board[rr][cc2];
              if (nb?.faction === 'unit' && nb.unit && !nb.unit.offline) {
                const d = Math.abs(rr - pos.r) + Math.abs(cc2 - pos.c);
                if (d < bestDist) {
                  bestDist = d;
                  bestUnit = { r: rr, c: cc2 };
                }
              }
            }
          }
          if (bestUnit) {
            const targetUnit = board[bestUnit.r][bestUnit.c]!.unit!;
            targetUnit.shieldHp = Math.max(0, targetUnit.shieldHp - 2);
            if (targetUnit.shieldHp <= 0) targetUnit.offline = true;
            beams.push({
              from: { r: pos.r, c: pos.c },
              to: bestUnit,
              color: '#A3E635',
              kind: 'boss_skill',
            });
            floats.push({ coord: bestUnit, text: '-2🛡 ACID', color: '#A3E635' });
          }
        }
      }

      // Barrier / Blast Concussion slows enemies (+1 required wait; Void Wisps fly over Mire Fields)
      const onBarrier = enemy.kind !== 'wisp' && terrain[pos.r]?.[pos.c] === 'barrier';
      const isConcussed = (enemy.slowedBeats || 0) > 0;
      if (isConcussed) {
        enemy.slowedBeats = (enemy.slowedBeats || 1) - 1;
      }
      const requiredInterval = Math.max(
        1,
        enemy.moveInterval +
          (onBarrier ? 1 : 0) +
          (isConcussed ? 1 : 0) -
          (enemy.bossId === 'plague_wind' && enemy.kind !== 'spore' ? 1 : 0)
      );
      enemy.moveCounter += 1;
      if (enemy.moveCounter < requiredInterval) {
        continue;
      }

      // Adjacent to Core -> Strike Core!
      if (Math.abs(pos.r - core.r) + Math.abs(pos.c - core.c) === 1) {
        enemy.moveCounter = 0;
        core.hp = Math.max(0, core.hp - enemy.coreDmg);
        coreDamagedThisBeat += enemy.coreDmg;
        coreDamagedThisStage += enemy.coreDmg;
        beams.push({
          from: { r: pos.r, c: pos.c },
          to: { r: core.r, c: core.c },
          color: '#F43F5E',
          kind: 'core_hit',
        });
        floats.push({
          coord: { r: core.r, c: core.c },
          text: `-${enemy.coreDmg} HP`,
          color: '#FB7185',
        });
        if (enemy.kind !== 'boss') {
          board[pos.r][pos.c] = null;
        }
        continue;
      }

      // Towers act as soft obstacles: the enemy prefers a detour around them, but
      // still chews through when blocking is the only way forward.
      const laneDist = computeDistanceMap(board, terrain, core, false, true);
      const action: EnemyRouteAction =
        enemy.kind === 'wisp'
          ? (() => {
              const airStep = pickBestAirRouteStep(pos, computeAirDistanceMap(board, core), core, board);
              return airStep
                ? { kind: 'move' as const, dest: airStep, cost: 0 }
                : { kind: 'none' as const, cost: Infinity };
            })()
          : pickGroundRouteAction(pos, laneDist, core, board);
      if (action.kind === 'none') {
        enemy.moveCounter = requiredInterval;
        continue;
      }
      if (action.kind === 'chew') {
        // Chew through the live tower standing in the way.
        const occ = board[action.target.r][action.target.c];
        if (occ?.faction === 'unit' && occ.unit) {
          enemy.moveCounter = 0;
          const nextShield = occ.unit.shieldHp - enemy.shieldDmg;
          occ.unit.shieldHp = Math.max(0, nextShield);
          if (occ.unit.shieldHp <= 0) {
            occ.unit.offline = true;
            occ.unit.cooldown = 2;
            floats.push({ coord: action.target, text: 'OFFLINE', color: '#F59E0B' });
          } else {
            floats.push({
              coord: action.target,
              text: `-${enemy.shieldDmg}🛡`,
              color: '#38BDF8',
            });
          }
          const hasBastionSynergy =
            occ.unit.unitType === 'ram' &&
            getUnitActiveSynergies(board, action.target.r, action.target.c).includes('ram_bastion');
          const reflectDmg =
            (state.relics.includes('bastion_plate') ? 1 : 0) + (hasBastionSynergy ? 1 : 0);
          if (reflectDmg > 0) {
            enemy.hp -= reflectDmg;
            occ.unit.damageDealt = (occ.unit.damageDealt || 0) + reflectDmg;
            damageByType.ram += reflectDmg;
            if (enemy.hp <= 0) {
              applyKillRewards(enemy, pos.r, pos.c, action.target, reflectDmg);
            }
          }
        }
        continue;
      }
      const nextStep = action.dest;
      if (isCoreCell(nextStep.r, nextStep.c, core)) {
        enemy.moveCounter = 0;
        core.hp = Math.max(0, core.hp - enemy.coreDmg);
        coreDamagedThisBeat += enemy.coreDmg;
        coreDamagedThisStage += enemy.coreDmg;
        beams.push({
          from: { r: pos.r, c: pos.c },
          to: { r: core.r, c: core.c },
          color: '#F43F5E',
          kind: 'core_hit',
        });
        floats.push({
          coord: { r: core.r, c: core.c },
          text: `-${enemy.coreDmg} HP`,
          color: '#FB7185',
        });
        if (enemy.kind !== 'boss') {
          board[pos.r][pos.c] = null;
        }
        continue;
      }
      const next = { nr: nextStep.r, nc: nextStep.c };

      const occ = board[next.nr][next.nc];
      if (occ === null) {
        enemy.moveCounter = 0;
        board[next.nr][next.nc] = cell;
        board[pos.r][pos.c] = null;
        if (terrain[next.nr][next.nc] === 'volatile_barrel') {
          terrain[next.nr][next.nc] = null;
          explosions.push({ center: { r: next.nr, c: next.nc }, radius: 1, color: '#F97316', kind: 'barrel' });
          floats.push({ coord: { r: next.nr, c: next.nc }, text: 'BOOM!', color: '#FB923C' });
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              const rr = next.nr + dr;
              const cc2 = next.nc + dc;
              if (!inBounds(rr, cc2)) continue;
              const splashed = board[rr][cc2];
              if (splashed?.faction === 'enemy' && splashed.enemy) {
                splashed.enemy.hp -= 4;
                splashed.enemy.stunnedBeats = Math.max(splashed.enemy.stunnedBeats, 1);
                if (splashed.enemy.hp <= 0) {
                  applyKillRewards(splashed.enemy, rr, cc2, undefined, 4);
                } else {
                  floats.push({ coord: { r: rr, c: cc2 }, text: '-4', color: '#FB923C' });
                }
              }
            }
          }
        }
      } else if (occ.faction === 'unit' && occ.unit) {
        // Only reachable by flying units (wisps): their lane ignores ground
        // obstacles, so they may still bump into a tower standing in the way.
        if (!occ.unit.offline) {
          enemy.moveCounter = 0;
          const nextShield = occ.unit.shieldHp - enemy.shieldDmg;
          occ.unit.shieldHp = Math.max(0, nextShield);
          if (occ.unit.shieldHp <= 0) {
            occ.unit.offline = true;
            occ.unit.cooldown = 2;
            floats.push({ coord: { r: next.nr, c: next.nc }, text: 'OFFLINE', color: '#F59E0B' });
          } else {
            floats.push({
              coord: { r: next.nr, c: next.nc },
              text: `-${enemy.shieldDmg}\u{1F6E1}`,
              color: '#38BDF8',
            });
          }
          const hasBastionSynergy =
            occ.unit.unitType === 'ram' &&
            getUnitActiveSynergies(board, next.nr, next.nc).includes('ram_bastion');
          const reflectDmg =
            (state.relics.includes('bastion_plate') ? 1 : 0) + (hasBastionSynergy ? 1 : 0);
          if (reflectDmg > 0) {
            enemy.hp -= reflectDmg;
            if (hasBastionSynergy) {
              occ.unit.damageDealt = (occ.unit.damageDealt || 0) + reflectDmg;
              damageByType.ram += reflectDmg;
            }
            if (enemy.hp <= 0) {
              applyKillRewards(
                enemy,
                pos.r,
                pos.c,
                hasBastionSynergy ? { r: next.nr, c: next.nc } : undefined,
                reflectDmg
              );
            }
          }
        } else {
          enemy.moveCounter = requiredInterval;
        }
      } else {
        enemy.moveCounter = requiredInterval;
      }
    }
  }

  // 5. Spawn next scheduled wave reinforcements
  const prevSpawnFailBeats = state.wave.spawnFailBeats || 0;
  const forceFallback = prevSpawnFailBeats >= SPAWN_FAIL_FORCE_THRESHOLD;
  const { stillQueued, spawned, failed } = spawnScheduledEnemies(
    board,
    state.wave.spawnQueue,
    beat,
    terrain,
    core,
    forceFallback
  );
  const spawnFailBeats = failed > 0 ? prevSpawnFailBeats + 1 : 0;
  if (failed > 0 && forceFallback) {
    floats.push({ coord: core, text: 'BREACH!', color: '#F43F5E' });
  }
  for (const sp of spawned) {
    floats.push({ coord: sp, text: '!', color: '#E879F9' });
  }

  // 6. Reboot offline units if Rapid Reboot (combo_shield) relic is owned
  if (state.relics.includes('combo_shield')) {
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = board[r][c];
        if (cell?.faction === 'unit' && cell.unit && cell.unit.offline) {
          if (cell.unit.cooldown <= 1) {
            cell.unit.offline = false;
            cell.unit.shieldHp = Math.ceil(cell.unit.maxShield / 2);
            cell.unit.cooldown = 0;
            floats.push({ coord: { r, c }, text: 'REBOOT', color: '#34D399' });
          } else {
            cell.unit.cooldown -= 1;
          }
        }
      }
    }
  }

  // 7. Check End States
  let remainingEnemies = 0;
  let focusTargetAlive = false;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell?.faction === 'enemy') {
        remainingEnemies += 1;
        if (priorityTargetId && cell.enemy?.id === priorityTargetId) {
          focusTargetAlive = true;
        }
      }
    }
  }

  const gameOver = core.hp <= 0;

  // Anti-softlock watchdog: if the battlefield has not changed for a long
  // stretch while enemies are still alive (e.g. towers fully block the lane
  // and the survivors can never reach the Core), resolve the wave by letting
  // the remaining enemies strike the Core instead of hanging forever.
  // A hard beat cap backs this up for cases where the battlefield keeps
  // changing (a spawner replacing itself) but the wave still never ends.
  const progressSigAfter = computeProgressSignature(board);
  let stallBeats = progressSigAfter === progressSigBefore ? (state.wave.stallBeats || 0) + 1 : 0;
  let queuedSpawns = stillQueued;
  let liveEnemies = remainingEnemies;
  const waveTimedOut = beat >= MAX_WAVE_BEATS;
  if (
    (stallBeats >= STALL_BREAKTHROUGH_BEATS || waveTimedOut) &&
    (remainingEnemies > 0 || stillQueued.length > 0)
  ) {
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = board[r][c];
        if (cell?.faction !== 'enemy' || !cell.enemy) continue;
        core.hp = Math.max(0, core.hp - cell.enemy.coreDmg);
        coreDamagedThisBeat += cell.enemy.coreDmg;
        coreDamagedThisStage += cell.enemy.coreDmg;
        beams.push({ from: { r, c }, to: { r: core.r, c: core.c }, color: '#F43F5E', kind: 'core_hit' });
        floats.push({ coord: { r, c }, text: `-${cell.enemy.coreDmg} HP`, color: '#FB7185' });
        board[r][c] = null;
      }
    }
    queuedSpawns = [];
    liveEnemies = 0;
    stallBeats = 0;
    floats.push({ coord: core, text: waveTimedOut ? 'OVERRUN!' : 'BREACH!', color: '#F43F5E' });
  }

  // Recompute after the watchdog: a forced breach can drop the Core to 0.
  const gameOverFinal = core.hp <= 0;
  const waveCleared = !gameOverFinal && queuedSpawns.length === 0 && liveEnemies === 0;
  const stageCleared = waveCleared && state.wave.index >= state.wave.total;

  if (waveCleared) {
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = board[r][c];
        if (cell?.faction === 'unit' && cell.unit) {
          cell.unit.offline = false;
          cell.unit.overclocked = false;
          cell.unit.shieldHp = cell.unit.maxShield;
          cell.unit.cooldown = 0;
          if (terrain[r][c] === 'gold_vein') {
            coins += 2;
            floats.push({ coord: { r, c }, text: '+2g', color: '#FACC15' });
          }
          if (terrain[r][c] === 'repair' && core.hp < core.maxHp) {
            core.hp = Math.min(core.maxHp, core.hp + 1);
            floats.push({ coord: { r: core.r, c: core.c }, text: '+1 HP', color: '#34D399' });
          }
        }
      }
    }
  }

  const nextCoreSkillCd = Math.max(0, (state.wave.coreSkillCooldown || 0) - 1);
  const victoryPromptPending =
    stageCleared && state.stage >= CAMPAIGN_FINAL_STAGE && !state.endlessMode;

  const nextState: RunState = {
    ...state,
    board,
    terrain,
    core,
    coins,
    totalKills,
    totalScore,
    damageByType,
    bonusMaxEnergy,
    coreDamagedThisStage,
    victoryPromptPending,
    phase: gameOver ? 'GAME_OVER' : state.phase,
    gameOverReason: gameOver ? 'core_breached' : null,
    // Surviving the first wave completes the onboarding.
    tutorialStep: waveCleared ? Math.max(state.tutorialStep ?? 0, 3) : state.tutorialStep ?? 0,
    wave: {
      ...state.wave,
      beat,
      energy: waveEnergy,
      spawnQueue: queuedSpawns,
      enemiesKilled: enemiesKilledThisWave,
      freezeBeats,
      orbitalCounter,
      coreSkillCooldown: nextCoreSkillCd,
      killsSinceEnergy,
      priorityTargetId: focusTargetAlive ? priorityTargetId : null,
      spawnFailBeats,
      stallBeats,
      phase: stageCleared ? 'STAGE_CLEAR' : waveCleared ? 'WAVE_CLEAR' : 'BATTLE',
    },
  };

  return {
    nextState,
    beams,
    explosions,
    pushes,
    floats,
    killedCoords,
    coreDamaged: coreDamagedThisBeat,
    waveCleared,
    stageCleared,
    gameOver,
  };
}

export function advanceWave(state: RunState): RunState {
  if (state.phase !== 'PLAYING' || state.wave.phase !== 'WAVE_CLEAR') return state;
  if (state.wave.index >= state.wave.total) {
    return { ...state, wave: { ...state.wave, phase: 'STAGE_CLEAR' } };
  }
  return startWave(state, state.wave.index + 1);
}

// ============================================================================
// STAGE RATING, SHOP & PROGRESSION
// ============================================================================

export function rateStage(state: RunState): { stars: 0 | 1 | 2 | 3; goldBonus: number } {
  let stars: 0 | 1 | 2 | 3 = 1;
  if (state.coreDamagedThisStage <= 3) stars = 2;
  if (state.coreDamagedThisStage === 0) stars = 3;
  const goldBonus = stars * 3 + Math.floor(state.wave.energy / 2);
  return { stars, goldBonus };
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
        const rarity = RELIC_COPY[picked].rarity;
        return {
          uid: nextUid('shop'),
          category: 'relic',
          itemId: picked,
          rarity,
          cost: getShopCardPrice('relic', rarity),
          purchased: false,
        };
      }
    }

    if (category === 'unit_upgrade') {
      const candidates = ALL_UNIT_TYPES.filter((u) => !usedKeys.has(`unit:${u}`));
      const picked = candidates.length > 0 ? randomFrom(candidates) : randomFrom(ALL_UNIT_TYPES);
      usedKeys.add(`unit:${picked}`);
      const rarity = UNIT_SPECS[picked].rarity;
      return {
        uid: nextUid('shop'),
        category: 'unit_upgrade',
        itemId: picked,
        rarity,
        cost: getShopCardPrice('unit_upgrade', rarity),
        purchased: false,
      };
    }

    if (category === 'consumable') {
      const candidates = ALL_CONSUMABLE_IDS.filter((c) => !usedKeys.has(`consumable:${c}`));
      if (candidates.length > 0) {
        const picked = randomFrom(candidates);
        usedKeys.add(`consumable:${picked}`);
        const rarity = CONSUMABLE_COPY[picked].rarity;
        return {
          uid: nextUid('shop'),
          category: 'consumable',
          itemId: picked,
          rarity,
          cost: getShopCardPrice('consumable', rarity),
          purchased: false,
        };
      }
    }

    const modCandidates = ALL_BLOCK_MOD_IDS.filter((m) => !usedKeys.has(`block_mod:${m}`));
    const pickedMod =
      modCandidates.length > 0 ? randomFrom(modCandidates) : randomFrom(ALL_BLOCK_MOD_IDS);
    usedKeys.add(`block_mod:${pickedMod}`);
    const rarity = BLOCK_MOD_COPY[pickedMod].rarity;
    return {
      uid: nextUid('shop'),
      category: 'block_mod',
      itemId: pickedMod,
      rarity,
      cost: getShopCardPrice('block_mod', rarity),
      purchased: false,
    };
  };

  cards.push(tryPickCard('relic', state.boss !== null));
  cards.push(tryPickCard('unit_upgrade'));
  cards.push(
    tryPickCard(
      state.consumables.length < MAX_CONSUMABLES && Math.random() < 0.5
        ? 'consumable'
        : 'block_mod'
    )
  );

  return cards;
}

export function transitionToShop(
  state: RunState
): { nextState: RunState; stageGoldBonus: number } {
  const baseClearGold = 5;
  const bossBountyGold = state.boss !== null ? 6 : 0;
  const rating = rateStage(state);
  const interestStacks = state.blockMods.mod_interest || 0;
  const interestGold =
    interestStacks > 0
      ? Math.min(5 * interestStacks, Math.floor(state.coins / 5) * interestStacks)
      : 0;
  const stageGoldBonus = baseClearGold + bossBountyGold + rating.goldBonus + interestGold;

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

export function buyShopCard(state: RunState, cardUid: string): RunState | null {
  if (state.phase !== 'SHOP') return null;
  const card = state.shopOfferings.find((c) => c.uid === cardUid && !c.purchased);
  if (!card) return null;
  const cost = card.cost ?? getShopCardPrice(card.category, card.rarity);
  if (state.coins < cost) return null;

  if (card.category === 'relic') {
    const id = card.itemId as RelicId;
    if (state.relics.includes(id) || state.relics.length >= MAX_RELICS) return null;
  }
  if (card.category === 'consumable' && state.consumables.length >= MAX_CONSUMABLES) {
    return null;
  }

  const paidState: RunState = {
    ...state,
    coins: state.coins - cost,
    shopOfferings: state.shopOfferings.map((c) =>
      c.uid === cardUid ? { ...c, purchased: true } : c
    ),
  };
  return claimShopCard(paidState, card);
}

export function buyShopEnergyBoost(state: RunState): RunState | null {
  if (state.phase !== 'SHOP') return null;
  const currentBonus = state.nextStageBonusEnergy || 0;
  if (currentBonus >= SHOP_ENERGY_BOOST_AMOUNT * 2) return null;
  if (state.coins < SHOP_ENERGY_BOOST_COST) return null;
  return {
    ...state,
    coins: state.coins - SHOP_ENERGY_BOOST_COST,
    nextStageBonusEnergy: currentBonus + SHOP_ENERGY_BOOST_AMOUNT,
  };
}

export function rerollShopPaid(state: RunState): RunState | null {
  if (state.phase !== 'SHOP') return null;
  if (state.coins < SHOP_REROLL_GOLD_COST) return null;
  const updatedCoins = state.coins - SHOP_REROLL_GOLD_COST;
  return {
    ...state,
    coins: updatedCoins,
    shopRerollUsedPaid: true,
    shopOfferings: generateShopOfferings({ ...state, coins: updatedCoins }),
  };
}

export function advanceToNextStage(state: RunState): RunState {
  const nextStage = state.stage + 1;
  const { board, terrain } = populateStageBoard(state.board, nextStage, state.relics);
  const corePos = getStageCorePos(nextStage);
  const maxHp = state.core.maxHp || CORE_MAX_HP;

  const base: RunState = {
    ...state,
    phase: 'PLAYING',
    board,
    terrain,
    stage: nextStage,
    boss: null,
    core: {
      r: corePos.r,
      c: corePos.c,
      maxHp,
      hp: Math.min(state.core.hp, maxHp),
    },
    stageStars: 0,
    coreDamagedThisStage: 0,
    shopOfferings: [],
    gameOverReason: null,
    victoryPromptPending: false,
  };

  return startWave(base, 1);
}

export function enterEndlessMode(state: RunState): { nextState: RunState; stageGoldBonus: number } {
  const baseWithEndless: RunState = {
    ...state,
    endlessMode: true,
    victoryPromptPending: false,
  };
  return transitionToShop(baseWithEndless);
}

export function claimCampaignVictory(state: RunState): RunState {
  return {
    ...state,
    phase: 'GAME_OVER',
    victoryPromptPending: false,
    gameOverReason: 'campaign_victory',
  };
}

export function calculateRunTechCores(state: RunState): number {
  const diffMult = DIFFICULTY_SPECS[state.difficulty || 'standard'].techCoreMult;
  const stageClearCount = state.gameOverReason === 'campaign_victory' ? state.stage : Math.max(0, state.stage - 1);
  const base =
    stageClearCount * 2 +
    Math.floor(state.totalKills / 12) +
    (state.gameOverReason === 'campaign_victory' ? 8 : 0);
  return Math.max(1, Math.round(base * diffMult));
}

export function getRunMvpUnit(state: RunState): {
  unit: UnitInstance;
  coord: Coord;
} | null {
  let best: { unit: UnitInstance; coord: Coord } | null = null;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = state.board[r][c];
      if (cell?.faction === 'unit' && cell.unit) {
        const dmg = cell.unit.damageDealt || 0;
        if (!best || dmg > (best.unit.damageDealt || 0)) {
          best = { unit: cell.unit, coord: { r, c } };
        }
      }
    }
  }
  return best;
}

export function claimShopCard(state: RunState, card: ShopCard): RunState {
  if (card.category === 'relic') {
    const id = card.itemId as RelicId;
    if (state.relics.includes(id) || state.relics.length >= MAX_RELICS) {
      return { ...state, coins: state.coins + 4 };
    }
    const nextRelics = [...state.relics, id];
    const board = cloneBoard(state.board);
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = board[r][c];
        if (cell?.faction === 'unit' && cell.unit) {
          const maxShield = getEffectiveUnitMaxShield({ ...state, relics: nextRelics, board }, cell.unit, r, c);
          cell.unit.maxShield = maxShield;
          cell.unit.shieldHp = maxShield;
        }
      }
    }
    return { ...state, board, relics: nextRelics };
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

  const modId = card.itemId as keyof RunState['blockMods'];
  return {
    ...state,
    blockMods: {
      ...state.blockMods,
      [modId]: (state.blockMods[modId] || 0) + 1,
    },
  };
}

export function applyReviveBlast(state: RunState): RunState {
  const board = cloneBoard(state.board);
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c]?.faction === 'enemy') {
        board[r][c] = null;
      } else if (board[r][c]?.faction === 'unit' && board[r][c]?.unit) {
        board[r][c]!.unit!.offline = false;
        board[r][c]!.unit!.shieldHp = board[r][c]!.unit!.maxShield;
      }
    }
  }

  const revivedBase: RunState = {
    ...state,
    phase: 'PLAYING',
    board,
    core: { ...state.core, hp: Math.ceil(state.core.maxHp * 0.6) },
    reviveUsed: true,
    gameOverReason: null,
  };
  const restarted = startWave(revivedBase, state.wave.index);
  return {
    ...restarted,
    wave: {
      ...restarted.wave,
      energy: restarted.wave.energy + 3,
      maxEnergy: Math.max(restarted.wave.maxEnergy, restarted.wave.energy + 3),
    },
  };
}

export function getUnitBlueprintLabel(unitType: UnitType, level: number): {
  nameEn: string;
  nameZh: string;
} {
  return {
    nameEn: `${UNIT_COPY[unitType].nameEn} Lv.${level}`,
    nameZh: `${UNIT_COPY[unitType].nameZh} Lv.${level}`,
  };
}
