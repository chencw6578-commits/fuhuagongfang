import React from 'react';
import {
  ArrowRight,
  Bomb,
  Coins,
  Crosshair,
  Flame,
  Grid2x2,
  HeartPulse,
  Percent,
  Plus,
  Shield,
  ShieldAlert,
  Snowflake,
  Sparkles,
  SquareDashedBottom,
  Users,
  Zap,
} from 'lucide-react';
import { BlockModId, ConsumableId, RelicId, UnitType } from '../game/types';

interface ItemIconProps {
  id: RelicId | ConsumableId | BlockModId | UnitType;
  className?: string;
}

export const ItemIcon: React.FC<ItemIconProps> = ({ id, className = 'w-5 h-5' }) => {
  switch (id) {
    case 'flank':
      return <Crosshair className={`${className} text-emerald-400`} />;
    case 'pulse':
      return <Plus className={`${className} text-sky-400 stroke-[3]`} />;
    case 'ram':
      return <ArrowRight className={`${className} text-amber-400 stroke-[3]`} />;
    case 'blast':
      return <Flame className={`${className} text-rose-400`} />;
    case 'wall_anchor':
      return <SquareDashedBottom className={`${className} text-emerald-400`} />;
    case 'twin_resonance':
      return <Zap className={`${className} text-violet-400`} />;
    case 'last_stand':
      return <ShieldAlert className={`${className} text-rose-400`} />;
    case 'combo_shield':
      return <Shield className={`${className} text-emerald-400`} />;
    case 'midas_touch':
      return <Coins className={`${className} text-amber-400`} />;
    case 'cross_bomb':
      return <Crosshair className={`${className} text-rose-400`} />;
    case 'bastion_plate':
      return <Shield className={`${className} text-sky-400`} />;
    case 'cobalt_prism':
      return <Sparkles className={`${className} text-blue-400`} />;
    case 'solar_echo':
      return <ArrowRight className={`${className} text-amber-400 stroke-[2.5]`} />;
    case 'blight_samples':
      return <Zap className={`${className} text-cyan-400`} />;
    case 'siege_drills':
      return <Bomb className={`${className} text-amber-400`} />;
    case 'extra_swap':
      return <Snowflake className={`${className} text-sky-400`} />;
    case 'single_bomb':
      return <Bomb className={`${className} text-rose-400`} />;
    case 'reroll_hand':
      return <Zap className={`${className} text-cyan-400`} />;
    case 'core_repair':
      return <HeartPulse className={`${className} text-emerald-400`} />;
    case 'mod_flank_power':
      return <Crosshair className={`${className} text-emerald-400`} />;
    case 'mod_pulse_power':
      return <Plus className={`${className} text-blue-400 stroke-[3]`} />;
    case 'mod_blast_power':
      return <Flame className={`${className} text-rose-400`} />;
    case 'mod_ram_power':
      return <ArrowRight className={`${className} text-amber-400 stroke-[3]`} />;
    case 'mod_interest':
      return <Percent className={`${className} text-amber-400`} />;
    case 'mod_enchant_craft':
      return <Users className={`${className} text-violet-400`} />;
    default:
      return <Grid2x2 className={className} />;
  }
};
