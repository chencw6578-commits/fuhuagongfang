import { DIFFICULTY_SPECS, ENEMY_BASE_STATS } from './catalog';
import { getStageAffix, getStageTheme, isBossStageNumber } from './stageThemes';
import type { BossId, Coord, DifficultyId, EnemyKind, QueuedSpawn } from './types';

export interface WaveEntrySpec {
  spores: number;
  thorns: number;
  hives: number;
  husks: number;
  wisps: number;
  wardens: number;
  bossId?: BossId;
  energyGrant: number;
  rifts: Coord[];
}

export interface StageWavePlan {
  stage: number;
  waves: WaveEntrySpec[];
}

const BOSS_CYCLE: BossId[] = [
  'blight_matriarch',
  'thorn_carapace',
  'plague_wind',
  'shield_breaker',
];

export function getWaveBoss(stage: number): BossId | null {
  if (!isBossStageNumber(stage)) return null;
  const idx = Math.floor(stage / 3) - 1;
  return BOSS_CYCLE[idx % BOSS_CYCLE.length];
}

export function getTotalWaves(stage: number): number {
  return stage === 1 ? 2 : 3;
}

function getRiftsForStage(stage: number, waveIndex: number): Coord[] {
  const theme = getStageTheme(stage);
  if (theme.id === 'border_outpost') {
    if (waveIndex === 1) return [{ r: 8, c: 1 }, { r: 8, c: 7 }];
    return [{ r: 8, c: 0 }, { r: 8, c: 4 }, { r: 8, c: 8 }];
  }
  if (waveIndex === 1) {
    return [{ r: 0, c: 0 }, { r: 8, c: 8 }];
  }
  if (waveIndex === 2) {
    return [{ r: 0, c: 8 }, { r: 8, c: 0 }, { r: 0, c: 4 }];
  }
  return [{ r: 0, c: 0 }, { r: 0, c: 8 }, { r: 8, c: 4 }];
}

export function getWaveEntrySpec(
  stage: number,
  waveIndex: number,
  difficulty: DifficultyId = 'standard',
  endlessMode = false
): WaveEntrySpec {
  const total = getTotalWaves(stage);
  const bossId = waveIndex === total ? getWaveBoss(stage) ?? undefined : undefined;
  const affix = getStageAffix(stage);
  const rifts = getRiftsForStage(stage, waveIndex);
  const diffSpec = DIFFICULTY_SPECS[difficulty];
  const endlessExtra = endlessMode && stage > 6 ? stage - 6 : 0;

  const scale = stage - 1 + endlessExtra * 0.6;
  let spores =
    stage === 1 && waveIndex === 1
      ? 12
      : 10 + waveIndex * 3 + Math.floor(scale * 2.5);
  let thorns =
    stage === 1 && waveIndex === 1
      ? 4
      : 2 + Math.floor((scale + waveIndex + 1) / 2);
  let hives =
    waveIndex >= 2 && stage >= 2
      ? 1 + Math.floor(scale / 2)
      : stage >= 3
        ? 1
        : 0;
  let husks =
    stage === 1 && waveIndex === 1
      ? 2
      : 1 + Math.floor((waveIndex + scale * 1.2) / 1.5);
  let wisps =
    stage === 1 && waveIndex === 1
      ? 0
      : stage === 1
        ? 2
        : 1 + Math.floor((waveIndex + scale) / 2);
  let wardens =
    stage === 1
      ? 0
      : 1 + Math.floor((stage - 2) / 2) + (waveIndex >= 3 ? 1 : 0);

  if (affix?.id === 'spore_surge') spores += 5;
  if (affix?.id === 'thorn_tide') thorns += 2;
  if (bossId === 'blight_matriarch') hives += 1;
  if (bossId === 'thorn_carapace') thorns += 2;
  if (bossId === 'plague_wind') wisps += 2;
  if (bossId === 'shield_breaker') {
    husks += 2;
    wardens += 1;
  }

  if (diffSpec.countMult !== 1) {
    spores = Math.round(spores * diffSpec.countMult);
    thorns = Math.round(thorns * diffSpec.countMult);
    husks = Math.round(husks * diffSpec.countMult);
    wisps = Math.round(wisps * diffSpec.countMult);
    wardens = Math.round(wardens * diffSpec.countMult);
  }

  // 能量随关卡成长：早期每波只给 8~10 点，但敌方总 HP 到第 6 关已涨到 7.5 倍，
  // 玩家的"部署吞吐"跟不上血量曲线，导致后期必然崩盘。这里让能量随关卡线性补涨，
  // 把 HP/能量比从 11→67 压回 ~12→35 区间，同时保留关卡内的爬升节奏。
  const stageEnergyBonus = (stage - 1 + endlessExtra) * 2;
  const baseEnergy =
    stage === 1 && waveIndex === 1 ? 8 : 7 + Math.min(3, waveIndex) + stageEnergyBonus;
  const bonusEnergy =
    waveIndex === 1 && affix?.id === 'overclock_grid' ? 2 : 0;

  return {
    spores,
    thorns,
    hives,
    husks,
    wisps,
    wardens,
    bossId,
    energyGrant: baseEnergy + bonusEnergy,
    rifts,
  };
}

export function buildWaveSpawnQueue(
  stage: number,
  waveIndex: number,
  validRifts: Coord[],
  difficulty: DifficultyId = 'standard',
  endlessMode = false
): QueuedSpawn[] {
  const spec = getWaveEntrySpec(stage, waveIndex, difficulty, endlessMode);
  const affix = getStageAffix(stage);
  const diffSpec = DIFFICULTY_SPECS[difficulty];
  const endlessExtra = endlessMode && stage > 6 ? stage - 6 : 0;
  const stageHpBonus = Math.floor((stage - 1) * 1.5 + endlessExtra * 2.5);
  const waveHpBonus = waveIndex >= 3 ? 2 : waveIndex === 2 ? 1 : 0;
  const affixHp = affix?.id === 'hive_harden' ? 1 : 0;

  const rifts = validRifts.length > 0 ? validRifts : spec.rifts;
  const queue: QueuedSpawn[] = [];
  let beatDelay = 0;
  let riftCursor = 0;

  const pushEnemy = (kind: EnemyKind, delay: number, bossId?: BossId) => {
    const base = ENEMY_BASE_STATS[kind];
    const rift = rifts[riftCursor % rifts.length];
    riftCursor += 1;
    let scaledHp = base.hp;
    if (kind === 'spore') {
      scaledHp += Math.floor(stageHpBonus / 2) + (waveIndex >= 3 ? 1 : 0) + affixHp;
    } else if (kind === 'boss') {
      const bossTier = Math.max(0, Math.floor(stage / 3) - 1);
      scaledHp += bossTier * 16 + affixHp * 3 + endlessExtra * 10;
    } else {
      scaledHp += stageHpBonus + waveHpBonus + affixHp * 2;
    }
    scaledHp = Math.max(1, Math.round(scaledHp * diffSpec.hpMult));

    const shield = kind === 'warden' ? 3 + Math.floor((stage - 1) / 2) : undefined;

    queue.push({
      kind,
      riftCoord: rift,
      delayBeats: delay,
      hp: scaledHp,
      coreDmg: base.coreDmg,
      shieldDmg: bossId === 'shield_breaker' ? base.shieldDmg + 1 : base.shieldDmg,
      moveInterval: base.moveInterval,
      ...(shield ? { shield } : {}),
      ...(bossId ? { bossId } : {}),
    });
  };

  // Interleave enemy types evenly so frontliners and swarmers march together in dense waves
  const pool: EnemyKind[] = [];
  let remThorn = spec.thorns;
  let remHusk = spec.husks;
  let remHive = spec.hives;
  let remWisp = spec.wisps;
  let remWarden = spec.wardens;
  let remSpore = spec.spores;
  while (remThorn > 0 || remHusk > 0 || remHive > 0 || remWisp > 0 || remWarden > 0 || remSpore > 0) {
    if (remSpore > 0) {
      pool.push('spore');
      remSpore -= 1;
    }
    if (remThorn > 0) {
      pool.push('thorn');
      remThorn -= 1;
    }
    if (remWisp > 0) {
      pool.push('wisp');
      remWisp -= 1;
    }
    if (remSpore > 0) {
      pool.push('spore');
      remSpore -= 1;
    }
    if (remHusk > 0) {
      pool.push('husk');
      remHusk -= 1;
    }
    if (remWarden > 0) {
      pool.push('warden');
      remWarden -= 1;
    }
    if (remSpore > 0) {
      pool.push('spore');
      remSpore -= 1;
    }
    if (remHive > 0) {
      pool.push('hive');
      remHive -= 1;
    }
  }

  // Opening surge: spawn 2 per rift at beat 0, then reinforce every beat per rift
  const riftStride = Math.max(1, rifts.length);
  const openingBurst = riftStride * 2;
  for (let i = 0; i < pool.length; i += 1) {
    if (i >= openingBurst && (i - openingBurst) % riftStride === 0) {
      beatDelay += 1;
    }
    pushEnemy(pool[i], beatDelay, spec.bossId);
  }

  if (spec.bossId) {
    pushEnemy('boss', Math.max(2, Math.floor(beatDelay / 2)), spec.bossId);
  }

  return queue.sort((a, b) => a.delayBeats - b.delayBeats);
}
