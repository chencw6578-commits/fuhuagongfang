import type { Coord, TerrainType } from './types';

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
  rocks: Coord[];
  powerPads: number;
  goldVeins: number;
  repair: number;
  barrier: number;
}

export const CENTER_CORE: StageCorePos = { r: 4, c: 4, maxHp: 20 };
export const WEST_CORE: StageCorePos = { r: 4, c: 1, maxHp: 20 };
export const NORTH_CORE: StageCorePos = { r: 1, c: 4, maxHp: 20 };
export const SOUTH_CORE: StageCorePos = { r: 7, c: 4, maxHp: 20 };
export const NORTHEAST_CORE: StageCorePos = { r: 1, c: 7, maxHp: 20 };

const STAGE_THEMES: StageTheme[] = [
  {
    id: 'central_hub',
    nameEn: 'Central Citadel',
    nameZh: '中央堡垒',
    descEn: 'Open 9×9 perimeter around the Core. Build crossfire nets anywhere.',
    descZh: '开阔的 9×9 中央防线，四周来袭路线修长，适合拉起交叉火力网。',
    core: CENTER_CORE,
    rocks: [
      { r: 2, c: 2 },
      { r: 2, c: 6 },
      { r: 6, c: 2 },
      { r: 6, c: 6 },
      { r: 1, c: 4 },
      { r: 7, c: 4 },
    ],
    powerPads: 3,
    goldVeins: 2,
    repair: 1,
    barrier: 2,
  },
  {
    id: 'twin_walls',
    nameEn: 'Twin Chokepoints',
    nameZh: '双壁走廊',
    descEn: 'Twin rock walls funnel incoming swarms into lethal lanes.',
    descZh: '两道天然岩壁将 9×9 战场收束为三条通道，重锤撞墙与电网收益极高。',
    core: WEST_CORE,
    rocks: [
      { r: 1, c: 3 }, { r: 2, c: 3 }, { r: 3, c: 3 }, { r: 5, c: 3 }, { r: 6, c: 3 }, { r: 7, c: 3 },
      { r: 1, c: 5 }, { r: 2, c: 5 }, { r: 3, c: 5 }, { r: 5, c: 5 }, { r: 6, c: 5 }, { r: 7, c: 5 },
    ],
    powerPads: 3,
    goldVeins: 2,
    repair: 1,
    barrier: 2,
  },
  {
    id: 'ring_fortress',
    nameEn: 'Ring Bastion',
    nameZh: '环形要塞',
    descEn: 'An inner stone ring shields the Core with narrow breach gates.',
    descZh: '环形石阵拱卫中央核心，敌军必须沿主干道穿过四个缺口。',
    core: SOUTH_CORE,
    rocks: [
      { r: 5, c: 2 }, { r: 5, c: 3 }, { r: 5, c: 5 }, { r: 5, c: 6 },
      { r: 6, c: 2 }, { r: 6, c: 6 },
      { r: 7, c: 2 }, { r: 7, c: 6 },
      { r: 8, c: 2 }, { r: 8, c: 3 }, { r: 8, c: 5 }, { r: 8, c: 6 },
    ],
    powerPads: 3,
    goldVeins: 3,
    repair: 1,
    barrier: 2,
  },
  {
    id: 'border_outpost',
    nameEn: 'Northern Bastion',
    nameZh: '北境前哨',
    descEn: 'The Core anchors near the northern wall — defend the southern approach.',
    descZh: '核心退守北方高地，全力阻击从南侧和两翼长驱直入的敌潮。',
    core: NORTH_CORE,
    rocks: [
      { r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 7 }, { r: 0, c: 8 },
      { r: 3, c: 2 }, { r: 3, c: 6 }, { r: 5, c: 4 },
    ],
    powerPads: 3,
    goldVeins: 2,
    repair: 1,
    barrier: 2,
  },
  {
    id: 'twin_bridges',
    nameEn: 'Twin Bridges',
    nameZh: '双桥峡谷',
    descEn: 'Canyon walls create central killing grounds.',
    descZh: '峡谷岩壁切割左右阵地，中央形成天然火力绞肉机。',
    core: NORTHEAST_CORE,
    rocks: [
      { r: 3, c: 1 }, { r: 3, c: 2 }, { r: 3, c: 3 }, { r: 3, c: 4 },
      { r: 5, c: 4 }, { r: 5, c: 5 }, { r: 5, c: 6 }, { r: 5, c: 7 },
    ],
    powerPads: 3,
    goldVeins: 3,
    repair: 1,
    barrier: 2,
  },
];

export function getStageTheme(stage: number): StageTheme {
  return STAGE_THEMES[(stage - 1) % STAGE_THEMES.length];
}

export function isBossStageNumber(stage: number): boolean {
  return stage > 0 && stage % 3 === 0;
}

export function getStageCorePos(stage: number): StageCorePos {
  return getStageTheme(stage).core;
}

export interface StageAffix {
  id: 'thorn_tide' | 'spore_surge' | 'hive_harden' | 'rich_seam' | 'overclock_grid';
  nameEn: string;
  nameZh: string;
  descEn: string;
  descZh: string;
}

export const STAGE_AFFIXES: StageAffix[] = [
  {
    id: 'thorn_tide',
    nameEn: 'Armored Vanguard',
    nameZh: '重甲先锋',
    descEn: 'Extra Armored Thorns lead each wave',
    descZh: '每波额外派出重甲荆棘领队突进',
  },
  {
    id: 'spore_surge',
    nameEn: 'Swarm Rush',
    nameZh: '虫潮奔袭',
    descEn: '+3 extra fast Spores per wave',
    descZh: '每波额外涌入 3 只高速孢子虫',
  },
  {
    id: 'hive_harden',
    nameEn: 'Reinforced Carapace',
    nameZh: '甲壳硬化',
    descEn: 'Enemies deploy with +1 extra HP',
    descZh: '所有来袭敌军额外 +1 生命值',
  },
  {
    id: 'rich_seam',
    nameEn: 'Rich Ore Seam',
    nameZh: '富矿裂谷',
    descEn: '+2 Gold Vein tiles on the map',
    descZh: '战场额外生成 2 个金矿地格',
  },
  {
    id: 'overclock_grid',
    nameEn: 'Overclocked Grid',
    nameZh: '超频电网',
    descEn: '+2 starting Energy this stage',
    descZh: '本关开局额外获得 +2 指挥能量',
  },
];

export function getStageAffix(stage: number): StageAffix | null {
  if (stage < 2 || isBossStageNumber(stage)) return null;
  return STAGE_AFFIXES[(stage * 7 + 3) % STAGE_AFFIXES.length];
}

export const SPECIAL_TERRAIN_TYPES: TerrainType[] = [
  'power_pad',
  'gold_vein',
  'repair',
  'barrier',
];
