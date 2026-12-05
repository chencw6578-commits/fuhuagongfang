import { ALL_UNIT_TYPES } from '../game/catalog';
import { createCoreState } from '../game/engine';
import { getStageCorePos } from '../game/stageThemes';
import { PersistentStats, RunState } from '../game/types';

// v4: wave-defense structure (loadout + wave state). Older saves are dropped.
const RUN_STORAGE_KEY = 'block_rogue_siege_run_v9';
const STATS_STORAGE_KEY = 'block_rogue_stats_v1';

export const DEFAULT_STATS: PersistentStats = {
  bestScore: 0,
  bestStage: 1,
  runsPlayed: 0,
  muted: false,
  language: 'en',
};

export function saveRunState(state: RunState): void {
  try {
    if (state.phase === 'TITLE' || state.phase === 'GAME_OVER') {
      localStorage.removeItem(RUN_STORAGE_KEY);
      return;
    }
    localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadRunState(): RunState | null {
  try {
    const raw = localStorage.getItem(RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RunState;
    if (!parsed || !Array.isArray(parsed.board) || parsed.board.length !== 7) {
      return null;
    }
    if (parsed.phase !== 'PLAYING' && parsed.phase !== 'SHOP') {
      return null;
    }
    // Wave-defense saves must carry a valid wave state.
    if (!parsed.wave || typeof parsed.wave.index !== 'number') {
      return null;
    }
    if (typeof parsed.wave.surgeCount !== 'number') parsed.wave.surgeCount = 0;
    if (typeof parsed.wave.tickCount !== 'number') parsed.wave.tickCount = 0;
    if (!parsed.wave.budget || typeof parsed.wave.budget.energy !== 'number') {
      return null;
    }
    if (!Array.isArray(parsed.terrain) || parsed.terrain.length !== 7) {
      parsed.terrain = Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => null));
    }
    if (!Array.isArray(parsed.loadout)) return null;
    if (parsed.swapsRemaining === undefined) parsed.swapsRemaining = 1;
    if (parsed.boss === undefined) parsed.boss = null;
    if (!parsed.unitLevels) {
      parsed.unitLevels = { flank: 1, pulse: 1, ram: 1, blast: 1 };
    } else {
      for (const id of ALL_UNIT_TYPES) {
        if (!parsed.unitLevels[id]) parsed.unitLevels[id] = 1;
      }
    }
    if (typeof parsed.crushesThisRun !== 'number') parsed.crushesThisRun = 0;
    if (typeof parsed.growthBaseBonus !== 'number') parsed.growthBaseBonus = 0;
    if (typeof parsed.stageStars !== 'number') parsed.stageStars = 0;
    // Migrate saves created before the Core Beacon existed
    if (
      !parsed.core ||
      typeof parsed.core.hp !== 'number' ||
      typeof parsed.core.maxHp !== 'number'
    ) {
      parsed.core = createCoreState(parsed.stage);
    } else {
      const pos = getStageCorePos(parsed.stage);
      parsed.core = {
        r: pos.r,
        c: pos.c,
        hp: Math.max(0, Math.min(pos.maxHp, parsed.core.hp)),
        maxHp: pos.maxHp,
      };
    }
    // The core cell must stay clear of units, blight and terrain
    if (parsed.board[parsed.core.r]?.[parsed.core.c] !== undefined) {
      parsed.board[parsed.core.r][parsed.core.c] = null;
    }
    if (parsed.terrain[parsed.core.r]) {
      parsed.terrain[parsed.core.r][parsed.core.c] = null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearRunState(): void {
  try {
    localStorage.removeItem(RUN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadStats(): PersistentStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveStats(stats: PersistentStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}
