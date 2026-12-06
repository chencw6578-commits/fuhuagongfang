import {
  BlockColor,
  BlockModId,
  BossId,
  ConsumableId,
  DifficultyId,
  EnemyKind,
  Language,
  MetaUpgradeId,
  RelicId,
  TerrainType,
  UnitType,
} from './types';

export const COLOR_THEMES: Record<
  BlockColor,
  {
    fill: string;
    highlight: string;
    deep: string;
    shadow: string;
    glow: string;
    labelEn: string;
    labelZh: string;
    tagEn: string;
    tagZh: string;
  }
> = {
  red: {
    fill: '#FF5E45',
    highlight: '#FFA594',
    deep: '#E03922',
    shadow: '#992011',
    glow: 'rgba(255, 94, 69, 0.45)',
    labelEn: 'Blast Mortar',
    labelZh: '炼金迫击炮',
    tagEn: 'Auto 3×3 Shells',
    tagZh: '自动九宫轰炸',
  },
  blue: {
    fill: '#34A8EE',
    highlight: '#8ED6FF',
    deep: '#1984CA',
    shadow: '#0D568C',
    glow: 'rgba(52, 168, 238, 0.45)',
    labelEn: 'Pulse Tower',
    labelZh: '震荡脉冲塔',
    tagEn: 'Auto + Cross Laser',
    tagZh: '自动十字激光',
  },
  green: {
    fill: '#48C437',
    highlight: '#93E876',
    deep: '#2EA11F',
    shadow: '#1B6B11',
    glow: 'rgba(72, 196, 55, 0.45)',
    labelEn: 'Flank Sentinel',
    labelZh: '电弧哨兵',
    tagEn: 'Links Arc Fences',
    tagZh: '连线高压电网',
  },
  yellow: {
    fill: '#FFB61E',
    highlight: '#FFE27A',
    deep: '#EB8808',
    shadow: '#A35800',
    glow: 'rgba(255, 182, 30, 0.48)',
    labelEn: 'Ram Titan',
    labelZh: '重锤推土机',
    tagEn: 'Shoves & Crushes',
    tagZh: '自动击退撞墙',
  },
};

export interface ItemCopy {
  nameEn: string;
  nameZh: string;
  descEn: string;
  descZh: string;
  rarity: 'common' | 'rare' | 'epic';
}

export const UNIT_COPY: Record<
  UnitType,
  { nameEn: string; nameZh: string; shortEn: string; shortZh: string; descEn: string; descZh: string }
> = {
  flank: {
    nameEn: 'Flank Sentinel',
    nameZh: '电弧哨兵',
    shortEn: 'Arc Fence',
    shortZh: '电弧哨兵',
    descEn: 'Auto-links with other Sentinels along rows, columns, or diagonals to project live electric fences that fry every enemy on the beam!',
    descZh: '自动与横竖斜方向的同伴拉起高压电网！所有穿行或停留在线上的敌人每拍都会受到持续电击伤害。',
  },
  pulse: {
    nameEn: 'Pulse Tower',
    nameZh: '震荡脉冲塔',
    shortEn: 'Pulse',
    shortZh: '脉冲塔',
    descEn: 'Fires piercing + Cross laser beams every combat beat. Merges to ★3 to unlock an 8-way Starburst!',
    descZh: '每拍自动向十字方向发射穿透激光！合成至 ★3 时进化为八向全覆盖星爆激光。',
  },
  ram: {
    nameEn: 'Ram Titan',
    nameZh: '重锤推土机',
    shortEn: 'Ram',
    shortZh: '推土机',
    descEn: 'Heavy armored vanguard (5 Shield). Every 2 beats fires a directional shockwave that shoves enemies back and deals +2 Wall Crush DMG!',
    descZh: '高护盾前排重装（5点护盾）。每 2 拍向朝向发射液压冲击波，将敌人整排击退并触发 +2 撞墙碾压伤害！',
  },
  blast: {
    nameEn: 'Blast Mortar',
    nameZh: '炼金迫击炮',
    shortEn: 'Mortar',
    shortZh: '迫击炮',
    descEn: 'Auto-targets the densest enemy cluster every 2 beats with a 3×3 alchemical shell. Adjacent Pulse Towers boost shell DMG by +1!',
    descZh: '每 2 拍自动锁定敌群最密集区域轰炸 3×3 九宫格。相邻有脉冲塔供能时，炮弹伤害额外 +1！',
  },
};

export const ENEMY_COPY: Record<
  EnemyKind,
  { nameEn: string; nameZh: string; descEn: string; descZh: string }
> = {
  spore: {
    nameEn: 'Swarm Spore',
    nameZh: '奔袭孢子',
    descEn: 'Agile swarmer. Advances 1 tile every 2 beats toward the Core.',
    descZh: '敏捷先锋单位，每 2 拍稳定向核心推进 1 格。',
  },
  thorn: {
    nameEn: 'Armored Thorn',
    nameZh: '重甲荆棘',
    descEn: 'High-HP armored walker. Deals 2 DMG if it reaches the Core.',
    descZh: '高血量重甲单位，移动较慢但撞击核心会造成 2 点伤害。',
  },
  hive: {
    nameEn: 'Blight Hive',
    nameZh: '母巢载体',
    descEn: 'Slow mobile spawner that births fresh Spores every 3 beats until slain.',
    descZh: '移动缓慢的活体母巢，存活期间每 3 拍会向周围孵化新的孢子。',
  },
  husk: {
    nameEn: 'Breaker Husk',
    nameZh: '破盾蚀兽',
    descEn: 'Fast unit-hunter that deals 2 Shield DMG to towers blocking its path.',
    descZh: '专门破坏防线的高机动单位，每次撞击友军造成 2 点破盾伤害。',
  },
  wisp: {
    nameEn: 'Void Wisp',
    nameZh: '虚空飞蝇',
    descEn: 'Aerial flanker that phases straight over rocks & mire slow tiles along air routes.',
    descZh: '飞行奇袭单位！无视减速泥沼，并可直接飞越黑曜石岩壁抄近道切入。',
  },
  warden: {
    nameEn: 'Aegis Beetle',
    nameZh: '圣盾甲虫',
    descEn: 'Protected by an Energy Shell: shrugs off heavy single hits (1 DMG) until rapid Pulse/Arc fire strips its shield!',
    descZh: '身披能量圣盾！单发重击（重锤/迫击炮）仅削弱 1 盾，需用脉冲激光或电弧高频破盾。',
  },
  boss: {
    nameEn: 'Siege Boss',
    nameZh: '深渊首领',
    descEn: 'Massive threat arriving on final waves of Boss stages. Strikes Core for 3 DMG!',
    descZh: '首领波次降临的巨型威胁，撞击核心造成 3 点重创，需集中火力拦截。',
  },
};

export const BOSS_COPY: Record<
  BossId,
  { nameEn: string; nameZh: string; descEn: string; descZh: string }
> = {
  blight_matriarch: {
    nameEn: 'Blight Matriarch',
    nameZh: '腐化女皇',
    descEn: 'Spawns Spores every 3 beats and unleashes a 2-Spore Swarm Eruption at 50% HP.',
    descZh: '每 3 拍孵化奔袭孢子，生命值首次降至 50% 以下时立即爆发召唤 2 只孢子。',
  },
  thorn_carapace: {
    nameEn: 'Iron Carapace',
    nameZh: '铁壁甲壳',
    descEn: 'Armored Shell reduces light laser/arc hits by 1 DMG (min 1); weak to Blast Mortars & Ram Crushes.',
    descZh: '重甲减伤外壳使常规激光/电弧伤害 -1（最低 1 点），极惧迫击炮轰炸与重锤撞墙！',
  },
  plague_wind: {
    nameEn: 'Storm Herald',
    nameZh: '狂风先驱',
    descEn: 'Accelerates vanguard allies and fires a Gale Pulse every 4 beats, draining nearby unit Shields.',
    descZh: '催动前排敌军加速，且每 4 拍释放狂风脉冲震伤附近友军护盾。',
  },
  shield_breaker: {
    nameEn: 'Acid Siege',
    nameZh: '蚀盾酸潮',
    descEn: 'Allies deal +1 Shield DMG, and Boss splashes Acid onto the nearest active tower every 3 beats.',
    descZh: '全军破盾伤害 +1，且首领每 3 拍向最近炮塔喷吐强酸腐蚀 2 点护盾。',
  },
};

export const RELIC_COPY: Record<RelicId, ItemCopy> = {
  wall_anchor: {
    nameEn: 'Wall Anchor',
    nameZh: '边界锚点',
    descEn: 'Flank Sentinels also project electric arc fences directly to board edges & rocks whenever enemies stand in line!',
    descZh: '电弧哨兵无需同伴，只要与棋盘边界或岩壁之间有敌人，即可直接拉起单向电网！',
    rarity: 'epic',
  },
  twin_resonance: {
    nameEn: 'Arc Overdrive',
    nameZh: '过载共振',
    descEn: 'Whenever a tower hits 3+ enemies in a single attack, deal +1 bonus shock DMG to every hit target!',
    descZh: '任意单位单次攻击命中 ≥ 3 名敌人时，对所有命中目标追加 +1 点震荡伤害！',
    rarity: 'rare',
  },
  last_stand: {
    nameEn: 'Last Stand',
    nameZh: '背水一战',
    descEn: 'While Core HP is at or below 50%, all towers deal +1 bonus DMG on every attack!',
    descZh: '当核心生命值 ≤ 50% 时，全场所有防御单位攻击伤害 +1！',
    rarity: 'epic',
  },
  combo_shield: {
    nameEn: 'Rapid Reboot',
    nameZh: '急速电容',
    descEn: 'All units deploy with +2 Max Shield, and knocked-offline units reboot after 2 combat beats!',
    descZh: '全体单位护盾上限 +2；护盾归零离线后，只需 2 拍即可在波次内自动重启！',
    rarity: 'common',
  },
  midas_touch: {
    nameEn: 'Bounty Hunter',
    nameZh: '赏金猎手',
    descEn: 'Eliminating Armored Thorns, Hives, Husks, or Bosses grants +1 extra Gold (+3g for Bosses).',
    descZh: '击杀重甲、母巢、破盾兽额外掉落 +1 金币，击杀首领额外 +3 金币。',
    rarity: 'rare',
  },
  cross_bomb: {
    nameEn: 'Orbital Laser',
    nameZh: '轨道炮支援',
    descEn: 'Every 3rd combat beat fires an automatic 3×3 Orbital Strike (2 DMG) on the densest enemy cluster!',
    descZh: '战斗中每第 3 拍自动发射一次 3×3 轨道炮打击，对密集敌群造成 2 点轰炸伤害！',
    rarity: 'epic',
  },
  bastion_plate: {
    nameEn: 'Bastion Plating',
    nameZh: '反伤壁垒',
    descEn: 'All units gain +2 Max Shield and reflect 1 DMG back to any enemy that strikes them!',
    descZh: '全体友军护盾上限 +2，且敌人撞击护盾时会受到 1 点荆棘反伤！',
    rarity: 'common',
  },
  cobalt_prism: {
    nameEn: 'Armor Piercer',
    nameZh: '破甲棱镜',
    descEn: 'Pulse Towers and Blast Mortars deal +1 bonus DMG against Armored Thorns, Hives, and Bosses.',
    descZh: '脉冲塔与炼金迫击炮对重甲荆棘、母巢与首领造成的伤害 +1。',
    rarity: 'rare',
  },
  solar_echo: {
    nameEn: 'Hydraulic Surge',
    nameZh: '液压增压',
    descEn: 'Ram Titans reach +2 cells farther and deal +2 bonus Wall Crush DMG!',
    descZh: '重锤推土机冲击射程 +2 格，且触发撞墙碾压时的额外伤害再 +2！',
    rarity: 'common',
  },
  blight_samples: {
    nameEn: 'Salvage Reactor',
    nameZh: '战地反应堆',
    descEn: 'Every 12 enemies slain permanently increases your wave starting Energy by +1 ⚡ for the rest of the run.',
    descZh: '每累计击杀 12 名敌人，本局之后每波的初始指挥能量永久 +1 ⚡！',
    rarity: 'rare',
  },
  siege_drills: {
    nameEn: 'Seismic Spikes',
    nameZh: '震荡地刺',
    descEn: 'Enemies shoved into a wall or obstacle by a Ram Titan are Stunned for 1 combat beat!',
    descZh: '被重锤推土机撞墙碾压的敌人会被震晕，停滞 1 拍无法前进！',
    rarity: 'rare',
  },
};

export const CONSUMABLE_COPY: Record<ConsumableId, ItemCopy> = {
  single_bomb: {
    nameEn: 'Orbital Shell',
    nameZh: '定点轨道弹',
    descEn: 'Use anytime (Prep or Battle) to blast any 3×3 area for 4 DMG!',
    descZh: '布防或战斗中随时点击棋盘任意格，对 3×3 范围造成 4 点毁灭伤害！',
    rarity: 'rare',
  },
  core_repair: {
    nameEn: 'Core Repair Kit',
    nameZh: '核心维修包',
    descEn: 'Immediately restore 5 HP to your Core Beacon.',
    descZh: '立即为核心信标恢复 5 点生命值。',
    rarity: 'rare',
  },
  reroll_hand: {
    nameEn: 'Energy Battery',
    nameZh: '备用能量电池',
    descEn: 'Instantly gain +4 ⚡ Energy this wave to buy & merge more towers!',
    descZh: '立即为当前波次补充 +4 ⚡ 指挥能量，可用于招募和合成更多炮塔！',
    rarity: 'common',
  },
  extra_swap: {
    nameEn: 'EMP Pulse',
    nameZh: '电磁脉冲冻结',
    descEn: 'Freeze all enemies on the battlefield for 2 combat beats while your towers keep firing!',
    descZh: '使全图所有敌军瘫痪冻结 2 拍，期间我方炮塔照常持续开火！',
    rarity: 'rare',
  },
};

export const BLOCK_MOD_COPY: Record<BlockModId, ItemCopy> = {
  mod_flank_power: {
    nameEn: 'High-Voltage Arc',
    nameZh: '高压电弧线圈',
    descEn: 'Flank Sentinel electric fences deal +1 bonus DMG on every zap (stacks).',
    descZh: '电弧哨兵电网伤害永久 +1（可叠加）。',
    rarity: 'common',
  },
  mod_pulse_power: {
    nameEn: 'Focused Lens',
    nameZh: '聚能激光透镜',
    descEn: 'Pulse Tower cross lasers gain +1 range (stacks).',
    descZh: '脉冲塔激光射程永久 +1 格（可叠加）。',
    rarity: 'common',
  },
  mod_blast_power: {
    nameEn: 'Volatile Payload',
    nameZh: '高爆炼金弹头',
    descEn: 'Blast Mortar shells deal +1 bonus splash DMG (stacks).',
    descZh: '炼金迫击炮轰炸伤害永久 +1（可叠加）。',
    rarity: 'common',
  },
  mod_ram_power: {
    nameEn: 'Heavy Piston',
    nameZh: '重型液压撞角',
    descEn: 'Ram Titan shockwaves deal +1 DMG and +1 Wall Crush DMG (stacks).',
    descZh: '重锤推土机冲击与撞墙碾压伤害永久 +1（可叠加）。',
    rarity: 'common',
  },
  mod_interest: {
    nameEn: 'War Dividend',
    nameZh: '战备利息',
    descEn: 'Earn +1 Gold per 5 Gold held at Stage Clear (max +5 per stack).',
    descZh: '每关结算时，每持有 5 金币额外获得 +1 利息金币。',
    rarity: 'rare',
  },
  mod_enchant_craft: {
    nameEn: 'Veteran Recruitment',
    nameZh: '精锐征召令',
    descEn: 'Significantly increases the chance of rolling pre-merged ★2 units in your Draft Tray!',
    descZh: '大幅提高战斗底部招募栏直接刷出 ★2 精锐单位的概率！',
    rarity: 'rare',
  },
};

export const SYNERGY_COPY = {
  pulse_blast: {
    nameEn: 'Overcharged Mortar',
    nameZh: '充能炮座',
    descEn: 'Pulse adjacent to Blast: Blast deals +1 DMG; Mortar hits Concuss enemies (+1 move delay & +1 Pulse DMG taken).',
    descZh: '脉冲塔邻接迫击炮：炮弹伤害 +1；被轰炸的敌人陷入震荡减速，并额外承受脉冲激光 +1 伤害。',
  },
  flank_pulse: {
    nameEn: 'Arc Conduit',
    nameZh: '导流增程',
    descEn: 'Flank adjacent to Pulse: Pulse gains +1 Range, and Pulse kills trigger a 1-DMG arc to an adjacent foe.',
    descZh: '电弧哨兵邻接脉冲塔：脉冲塔射程 +1 格，且脉冲击杀目标时会向邻格敌军溅射 1 点电弧伤害。',
  },
  ram_flank: {
    nameEn: 'Magnetic Rail Smash',
    nameZh: '磁轨导爆',
    descEn: 'Ram shoves foes onto an active Flank fence (or slams near Flank): triggers +2 lightning DMG & 1-beat Stun.',
    descZh: '重锤将敌人推入电弧电网或在哨兵附近撞墙，触发 +2 感电爆伤并眩晕 1 拍。',
  },
  ram_bastion: {
    nameEn: 'Bastion Formation',
    nameZh: '盾阵共鸣',
    descEn: 'Ram backed by adjacent Pulse/Blast gains +2 Max Shield and reflects 1 DMG back on shield contact.',
    descZh: '重锤邻接脉冲塔或迫击炮布阵：自身护盾上限 +2，且受击时反伤进攻者 1 点伤害。',
  },
};

export const TERRAIN_COPY: Record<
  TerrainType,
  { nameEn: string; nameZh: string; descEn: string; descZh: string }
> = {
  power_pad: {
    nameEn: 'Overdrive Pad',
    nameZh: '增幅地砖',
    descEn: 'Any friendly tower deployed here gains +1 DMG on all attacks.',
    descZh: '部署在此格的炮塔全攻击伤害 +1。',
  },
  gold_vein: {
    nameEn: 'Gold Vein',
    nameZh: '矿脉金砖',
    descEn: 'Holding a tower here yields +2 bonus Gold at the end of every wave.',
    descZh: '每波结束时若格上驻守有炮塔，额外获得 +2 金币。',
  },
  repair: {
    nameEn: 'Repair Beacon',
    nameZh: '维修站砖',
    descEn: 'Holding a tower here restores +1 Core HP at the end of every wave.',
    descZh: '每波结束时若格上驻守有炮塔，为核心回复 +1 生命值。',
  },
  barrier: {
    nameEn: 'Mire Field',
    nameZh: '阻滞泥沼',
    descEn: 'Slows marching enemies crossing this tile (+1 beat move delay).',
    descZh: '敌军经过此格时会陷入减速，移动间隔 +1 拍。',
  },
  volatile_barrel: {
    nameEn: 'Volatile Fuel Barrel',
    nameZh: '高爆燃料桶',
    descEn: 'Detonates when stepped on or hit by attacks/bombs, blasting a 3×3 area for 4 DMG & 1-beat Stun!',
    descZh: '敌军踩踏或遭到炮火/炸弹波及即刻引爆！对 3×3 范围造成 4 点爆炸伤害并眩晕 1 拍。',
  },
  overclock_rune: {
    nameEn: 'Chrono Rune',
    nameZh: '超频符文阵',
    descEn: 'Towers deployed here gain +1 Max Shield and recharge 1 beat faster on heavy cooldowns!',
    descZh: '部署在此格的炮塔护盾上限 +1，且重型武器装填冷却减少 1 拍！',
  },
};

export const DIFFICULTY_COPY: Record<
  DifficultyId,
  { nameEn: string; nameZh: string; descEn: string; descZh: string; rewardTagEn: string; rewardTagZh: string }
> = {
  standard: {
    nameEn: 'Standard',
    nameZh: '标准防线',
    descEn: 'Balanced enemy HP & wave density. Ideal for tactical experimentation.',
    descZh: '标准敌军强度与兵力规模，适合体验多样阵容搭配。',
    rewardTagEn: '1.0× Tech Cores',
    rewardTagZh: '1.0× 科技核心收益',
  },
  veteran: {
    nameEn: 'Veteran',
    nameZh: '铁血精锐',
    descEn: 'Enemies have +25% HP and +15% larger waves.',
    descZh: '敌军生命值 +25%，每波兵力规模提升 15%。',
    rewardTagEn: '1.3× Tech Cores',
    rewardTagZh: '1.3× 科技核心收益',
  },
  abyss: {
    nameEn: 'Abyss',
    nameZh: '深渊挑战',
    descEn: 'Enemies have +50% HP and +30% relentless swarms.',
    descZh: '敌军生命值 +50%，波次兵力提升 30%，极限压迫感。',
    rewardTagEn: '1.6× Tech Cores',
    rewardTagZh: '1.6× 科技核心收益',
  },
};

export const META_UPGRADE_COPY: Record<
  MetaUpgradeId,
  { nameEn: string; nameZh: string; descEn: string; descZh: string }
> = {
  core_plating: {
    nameEn: 'Core Plating',
    nameZh: '核心装甲镀层',
    descEn: '+2 Starting Core Max HP per level (up to +6 HP).',
    descZh: '每级永久提升核心初始最大生命 +2（满级 +6 HP）。',
  },
  starter_energy: {
    nameEn: 'Capacitor Bank',
    nameZh: '指挥储能矩阵',
    descEn: '+1 Wave Starting & Max Energy per level (up to +3 ⚡).',
    descZh: '每级使每波初始与上限能量永久 +1 ⚡（满级 +3 ⚡）。',
  },
  reserve_gold: {
    nameEn: 'War Treasury',
    nameZh: '战前军备基金',
    descEn: '+3 Starting Gold per level when starting a run (up to +9g).',
    descZh: '每级开局自带初始金币 +3（满级 +9 金币）。',
  },
  blueprint_mastery: {
    nameEn: 'Blueprint Mastery',
    nameZh: '炮塔蓝图精研',
    descEn: 'Lv.1: ★2/★3 towers +1 Shield; Lv.2: Pulse & Flank start Lv.2; Lv.3: All 4 towers start Lv.2!',
    descZh: '1级: ★2/★3 单位护盾+1；2级: 电弧/脉冲开局 Lv.2；3级: 全兵种开局 Lv.2！',
  },
  tactical_kit: {
    nameEn: 'Tactical Kit',
    nameZh: '战地特种补给',
    descEn: 'Lv.1: Start with an Orbital Shell; Lv.2: Core Shockwave CD -1 beat; Lv.3: Also start with EMP Freeze!',
    descZh: '1级: 开局赠送定点轨道弹；2级: 核心震荡波冷却 -1 拍；3级: 额外赠送电磁脉冲！',
  },
};

export function t(lang: Language, en: string, zh: string): string {
  return lang === 'zh' ? zh : en;
}
