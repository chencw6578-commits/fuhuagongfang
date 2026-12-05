import type { BossId, Coord } from './types';

// ==========================================================================
// WAVE PLANS
// Every stage is ONE continuous siege against a single Blight Matriarch
// (the 母体): it spawns at a random anchor, spreads corruption outward every
// tick, and the stage is only cleared when the mother itself dies. Boss
// stages give the mother a named modifier. This replaces the old
// "3 waves + score threshold" difficulty model.
// ==========================================================================

export interface WaveEnemySpec {
  spores: number;
  hives: number;
  thorns: number;
  hiveHp: number;
  bossId?: BossId;
  // Preferred anchor cells for the mother.
  rifts: Coord[];
}

export interface WavePlan {
  stage: number;
  themeEn: string;
  themeZh: string;
  // Opening energy budget for the siege (surges refill +2 when dry).
  energy: number[];
  // The mother's starting HP.
  motherHp: number;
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
    energy: [10],
    motherHp: 10,
    waves: [{ spores: 3, hives: 0, thorns: 0, hiveHp: 2, rifts: CORNERS }],
  },
  {
    stage: 2,
    themeEn: 'Thorn Wall',
    themeZh: '荆棘阵',
    energy: [10],
    motherHp: 12,
    waves: [{ spores: 3, hives: 0, thorns: 1, hiveHp: 2, rifts: FLANKS }],
  },
  {
    stage: 3,
    themeEn: 'Blight Matriarch',
    themeZh: '腐化女皇',
    energy: [10],
    motherHp: 14,
    waves: [
      {
        spores: 3,
        hives: 1,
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
    energy: [10],
    motherHp: 15,
    waves: [{ spores: 4, hives: 1, thorns: 1, hiveHp: 2, rifts: TOP_CORNERS }],
  },
  {
    stage: 5,
    themeEn: 'Iron Bulwark',
    themeZh: '铁壁',
    energy: [10],
    motherHp: 17,
    waves: [{ spores: 3, hives: 1, thorns: 2, hiveHp: 3, rifts: FLANKS }],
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

// The mother's starting HP. Higher cycles (stages 6+) keep scaling.
export function getMotherMaxHp(stage: number): number {
  const plan = getWavePlan(stage);
  return plan.motherHp + Math.floor((stage - 1) / WAVE_PLANS.length) * 5;
}

export function getTotalWaves(stage: number): number {
  return getWavePlan(stage).waves.length;
}

export function getRiftCoords(stage: number, waveIndex: number): Coord[] {
  const plan = getWavePlan(stage);
  return plan.waves[Math.min(waveIndex, plan.waves.length - 1)].rifts;
}
