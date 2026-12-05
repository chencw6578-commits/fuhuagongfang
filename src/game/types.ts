export type Language = 'en' | 'zh';

export type BlockColor = 'red' | 'blue' | 'green' | 'yellow';

export type TerrainType = 'mult_x2' | 'gold_vein' | 'repair' | 'barrier';

export type TileEnchantment = 'bomb' | 'prism' | 'gilded' | 'glass';

export type UnitType = 'flank' | 'pulse' | 'ram' | 'blast';

export type Direction = 'up' | 'right' | 'down' | 'left';

export type BlightKind = 'spore' | 'hive' | 'thorn' | 'rift' | 'husk';

export type Faction = 'unit' | 'blight' | 'rock';

export type BossId =
  | 'blight_matriarch'
  | 'thorn_carapace'
  | 'plague_wind'
  | 'shield_breaker';

export interface BossState {
  id: BossId;
}

export interface Cell {
  id: string;
  faction: Faction;
  color: BlockColor;
  // Friendly tactical unit fields
  unitType?: UnitType;
  shieldHp?: number;
  maxShield?: number;
  direction?: Direction;
  enchant?: TileEnchantment;
  // Elite rank from merging two same-type units (max 3): +1 maxShield per rank
  rank?: number;
  // Enemy Blight fields
  blightKind?: BlightKind;
  hp?: number;
  maxHp?: number;
}

export type Board = (Cell | null)[][];
export type TerrainGrid = (TerrainType | null)[][];

export interface Coord {
  r: number;
  c: number;
}

export interface HandTile {
  uid: string;
  unitType: UnitType;
  color: BlockColor;
  direction: Direction;
  enchant?: TileEnchantment;
  placed: boolean;
}

export type RelicId =
  | 'wall_anchor'
  | 'twin_resonance'
  | 'last_stand'
  | 'combo_shield'
  | 'midas_touch'
  | 'cross_bomb'
  | 'bastion_plate'
  | 'cobalt_prism'
  | 'solar_echo'
  | 'blight_samples'
  | 'siege_drills';

export type ConsumableId = 'extra_swap' | 'single_bomb' | 'reroll_hand' | 'core_repair';

export type BlockModId =
  | 'mod_flank_power'
  | 'mod_pulse_power'
  | 'mod_blast_power'
  | 'mod_ram_power'
  | 'mod_interest'
  | 'mod_enchant_craft';

export type ShopCategory = 'relic' | 'unit_upgrade' | 'consumable' | 'block_mod';

export interface ShopCard {
  uid: string;
  category: ShopCategory;
  itemId: RelicId | UnitType | ConsumableId | BlockModId;
  rarity: 'common' | 'rare' | 'epic';
}

export type GamePhase = 'TITLE' | 'PLAYING' | 'SHOP' | 'GAME_OVER';

export interface ScoreStep {
  id: string;
  labelEn: string;
  labelZh: string;
  valueText: string;
  runningBase: number;
  runningMult: number;
  accentColor: string;
  relicId?: RelicId;
  unitType?: UnitType;
  isFinal?: boolean;
}

export interface FloatingCallout {
  id: string;
  xPct: number;
  yPct: number;
  baseText: string;
  multText?: string;
  subText?: string;
  accentColor: string;
}

export interface ClearFeedback {
  purgedCoords: Coord[];
  damagedCoords: Coord[];
  purgedColors: Record<string, BlockColor>;
  triggeredRelics: RelicId[];
  unitType: UnitType | 'swap';
  baseScore: number;
  multiplier: number;
  totalPoints: number;
  goldEarned: number;
  purgedCount: number;
  hivesDestroyed: number;
  wallCrushCount: number;
  fullPurgeTriggered: boolean;
  crossBombCoords: Coord[];
  enchantBombCoords: Coord[];
  scoreSteps: ScoreStep[];
}

export interface ClearPreviewEvaluation {
  targetCoords: Coord[];
  killCoords: Coord[];
  damageCoords: Coord[];
  pushArrowCoords: Coord[];
  willTriggerRelics: RelicId[];
  willTriggerEnchants: TileEnchantment[];
  estimatedBase: number;
  estimatedMult: number;
  estimatedPoints: number;
  estimatedGold: number;
  willTriggerBoostTile: boolean;
  willTriggerGoldVein: boolean;
  wallCrushCount: number;
}

export interface TurnEndSummary {
  infectedCoords: Coord[];
  blockedCoords: Coord[];
  gravityShifted: boolean;
  overloadTriggered: boolean;
  blightCountAfter: number;
  // Core Beacon: damage dealt this tick, and friendly units converted into blight
  coreDamage?: number;
  convertedCoords?: Coord[];
  // Blight that crawled one step toward the Core (stage 4+ behavior)
  movedCoords?: Coord[];
  // Garrison auto-actions
  garrisonKills?: number;
  garrisonHits?: number;
  garrisonScore?: number;
}

// ==========================================================================
// WAVE DEFENSE MODEL
// ==========================================================================

export type WavePhase = 'DEPLOY' | 'WAVE_CLEAR' | 'STAGE_CLEAR';

export interface DeployBudget {
  energy: number;
  maxEnergy: number;
  carryoverCap: number;
}

// A single deterministic enemy action, shown to the player before combat.
export interface EnemyIntent {
  id: string;
  origin: Coord;
  target: Coord;
  kind: 'advance' | 'strike_unit' | 'strike_core' | 'spawn' | 'boss';
  dmg?: number;
}

export interface WaveState {
  index: number; // 1-based
  total: number;
  phase: WavePhase;
  budget: DeployBudget;
  intents: EnemyIntent[];
  kills: number;
  coreDamage: number;
  // How many times the wave has surged after the player ran dry.
  surgeCount: number;
  // Enemy action ticks elapsed this wave (drives staggered energy production).
  tickCount: number;
}

// One frame of the assault resolution, for sequential UI playback.
export interface AssaultEvent {
  kind: 'advance' | 'strike_unit' | 'strike_core' | 'spawn';
  from: Coord;
  to: Coord;
  dmg?: number;
  killedUnit?: boolean;
}

export interface AssaultResult {
  nextState: RunState;
  events: AssaultEvent[];
  coreDamage: number;
  waveCleared: boolean;
  stageCleared: boolean;
  surged: boolean;
  // Energy generated by the power grid this tick (core + units).
  energyProduced: number;
}

export interface CoreState {
  r: number;
  c: number;
  hp: number;
  maxHp: number;
}

export interface RunState {
  phase: GamePhase;
  board: Board;
  terrain: TerrainGrid;
  core: CoreState;
  // Persistent unit templates (4 unit types). Not consumed — energy gates deployment.
  loadout: HandTile[];
  swapsRemaining: number;
  stage: number;
  boss: BossState | null;
  wave: WaveState;
  // War merit — no longer a pass gate; converts to gold / star rating.
  stageScore: number;
  totalScore: number;
  coins: number;
  combo: number;
  purgedThisTurn: boolean;
  relics: RelicId[];
  consumables: ConsumableId[];
  blockMods: Record<BlockModId, number>;
  unitLevels: Record<UnitType, number>;
  comboShieldUsedThisStage: boolean;
  purgeCounter: number;
  stageArcMult: number;
  // Growth relics: run-long permanent counters (never reset between stages)
  crushesThisRun: number;
  growthBaseBonus: number;
  reviveUsed: boolean;
  stageStars: 0 | 1 | 2 | 3;
  shopOfferings: ShopCard[];
  shopRerollUsedPaid: boolean;
  shopRerollUsedAd: boolean;
  shopTakeAllUsed: boolean;
  gameOverReason: 'blight_overload' | 'core_breached' | null;
}

export interface PersistentStats {
  bestScore: number;
  bestStage: number;
  runsPlayed: number;
  muted: boolean;
  language: Language;
}
