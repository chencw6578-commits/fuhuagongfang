export type Language = 'en' | 'zh';

export type BlockColor = 'red' | 'blue' | 'green' | 'yellow';

export type TerrainType =
  | 'power_pad'
  | 'gold_vein'
  | 'repair'
  | 'barrier'
  | 'volatile_barrel'
  | 'overclock_rune';

export type UnitType = 'flank' | 'pulse' | 'ram' | 'blast';

export type Direction = 'up' | 'right' | 'down' | 'left';

export type EnemyKind = 'spore' | 'thorn' | 'hive' | 'husk' | 'wisp' | 'warden' | 'boss';

export type BossId =
  | 'blight_matriarch'
  | 'thorn_carapace'
  | 'plague_wind'
  | 'shield_breaker';

export type DifficultyId = 'standard' | 'veteran' | 'abyss';

export type MetaUpgradeId =
  | 'core_plating'
  | 'starter_energy'
  | 'reserve_gold'
  | 'blueprint_mastery'
  | 'tactical_kit';

export interface BossState {
  id: BossId;
}

export interface Coord {
  r: number;
  c: number;
}

export interface UnitInstance {
  id: string;
  unitType: UnitType;
  star: 1 | 2 | 3;
  direction: Direction;
  shieldHp: number;
  maxShield: number;
  offline: boolean; // Knocked offline when shield hits 0 during a wave; auto-repairs at wave clear
  cooldown: number; // Beats until next shot (for slower heavy towers like Ram/Blast)
  lastFiredBeat?: number;
  overclocked?: boolean;
  damageDealt?: number;
  kills?: number;
}

export interface EnemyInstance {
  id: string;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  coreDmg: number;
  shieldDmg: number;
  moveInterval: number; // Moves every N beats
  moveCounter: number;
  stunnedBeats: number;
  slowedBeats?: number;
  spawnedFrom?: Coord;
  bossId?: BossId;
  shield?: number;
  maxShield?: number;
  spawnTimer?: number; // For Hive / Boss spawners
  abilityCounter?: number; // Boss signature skill beat counter
  enraged?: boolean; // Boss 50% HP phase trigger
}

export interface Cell {
  id: string;
  faction: 'unit' | 'enemy' | 'rock' | 'rift';
  unit?: UnitInstance;
  enemy?: EnemyInstance;
  riftIndex?: number;
}

export type Board = (Cell | null)[][];
export type TerrainGrid = (TerrainType | null)[][];

export interface DraftCard {
  uid: string;
  unitType: UnitType;
  star: 1 | 2 | 3;
  cost: number;
  direction: Direction;
  purchased: boolean;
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
  cost?: number;
  purchased?: boolean;
}

export type GamePhase = 'TITLE' | 'PLAYING' | 'SHOP' | 'GAME_OVER';
export type WavePhase = 'PREP' | 'BATTLE' | 'WAVE_CLEAR' | 'STAGE_CLEAR';

export interface QueuedSpawn {
  kind: EnemyKind;
  riftCoord: Coord;
  delayBeats: number;
  hp: number;
  coreDmg: number;
  shieldDmg: number;
  moveInterval: number;
  shield?: number;
  bossId?: BossId;
}

export interface WaveState {
  index: number; // 1-based within current stage
  total: number;
  phase: WavePhase;
  energy: number;
  maxEnergy: number;
  rerollCost: number;
  freeRerolls: number;
  beat: number;
  spawnQueue: QueuedSpawn[];
  enemiesKilled: number;
  totalEnemiesInWave: number;
  freezeBeats: number;
  orbitalCounter: number;
  coreSkillCooldown: number;
  killsSinceEnergy: number;
  priorityTargetId?: string | null;
  // Consecutive beats where a queued enemy could not be placed (P0 softlock guard)
  spawnFailBeats: number;
  // Consecutive beats with zero wave progress (anti-softlock watchdog)
  stallBeats: number;
}

export interface CoreState {
  r: number;
  c: number;
  hp: number;
  maxHp: number;
}

export interface CombatBeamFx {
  from: Coord;
  to: Coord;
  color: string;
  kind: 'pulse' | 'flank' | 'mortar' | 'orbital' | 'core_hit' | 'boss_skill';
  star?: 1 | 2 | 3;
  hits?: Coord[];
}

export interface CombatExplosionFx {
  center: Coord;
  radius: number;
  color: string;
  kind?: 'mortar' | 'orbital' | 'bomb' | 'barrel' | 'shockwave';
}

export interface CombatFloatFx {
  coord: Coord;
  text: string;
  color: string;
}

export interface CombatPushFx {
  from: Coord;
  to: Coord;
  unitCoord: Coord;
  isCrush: boolean;
}

export interface BeatOutcome {
  nextState: RunState;
  beams: CombatBeamFx[];
  explosions: CombatExplosionFx[];
  pushes: CombatPushFx[];
  floats: CombatFloatFx[];
  killedCoords: Coord[];
  coreDamaged: number;
  waveCleared: boolean;
  stageCleared: boolean;
  gameOver: boolean;
}

export interface RunState {
  phase: GamePhase;
  board: Board;
  terrain: TerrainGrid;
  core: CoreState;
  draft: DraftCard[];
  stage: number;
  boss: BossState | null;
  wave: WaveState;
  coins: number;
  totalKills: number;
  totalScore: number;
  damageByType: Record<UnitType, number>;
  relics: RelicId[];
  consumables: ConsumableId[];
  blockMods: Record<BlockModId, number>;
  unitLevels: Record<UnitType, number>;
  bonusMaxEnergy: number;
  reviveUsed: boolean;
  stageStars: 0 | 1 | 2 | 3;
  coreDamagedThisStage: number;
  shopOfferings: ShopCard[];
  shopRerollUsedPaid: boolean;
  shopRerollUsedAd: boolean;
  shopTakeAllUsed: boolean;
  nextStageBonusEnergy?: number;
  gameOverReason: 'core_breached' | 'campaign_victory' | null;
  difficulty: DifficultyId;
  endlessMode: boolean;
  victoryPromptPending: boolean;
  metaShockwaveCdReduction: number;
  metaShieldBonus?: number;
  /** Index of the onboarding step the player is on (-1 = finished). */
  tutorialStep: number;
}

export interface PersistentStats {
  bestScore: number;
  bestStage: number;
  bestEndlessStage: number;
  runsPlayed: number;
  victories: number;
  techCores: number;
  metaUpgrades: Record<MetaUpgradeId, number>;
  muted: boolean;
  language: Language;
}
