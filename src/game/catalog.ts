import {
  BlockColor,
  BlockModId,
  BossId,
  ConsumableId,
  DifficultyId,
  EnemyKind,
  MetaUpgradeId,
  RelicId,
  UnitType,
} from './types';

export interface UnitSpec {
  id: UnitType;
  color: BlockColor;
  cost: number;
  baseDmg: number;
  baseShield: number;
  fireInterval: number; // Beats between activations (1 = every beat, 2 = every 2nd beat)
  range: number;
  rarity: 'common' | 'rare' | 'epic';
}

export const ALL_UNIT_TYPES: UnitType[] = ['flank', 'pulse', 'ram', 'blast'];

export const UNIT_SPECS: Record<UnitType, UnitSpec> = {
  pulse: {
    id: 'pulse',
    color: 'blue',
    cost: 2,
    baseDmg: 1,
    baseShield: 3,
    fireInterval: 1,
    range: 3,
    rarity: 'common',
  },
  flank: {
    id: 'flank',
    color: 'green',
    cost: 2,
    baseDmg: 1,
    baseShield: 3,
    fireInterval: 1,
    range: 5, // Max link distance between two Flank Sentinels
    rarity: 'common',
  },
  ram: {
    id: 'ram',
    color: 'yellow',
    cost: 3,
    baseDmg: 2,
    baseShield: 5,
    fireInterval: 2,
    range: 3,
    rarity: 'rare',
  },
  blast: {
    id: 'blast',
    color: 'red',
    cost: 3,
    baseDmg: 2,
    baseShield: 2,
    fireInterval: 2,
    range: 6,
    rarity: 'rare',
  },
};

export const BLOCK_COLORS: BlockColor[] = ['red', 'blue', 'green', 'yellow'];

export interface EnemyBaseStats {
  kind: EnemyKind;
  hp: number;
  coreDmg: number;
  shieldDmg: number;
  moveInterval: number;
  goldBounty: number;
}

export const ENEMY_BASE_STATS: Record<EnemyKind, EnemyBaseStats> = {
  spore: {
    kind: 'spore',
    hp: 3,
    coreDmg: 1,
    shieldDmg: 1,
    moveInterval: 2,
    goldBounty: 0,
  },
  thorn: {
    kind: 'thorn',
    hp: 10,
    coreDmg: 2,
    shieldDmg: 1,
    moveInterval: 3,
    goldBounty: 1,
  },
  hive: {
    kind: 'hive',
    hp: 14,
    coreDmg: 2,
    shieldDmg: 1,
    moveInterval: 4,
    goldBounty: 2,
  },
  husk: {
    kind: 'husk',
    hp: 7,
    coreDmg: 1,
    shieldDmg: 2,
    moveInterval: 2,
    goldBounty: 1,
  },
  wisp: {
    kind: 'wisp',
    hp: 4,
    coreDmg: 1,
    shieldDmg: 1,
    moveInterval: 2,
    goldBounty: 1,
  },
  warden: {
    kind: 'warden',
    hp: 6,
    coreDmg: 2,
    shieldDmg: 2,
    moveInterval: 3,
    goldBounty: 2,
  },
  boss: {
    kind: 'boss',
    hp: 40,
    coreDmg: 3,
    shieldDmg: 2,
    moveInterval: 3,
    goldBounty: 5,
  },
};

export const SHOP_REROLL_GOLD_COST = 3;
export const SHOP_ENERGY_BOOST_COST = 4;
export const SHOP_ENERGY_BOOST_AMOUNT = 2;

export function getShopCardPrice(
  category: 'relic' | 'unit_upgrade' | 'consumable' | 'block_mod',
  rarity: 'common' | 'rare' | 'epic'
): number {
  if (category === 'relic') {
    return rarity === 'epic' ? 10 : rarity === 'rare' ? 7 : 5;
  }
  if (category === 'unit_upgrade') {
    return rarity === 'epic' ? 9 : rarity === 'rare' ? 7 : 6;
  }
  if (category === 'consumable') {
    return rarity === 'epic' ? 7 : rarity === 'rare' ? 5 : 4;
  }
  return rarity === 'epic' ? 9 : rarity === 'rare' ? 7 : 5;
}

export const ALL_BOSS_IDS: BossId[] = [
  'blight_matriarch',
  'thorn_carapace',
  'plague_wind',
  'shield_breaker',
];

export const ALL_RELIC_IDS: RelicId[] = [
  'wall_anchor',
  'twin_resonance',
  'last_stand',
  'combo_shield',
  'midas_touch',
  'cross_bomb',
  'bastion_plate',
  'cobalt_prism',
  'solar_echo',
  'blight_samples',
  'siege_drills',
];

export const RARE_RELIC_IDS: RelicId[] = [
  'wall_anchor',
  'twin_resonance',
  'last_stand',
  'midas_touch',
  'cross_bomb',
  'cobalt_prism',
  'blight_samples',
  'siege_drills',
];

export const ALL_CONSUMABLE_IDS: ConsumableId[] = [
  'single_bomb',
  'core_repair',
  'reroll_hand',
  'extra_swap',
];

export const ALL_BLOCK_MOD_IDS: BlockModId[] = [
  'mod_flank_power',
  'mod_pulse_power',
  'mod_blast_power',
  'mod_ram_power',
  'mod_interest',
  'mod_enchant_craft',
];

export const CORE_SHOCKWAVE_BASE_CD = 6;
export const CAMPAIGN_FINAL_STAGE = 6;

export interface DifficultySpec {
  id: DifficultyId;
  hpMult: number;
  countMult: number;
  techCoreMult: number;
}

export const ALL_DIFFICULTIES: DifficultyId[] = ['standard', 'veteran', 'abyss'];

export const DIFFICULTY_SPECS: Record<DifficultyId, DifficultySpec> = {
  standard: { id: 'standard', hpMult: 1, countMult: 1, techCoreMult: 1 },
  veteran: { id: 'veteran', hpMult: 1.45, countMult: 1.25, techCoreMult: 1.3 },
  abyss: { id: 'abyss', hpMult: 1.65, countMult: 1.35, techCoreMult: 1.6 },
};

export interface MetaUpgradeSpec {
  id: MetaUpgradeId;
  maxLevel: number;
  costs: number[];
}

export const ALL_META_UPGRADES: MetaUpgradeId[] = [
  'core_plating',
  'starter_energy',
  'reserve_gold',
  'blueprint_mastery',
  'tactical_kit',
];

export const META_UPGRADE_SPECS: Record<MetaUpgradeId, MetaUpgradeSpec> = {
  core_plating: { id: 'core_plating', maxLevel: 3, costs: [4, 8, 14] },
  starter_energy: { id: 'starter_energy', maxLevel: 3, costs: [5, 10, 16] },
  reserve_gold: { id: 'reserve_gold', maxLevel: 3, costs: [4, 7, 12] },
  blueprint_mastery: { id: 'blueprint_mastery', maxLevel: 3, costs: [6, 12, 20] },
  tactical_kit: { id: 'tactical_kit', maxLevel: 3, costs: [5, 10, 18] },
};
