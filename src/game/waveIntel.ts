import { getStageAffix } from './stageThemes';
import type { BossId, Coord, DifficultyId, EnemyKind, RunState } from './types';
import { getWaveBoss, getWaveEntrySpec, getTotalWaves } from './wavePlan';

export interface WaveIntelEntry {
  kind: EnemyKind;
  count: number;
}

export interface WaveIntel {
  stage: number;
  wave: number;
  totalWaves: number;
  entries: WaveIntelEntry[];
  totalEnemies: number;
  /** Rifts this wave opens, and which side of the Core they come from. */
  rifts: Coord[];
  bossId: BossId | null;
  affixId: string | null;
  /** Suggested build focus for this wave, empty when nothing stands out. */
  hint: 'swarm' | 'armored' | 'spawner' | 'flyer' | 'breacher' | 'boss' | null;
}

/**
 * Summarise the wave that is about to start (or is currently running) so the
 * player can read the threat before committing energy.
 */
export function getWaveIntel(state: RunState): WaveIntel {
  const stage = state.stage;
  const waveIndex = state.wave.index;
  const spec = getWaveEntrySpec(
    stage,
    waveIndex,
    state.difficulty,
    state.endlessMode
  );
  const entries: WaveIntelEntry[] = [];
  const push = (kind: EnemyKind, count: number) => {
    if (count > 0) entries.push({ kind, count });
  };
  push('spore', spec.spores);
  push('thorn', spec.thorns);
  push('hive', spec.hives);
  push('husk', spec.husks);
  push('wisp', spec.wisps);
  push('warden', spec.wardens);
  if (spec.bossId) push('boss', 1);

  const bossId = getWaveBoss(stage);
  const affix = getStageAffix(stage);

  let hint: WaveIntel['hint'] = null;
  if (bossId) hint = 'boss';
  else if (spec.hives > 0) hint = 'spawner';
  else if (spec.wisps >= 2) hint = 'flyer';
  else if (spec.husks >= 2) hint = 'breacher';
  else if (spec.thorns >= 3) hint = 'armored';
  else if (spec.spores >= 12) hint = 'swarm';

  return {
    stage,
    wave: waveIndex,
    totalWaves: getTotalWaves(stage),
    entries,
    totalEnemies: entries.reduce((sum, e) => sum + e.count, 0),
    rifts: spec.rifts,
    bossId,
    affixId: affix?.id ?? null,
    hint,
  };
}

/** Which edge of the Core the incoming wave comes from. */
export function getApproachSide(
  state: RunState
): 'north' | 'south' | 'east' | 'west' | 'multi' {
  const { core } = state;
  const rifts = getWaveEntrySpec(
    state.stage,
    state.wave.index,
    state.difficulty,
    state.endlessMode
  ).rifts;
  const sides = new Set<string>();
  for (const rift of rifts) {
    if (rift.r < core.r - 1) sides.add('north');
    else if (rift.r > core.r + 1) sides.add('south');
    else if (rift.c < core.c - 1) sides.add('west');
    else if (rift.c > core.c + 1) sides.add('east');
    else sides.add('multi');
  }
  if (sides.size !== 1) return 'multi';
  return [...sides][0] as 'north' | 'south' | 'east' | 'west';
}
