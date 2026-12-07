import { ALL_META_UPGRADES, ALL_UNIT_TYPES } from '../game/catalog';
import { GRID_SIZE } from '../game/engine';
import { MetaUpgradeId, PersistentStats, RunState } from '../game/types';

const RUN_STORAGE_KEY = 'block_rogue_td_run_v11';
const STATS_STORAGE_KEY = 'block_rogue_stats_v1';

export function createDefaultMetaUpgrades(): Record<MetaUpgradeId, number> {
  return {
    core_plating: 0,
    starter_energy: 0,
    reserve_gold: 0,
    blueprint_mastery: 0,
    tactical_kit: 0,
  };
}

export const DEFAULT_STATS: PersistentStats = {
  bestScore: 0,
  bestStage: 1,
  bestEndlessStage: 0,
  runsPlayed: 0,
  victories: 0,
  techCores: 0,
  metaUpgrades: createDefaultMetaUpgrades(),
  muted: false,
  language: 'zh',
};

export function saveRunState(state: RunState): void {
  try {
    if (state.phase === 'TITLE' || state.phase === 'GAME_OVER') {
      localStorage.removeItem(RUN_STORAGE_KEY);
      return;
    }
    // Persist only stable PREP or SHOP states so reloading never catches mid-battle or transition timers
    if (state.phase === 'PLAYING' && state.wave.phase !== 'PREP') {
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
    if (!parsed || !Array.isArray(parsed.board) || parsed.board.length !== GRID_SIZE) {
      return null;
    }
    if (parsed.phase !== 'PLAYING' && parsed.phase !== 'SHOP') {
      return null;
    }
    if (!parsed.wave || !Array.isArray(parsed.draft) || !parsed.core) {
      return null;
    }
    if (!parsed.unitLevels) {
      parsed.unitLevels = { flank: 1, pulse: 1, ram: 1, blast: 1 };
    } else {
      for (const id of ALL_UNIT_TYPES) {
        if (!parsed.unitLevels[id]) parsed.unitLevels[id] = 1;
      }
    }
    if (!parsed.damageByType) {
      parsed.damageByType = { flank: 0, pulse: 0, ram: 0, blast: 0 };
    }
    if (!parsed.difficulty) parsed.difficulty = 'standard';
    if (typeof parsed.endlessMode !== 'boolean') parsed.endlessMode = false;
    if (typeof parsed.victoryPromptPending !== 'boolean') parsed.victoryPromptPending = false;
    if (typeof parsed.metaShockwaveCdReduction !== 'number') parsed.metaShockwaveCdReduction = 0;
    if (typeof parsed.tutorialStep !== 'number') parsed.tutorialStep = 0;
    if (typeof parsed.wave.coreSkillCooldown !== 'number') parsed.wave.coreSkillCooldown = 0;
    if (typeof parsed.wave.killsSinceEnergy !== 'number') parsed.wave.killsSinceEnergy = 0;
    if (typeof parsed.wave.spawnFailBeats !== 'number') parsed.wave.spawnFailBeats = 0;
    if (typeof parsed.wave.stallBeats !== 'number') parsed.wave.stallBeats = 0;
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
    const parsed = JSON.parse(raw) as Partial<PersistentStats>;
    const mergedMeta = {
      ...createDefaultMetaUpgrades(),
      ...(parsed.metaUpgrades || {}),
    };
    for (const id of ALL_META_UPGRADES) {
      if (typeof mergedMeta[id] !== 'number') mergedMeta[id] = 0;
    }
    return {
      ...DEFAULT_STATS,
      ...parsed,
      metaUpgrades: mergedMeta,
    };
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
