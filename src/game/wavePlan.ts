import type { BossId, Coord } from './types';

// ==========================================================================
// WAVE PLANS
// Each stage is 3 waves with a distinct enemy identity, distinct rift
// positions and a deterministic boss. This replaces the old "scale the
// target score" difficulty model with genuine per-stage rule differences.
// ==========================================================================

export interface WaveEnemySpec {
  spores: number;
  hives: number;
  thorns: number;
  hiveHp: number;
  bossId?: BossId;
  // Where this wave's enemies pour in from (preferred spawn cells).
  rifts: Coord[];
}

export interface WavePlan {
  stage: number;
  themeEn: string;
  themeZh: string;
  // Energy budget per wave (index 0 = wave 1).
  energy: number[];
  waves: WaveEnemySpec[];
}

const CORNERS: Coord[] = [
  { r: 0, c: 0 },
  { r: 0, c: 6 },
  { r: 6, c: 0 },
  { r: 6, c: 6 },
];

const FLANKS: Coord[] = [
  { r: 3, c: 0 },
  { r: 3, c: 6 },
];

const TOP_BOTTOM: Coord[] = [
  { r: 0, c: 3 },
  { r: 6, c: 3 },
];

const CENTRAL: Coord[] = [
  { r: 2, c: 3 },
  { r: 4, c: 3 },
];

const TOP_CORNERS: Coord[] = [
  { r: 0, c: 0 },
  { r: 0, c: 6 },
];

export const WAVE_PLANS: WavePlan[] = [
  {
    stage: 1,
    themeEn: 'Spore Tide',
    themeZh: '孢子潮',
    energy: [6, 7, 8],
    waves: [
      { spores: 2, hives: 0, thorns: 0, hiveHp: 2, rifts: CORNERS },
      { spores: 3, hives: 0, thorns: 1, hiveHp: 2, rifts: CORNERS },
      { spores: 4, hives: 1, thorns: 1, hiveHp: 2, rifts: CORNERS },
    ],
  },
  {
    stage: 2,
    themeEn: 'Thorn Wall',
    themeZh: '荆棘阵',
    energy: [6, 7, 8],
    waves: [
      { spores: 2, hives: 0, thorns: 1, hiveHp: 2, rifts: FLANKS },
      { spores: 2, hives: 0, thorns: 2, hiveHp: 2, rifts: FLANKS },
      { spores: 3, hives: 1, thorns: 2, hiveHp: 2, rifts: FLANKS },
    ],
  },
  {
    stage: 3,
    themeEn: 'Blight Matriarch',
    themeZh: '腐化女皇',
    energy: [6, 7, 8],
    waves: [
      { spores: 2, hives: 1, thorns: 0, hiveHp: 2, rifts: CENTRAL },
      { spores: 3, hives: 1, thorns: 1, hiveHp: 3, rifts: CENTRAL },
      {
        spores: 3,
        hives: 2,
        thorns: 1,
        hiveHp: 3,
        bossId: 'blight_matriarch',
        rifts: CENTRAL,
      },
    ],
  },
  {
    stage: 4,
    themeEn: 'Rising Tide',
    themeZh: '潮汐',
    energy: [6, 7, 8],
    waves: [
      { spores: 3, hives: 0, thorns: 1, hiveHp: 2, rifts: TOP_CORNERS },
      { spores: 3, hives: 1, thorns: 1, hiveHp: 2, rifts: TOP_BOTTOM },
      { spores: 4, hives: 1, thorns: 1, hiveHp: 3, rifts: CORNERS },
    ],
  },
  {
    stage: 5,
    themeEn: 'Iron Bulwark',
    themeZh: '铁壁',
    energy: [6, 7, 8],
    waves: [
      { spores: 2, hives: 0, thorns: 2, hiveHp: 3, rifts: TOP_BOTTOM },
      { spores: 2, hives: 1, thorns: 2, hiveHp: 3, rifts: TOP_BOTTOM },
      { spores: 3, hives: 1, thorns: 2, hiveHp: 4, rifts: FLANKS },
    ],
  },
];

const BOSS_CYCLE: BossId[] = [
  'blight_matriarch',
  'thorn_carapace',
  'plague_wind',
  'shield_breaker',
];

export function getWavePlan(stage: number): WavePlan {
  return WAVE_PLANS[(stage - 1) % WAVE_PLANS.length];
}

export function getWaveBoss(stage: number): BossId | null {
  if (!isBossStage(stage)) return null;
  const bossIndex = Math.floor(stage / 3) - 1;
  return BOSS_CYCLE[bossIndex % BOSS_CYCLE.length];
}

export function isBossStage(stage: number): boolean {
  return stage > 0 && stage % 3 === 0;
}

export function getWaveEnergy(stage: number, waveIndex: number): number {
  const plan = getWavePlan(stage);
  return plan.energy[Math.min(waveIndex, plan.energy.length - 1)];
}

export function getTotalWaves(stage: number): number {
  return getWavePlan(stage).waves.length;
}

export function getRiftCoords(stage: number, waveIndex: number): Coord[] {
  const plan = getWavePlan(stage);
  return plan.waves[Math.min(waveIndex, plan.waves.length - 1)].rifts;
}
