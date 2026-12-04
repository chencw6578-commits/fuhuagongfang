import { BlockColor, BlockModId, BossId, ConsumableId, RelicId, TileEnchantment, UnitType } from './types';

export interface UnitSpec {
  id: UnitType;
  color: BlockColor;
  baseScorePerKill: number;
  multAdd: number;
  basePerLevel: number;
  multPerLevel: number;
  baseDmg: number;
  baseShield: number;
  rarity: 'common' | 'rare' | 'epic';
}

export const ALL_UNIT_TYPES: UnitType[] = ['flank', 'pulse', 'ram', 'blast'];

export const UNIT_SPECS: Record<UnitType, UnitSpec> = {
  flank: {
    id: 'flank',
    color: 'green',
    baseScorePerKill: 115,
    multAdd: 0.6,
    basePerLevel: 50,
    multPerLevel: 0.3,
    baseDmg: 2,
    baseShield: 2,
    rarity: 'common',
  },
  pulse: {
    id: 'pulse',
    color: 'blue',
    baseScorePerKill: 100,
    multAdd: 0.5,
    basePerLevel: 45,
    multPerLevel: 0.25,
    baseDmg: 1,
    baseShield: 2,
    rarity: 'common',
  },
  ram: {
    id: 'ram',
    color: 'yellow',
    baseScorePerKill: 125,
    multAdd: 0.7,
    basePerLevel: 55,
    multPerLevel: 0.35,
    baseDmg: 1,
    baseShield: 2,
    rarity: 'rare',
  },
  blast: {
    id: 'blast',
    color: 'red',
    baseScorePerKill: 95,
    multAdd: 0.5,
    basePerLevel: 45,
    multPerLevel: 0.25,
    baseDmg: 2,
    baseShield: 0,
    rarity: 'rare',
  },
};

export const BLOCK_COLORS: BlockColor[] = ['red', 'blue', 'green', 'yellow'];

// Energy cost per deployment. Telemetry: 6 energy ≈ 3 two-cost units per wave.
export const UNIT_ENERGY_COST: Record<UnitType, number> = {
  flank: 2,
  pulse: 2,
  ram: 3,
  blast: 2,
};

export const ALL_ENCHANTMENTS: TileEnchantment[] = ['bomb', 'gilded', 'glass', 'prism'];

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
  'extra_swap',
  'single_bomb',
  'reroll_hand',
  'core_repair',
];

export const ALL_BLOCK_MOD_IDS: BlockModId[] = [
  'mod_flank_power',
  'mod_pulse_power',
  'mod_blast_power',
  'mod_ram_power',
  'mod_interest',
  'mod_enchant_craft',
];
