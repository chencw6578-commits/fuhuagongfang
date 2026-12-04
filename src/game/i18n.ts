import { BlockColor, BlockModId, BossId, ConsumableId, Language, RelicId, TileEnchantment, UnitType } from './types';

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
    labelEn: 'Blast Charge',
    labelZh: '炼金爆破',
    tagEn: '3×3 AoE · 2 DMG',
    tagZh: '九宫爆破 2伤',
  },
  blue: {
    fill: '#34A8EE',
    highlight: '#8ED6FF',
    deep: '#1984CA',
    shadow: '#0D568C',
    glow: 'rgba(52, 168, 238, 0.45)',
    labelEn: 'Pulse Tower',
    labelZh: '震荡脉冲塔',
    tagEn: '+ Cross · Anchor',
    tagZh: '十字打击 · 驻场',
  },
  green: {
    fill: '#48C437',
    highlight: '#93E876',
    deep: '#2EA11F',
    shadow: '#1B6B11',
    glow: 'rgba(72, 196, 55, 0.45)',
    labelEn: 'Flank Sentinel',
    labelZh: '夹击哨兵',
    tagEn: '8-Way Pincer · 2 DMG',
    tagZh: '八向夹击 2伤',
  },
  yellow: {
    fill: '#FFB61E',
    highlight: '#FFE27A',
    deep: '#EB8808',
    shadow: '#A35800',
    glow: 'rgba(255, 182, 30, 0.48)',
    labelEn: 'Ram Titan',
    labelZh: '重锤推土机',
    tagEn: 'Shove & Wall Crush',
    tagZh: '推动撞墙 2伤',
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
    nameZh: '夹击哨兵',
    shortEn: 'Pincer',
    shortZh: '夹击',
    descEn: 'Stays on board (2 Shield). Traps continuous Blight lines between itself & another unit across all 8 directions for 2 DMG!',
    descZh: '驻场阻挡蔓延（2点护盾）。沿横竖斜8方向与友军夹住连续腐化格，对整串敌人造成2点净化伤害！',
  },
  pulse: {
    nameEn: 'Pulse Tower',
    nameZh: '震荡脉冲塔',
    shortEn: 'Cross',
    shortZh: '十字',
    descEn: 'Stays on board (2 Shield). Fires a + Cross shockwave on landing (Lv.2+ reaches 2 cells, Lv.4+ deals 2 DMG).',
    descZh: '驻场阻挡蔓延（2点护盾）。落地释放十字脉冲打击（2级起射程延至2格，4级起伤害升至2点）。',
  },
  ram: {
    nameEn: 'Ram Titan',
    nameZh: '重锤推土机',
    shortEn: 'Shove',
    shortZh: '冲撞',
    descEn: 'Tap/press R to rotate. Shoves up to 3 tiles forward (1 DMG) and crushes Blight against walls or units for 2 DMG!',
    descZh: '点击选中或按 R 旋转方向。向前推挤至多3格（1伤），将腐化撞上边界墙或其他方块可触发2点碾压！',
  },
  blast: {
    nameEn: 'Blast Charge',
    nameZh: '炼金爆破弹',
    shortEn: '3×3',
    shortZh: '3×3炸',
    descEn: 'Detonates immediately in a 3×3 radius for 2 DMG to all Blight without harming your friendly units.',
    descZh: '落地即刻引爆九宫格3×3区域，对范围内全部腐化造成2点伤害（不伤友军）。',
  },
};

export const ENCHANT_COPY: Record<
  TileEnchantment,
  { nameEn: string; nameZh: string; shortEn: string; shortZh: string; descEn: string; descZh: string }
> = {
  bomb: {
    nameEn: 'Chain Bomb',
    nameZh: '爆破附魔',
    shortEn: 'Blast',
    shortZh: '爆破',
    descEn: 'Triggers an extra 3×3 blast (+150 Base) when this unit purges Blight.',
    descZh: '该单位清除腐化时额外引爆一次 3×3 连锁爆破（+150 基础分）。',
  },
  gilded: {
    nameEn: 'Gilded Core',
    nameZh: '镀金附魔',
    shortEn: '+Gold',
    shortZh: '+金币',
    descEn: 'Grants +1 Gold per purged Blight (min +2g on purge) and +80 Base Score.',
    descZh: '每净化 1 格腐化额外 +1 金币（触发即保底 +2g），并 +80 基础分。',
  },
  glass: {
    nameEn: 'Crystal Lens',
    nameZh: '水晶附魔',
    shortEn: '×1.5',
    shortZh: '×1.5',
    descEn: 'Multiplies total action Multiplier by ×1.5 and adds +120 Base Score.',
    descZh: '本次行动总倍率 ×1.5，并额外提供 +120 基础分。',
  },
  prism: {
    nameEn: 'Overdrive Prism',
    nameZh: '超载棱镜',
    shortEn: '+1DMG',
    shortZh: '+1伤',
    descEn: 'Deals +1 Bonus DMG to all hit Blight and adds +1.0× Multiplier.',
    descZh: '本次攻击伤害全额 +1，同时倍率直接 +1.0×。',
  },
};

export const BOSS_COPY: Record<
  BossId,
  { nameEn: string; nameZh: string; descEn: string; descZh: string }
> = {
  blight_matriarch: {
    nameEn: 'Blight Matriarch',
    nameZh: '腐化女皇',
    descEn: 'Starts with two 3-HP Blight Hives and erupts +2 extra spores every wave.',
    descZh: '开局镇守两座 3 血母巢，且每波结束时额外喷发 +2 个孢子。',
  },
  thorn_carapace: {
    nameEn: 'Thorn Swarm',
    nameZh: '荆棘甲壳群',
    descEn: 'Spawns armored 2-HP Thorn Blight barriers across the frontline.',
    descZh: '战场前线生成大批 2 血重甲荆棘腐化，普通单段脉冲无法一击秒杀。',
  },
  plague_wind: {
    nameEn: 'Plague Gale',
    nameZh: '瘟疫狂风',
    descEn: 'During each assault, all units and Blight slide 1 row down before acting.',
    descZh: '每波交战时，全场单位与腐化都会先整体向下吹移 1 格再行动。',
  },
  shield_breaker: {
    nameEn: 'Acid Fog',
    nameZh: '蚀盾酸雾',
    descEn: 'During the assault, Blight deals 2 Shield DMG to adjacent friendly units instead of 1.',
    descZh: '交战时，腐化对相邻友军造成 2 点破盾伤害（直接击穿常规护盾）。',
  },
};

export const RELIC_COPY: Record<RelicId, ItemCopy> = {
  wall_anchor: {
    nameEn: 'Wall Anchor',
    nameZh: '边界锚点',
    descEn: 'Flank Sentinels can pincer Blight directly against any board edge wall!',
    descZh: '夹击哨兵可直接借用 7×7 棋盘四周边墙作为另一端锚点完成夹击！',
    rarity: 'epic',
  },
  twin_resonance: {
    nameEn: 'Multi-Purge',
    nameZh: '连杀共振',
    descEn: 'Purging ≥ 3 Blight tiles in one move grants +350 Base Score and ×1.5 Mult.',
    descZh: '单步行动净化 ≥ 3 格腐化时，额外 +350 基础分且总倍率 ×1.5。',
    rarity: 'rare',
  },
  last_stand: {
    nameEn: 'Last Stand',
    nameZh: '背水一战',
    descEn: 'When Blight reaches ≥ 18 cells (Danger Zone), purging deployments multiply their score by ×2.',
    descZh: '当棋盘腐化数 ≥ 18 格（危机警戒线）时，有击杀的部署行动净化得分直接 ×2！',
    rarity: 'epic',
  },
  combo_shield: {
    nameEn: 'Combo Shield',
    nameZh: '连击保险',
    descEn: 'Protects your Combo from 1 kill-less assault wave every Stage.',
    descZh: '每关允许 1 个“未造成击杀”的交战波次而不中断连击。',
    rarity: 'common',
  },
  midas_touch: {
    nameEn: 'Bounty Hunter',
    nameZh: '赏金猎手',
    descEn: 'Destroying a Blight Hive or Armored Thorn immediately grants +2 Gold.',
    descZh: '每次消灭「腐化母巢」或「荆棘甲壳」立即额外赏金 +2 金币。',
    rarity: 'rare',
  },
  cross_bomb: {
    nameEn: 'Orbital Strike',
    nameZh: '轨道炮打击',
    descEn: 'Every 3rd purge blasts the center 3×3 zone for 2 DMG.',
    descZh: '每第 3 次成功净化时，自动轰炸棋盘中心 3×3 区域（2 点伤害）。',
    rarity: 'epic',
  },
  bastion_plate: {
    nameEn: 'Bastion Plating',
    nameZh: '重装壁垒',
    descEn: 'Friendly units deploy with +1 Max Shield (3 HP) and block hits for +80 Base.',
    descZh: '友方驻场单位入场额外 +1 护盾（3点耐久），稳固防线阻挡蔓延。',
    rarity: 'common',
  },
  cobalt_prism: {
    nameEn: 'Arc Amplifier',
    nameZh: '脉冲增幅仪',
    descEn: 'Every Blight purged by Pulse Tower or Blast Charge adds +0.15× Mult for the rest of this Stage.',
    descZh: '震荡塔或爆破弹每净化 1 格腐化，本关剩余波次永久 +0.15× 倍率。',
    rarity: 'rare',
  },
  solar_echo: {
    nameEn: 'Ram Momentum',
    nameZh: '冲锋号角',
    descEn: 'Ram Titan shoves up to 5 cells & adds +250 Base + 0.5× Mult on Wall Crushes.',
    descZh: '重锤推土机推动射程增至 5 格，触发撞墙碾压时额外 +250 基础分与 +0.5× 倍率。',
    rarity: 'common',
  },
  blight_samples: {
    nameEn: 'Blight Samples',
    nameZh: '净化样本',
    descEn: 'Every 10 purge deployments permanently grants +15 Base Score for the rest of the run (stacks forever).',
    descZh: '每累计 10 次净化行动，本局剩余时间永久 +15 基础分（可无限叠加）。',
    rarity: 'rare',
  },
  siege_drills: {
    nameEn: 'Siege Drills',
    nameZh: '围城钻机',
    descEn: 'Every Wall Crush permanently grants +8 Base Score for the rest of the run (stacks forever).',
    descZh: '每次撞墙碾压，本局剩余时间永久 +8 基础分（可无限叠加）。',
    rarity: 'rare',
  },
};

export const CONSUMABLE_COPY: Record<ConsumableId, ItemCopy> = {
  extra_swap: {
    nameEn: 'Tactical Shift',
    nameZh: '战术换位卡',
    descEn: 'Gain +2 Swap charges for this wave to reposition units or Blight on the board.',
    descZh: '本波立即额外获得 +2 次棋盘相邻换位次数（可调动友军或腐化）。',
    rarity: 'common',
  },
  single_bomb: {
    nameEn: 'Orbital Shell',
    nameZh: '定点轨道弹',
    descEn: 'Target any 3×3 zone on the 7×7 grid to deal 3 DMG to all Blight.',
    descZh: '点击棋盘任意格轰炸 3×3 区域，对所有腐化造成 3 点毁灭伤害！',
    rarity: 'rare',
  },
  reroll_hand: {
    nameEn: 'Energy Surge',
    nameZh: '能量灌注',
    descEn: 'Instantly gain +3 Energy to deploy extra units this wave.',
    descZh: '立即回复 +3 能量，用于本波额外部署。',
    rarity: 'common',
  },
  core_repair: {
    nameEn: 'Core Repair Kit',
    nameZh: '核心维修包',
    descEn: 'Restore 4 HP to the Core Beacon immediately. A lifeline when the line is breaking.',
    descZh: '立即为核心信标恢复 4 点生命。防线告急时的救命稻草。',
    rarity: 'rare',
  },
};

export const BLOCK_MOD_COPY: Record<BlockModId, ItemCopy> = {
  mod_flank_power: {
    nameEn: 'Sentinel Edge',
    nameZh: '哨兵锋刃',
    descEn: 'Flank Sentinel purges permanently grant +35 Base Score per kill.',
    descZh: '夹击哨兵每次击杀额外 +35 基础分（可叠加）。',
    rarity: 'common',
  },
  mod_pulse_power: {
    nameEn: 'Arc Capacitor',
    nameZh: '脉冲电容',
    descEn: 'Pulse Tower purges permanently grant +35 Base Score per kill.',
    descZh: '震荡脉冲塔每次击杀额外 +35 基础分（可叠加）。',
    rarity: 'common',
  },
  mod_blast_power: {
    nameEn: 'Volatile Powder',
    nameZh: '高爆火药',
    descEn: 'Blast Charge purges permanently grant +35 Base Score per kill.',
    descZh: '炼金爆破弹每次击杀额外 +35 基础分（可叠加）。',
    rarity: 'common',
  },
  mod_ram_power: {
    nameEn: 'Heavy Bumper',
    nameZh: '重型撞角',
    descEn: 'Ram Titan purges permanently grant +35 Base Score per kill.',
    descZh: '重锤推土机每次击杀额外 +35 基础分（可叠加）。',
    rarity: 'common',
  },
  mod_interest: {
    nameEn: 'War Dividend',
    nameZh: '战备利息',
    descEn: 'Earn +1 Gold per 5 Gold held at Stage Clear (max +5/stack).',
    descZh: '每次过关按每持有 5 金币额外获得 +1 利息金币。',
    rarity: 'rare',
  },
  mod_enchant_craft: {
    nameEn: 'Enchant Forge',
    nameZh: '附魔工坊',
    descEn: 'Significantly boosts Bomb, Gilded, Crystal & Overdrive odds on deployed units.',
    descZh: '永久大幅提升部署兵种附带爆破、镀金、水晶与超载附魔的概率。',
    rarity: 'rare',
  },
};

export function t(lang: Language, en: string, zh: string): string {
  return lang === 'zh' ? zh : en;
}
