import type { TerrainType } from './types';

// ==========================================================================
// STAGE THEMES
// Deterministic per-stage identities: map skeleton (rock obstacles), core
// position/HP, special terrain mix and rotating numeric affixes. Derived
// purely from the stage number, so nothing extra needs persisting.
// ==========================================================================

export interface StageCorePos {
  r: number;
  c: number;
  maxHp: number;
}

export interface StageTheme {
  id: string;
  nameEn: string;
  nameZh: string;
  descEn: string;
  descZh: string;
  core: StageCorePos;
  rocks: Array<{ r: number; c: number }>;
  repair: number;
  barrier: number;
}

export const CENTER_CORE: StageCorePos = { r: 3, c: 3, maxHp: 10 };
export const BOSS_CORE: StageCorePos = { r: 3, c: 3, maxHp: 12 };

const STAGE_THEMES: StageTheme[] = [
  {
    id: 'central_hub',
    nameEn: 'Central Hub',
    nameZh: '中央枢纽',
    descEn: 'Classic open field around the Core Beacon.',
    descZh: '经典的开阔战场，核心信标居中。',
    core: CENTER_CORE,
    rocks: [],
    repair: 0,
    barrier: 0,
  },
  {
    id: 'twin_walls',
    nameEn: 'Twin Walls',
    nameZh: '双壁走廊',
    descEn: 'Twin rock walls split the field into three lanes.',
    descZh: '两道岩壁将战场割为三条走廊。',
    core: CENTER_CORE,
    rocks: [
      { r: 1, c: 1 }, { r: 2, c: 1 }, { r: 4, c: 1 }, { r: 5, c: 1 },
      { r: 1, c: 5 }, { r: 2, c: 5 }, { r: 4, c: 5 }, { r: 5, c: 5 },
    ],
    repair: 2,
    barrier: 0,
  },
  {
    id: 'ring_fortress',
    nameEn: 'Ring Fortress',
    nameZh: '环形要塞',
    descEn: 'A broken rock ring guards the Core Beacon.',
    descZh: '残缺的环形岩壁拱卫中央核心。',
    core: CENTER_CORE,
    rocks: [
      { r: 1, c: 1 }, { r: 1, c: 3 }, { r: 1, c: 5 },
      { r: 3, c: 1 }, { r: 3, c: 5 },
      { r: 5, c: 1 }, { r: 5, c: 3 }, { r: 5, c: 5 },
    ],
    repair: 0,
    barrier: 3,
  },
  {
    id: 'border_outpost',
    nameEn: 'Border Outpost',
    nameZh: '边陲哨站',
    descEn: 'The Core Beacon stands exposed at the northern edge.',
    descZh: '核心信标暴露在北侧边陲，防线上移。',
    core: { r: 1, c: 3, maxHp: 9 },
    rocks: [
      { r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 5 }, { r: 0, c: 6 },
      { r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 4 }, { r: 2, c: 5 },
    ],
    repair: 1,
    barrier: 2,
  },
  {
    id: 'twin_bridges',
    nameEn: 'Twin Bridges',
    nameZh: '双桥峡谷',
    descEn: 'Two narrow bridges cross the rock canyon.',
    descZh: '两座窄桥横跨岩壁峡谷。',
    core: CENTER_CORE,
    rocks: [
      { r: 2, c: 0 }, { r: 2, c: 1 }, { r: 2, c: 5 }, { r: 2, c: 6 },
      { r: 4, c: 0 }, { r: 4, c: 1 }, { r: 4, c: 5 }, { r: 4, c: 6 },
    ],
    repair: 1,
    barrier: 1,
  },
];

export function getStageTheme(stage: number): StageTheme {
  return STAGE_THEMES[(stage - 1) % STAGE_THEMES.length];
}

export function isBossStageNumber(stage: number): boolean {
  return stage % 3 === 0;
}

export function getStageCorePos(stage: number): StageCorePos {
  return isBossStageNumber(stage) ? BOSS_CORE : getStageTheme(stage).core;
}

// ==========================================================================
// STAGE AFFIXES — rotating numeric twists for non-boss stages (stage >= 2)
// ==========================================================================

export interface StageAffix {
  id: 'thorn_tide' | 'spore_surge' | 'hive_harden' | 'barren_veins' | 'rich_seam';
  nameEn: string;
  nameZh: string;
  descEn: string;
  descZh: string;
}

export const STAGE_AFFIXES: StageAffix[] = [
  {
    id: 'thorn_tide',
    nameEn: 'Thorn Tide',
    nameZh: '荆棘潮',
    descEn: '+2 Thorns on stage start',
    descZh: '关卡开始时额外生成 2 个荆棘',
  },
  {
    id: 'spore_surge',
    nameEn: 'Spore Surge',
    nameZh: '孢潮汹涌',
    descEn: '+1 Blight action per card played',
    descZh: '每打出一张牌，腐化多行动 1 次',
  },
  {
    id: 'hive_harden',
    nameEn: 'Hardened Hives',
    nameZh: '巢壳硬化',
    descEn: 'Hives spawn with +1 HP',
    descZh: '腐化母巢生成时额外 +1 生命',
  },
  {
    id: 'barren_veins',
    nameEn: 'Barren Veins',
    nameZh: '贫瘠矿脉',
    descEn: '-1 ×2 score tile',
    descZh: '倍率地格减少 1 个',
  },
  {
    id: 'rich_seam',
    nameEn: 'Rich Seam',
    nameZh: '富矿层',
    descEn: '+2 gold veins',
    descZh: '金矿格增加 2 个',
  },
];

export function getStageAffix(stage: number): StageAffix | null {
  if (stage < 2 || isBossStageNumber(stage)) return null;
  return STAGE_AFFIXES[(stage * 7 + 3) % STAGE_AFFIXES.length];
}

export const SPECIAL_TERRAIN_TYPES: TerrainType[] = ['repair', 'barrier'];
