import React from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bomb,
  Coins,
  Crosshair,
  Flame,
  Grid2x2,
  Percent,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  SquareDashedBottom,
  Wand2,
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
      return <Crosshair className={`${className} text-emerald-600`} />;
    case 'pulse':
      return <Plus className={`${className} text-sky-600 stroke-[3]`} />;
    case 'ram':
      return <ArrowRight className={`${className} text-amber-600 stroke-[3]`} />;
    case 'blast':
      return <Flame className={`${className} text-rose-600`} />;
    case 'wall_anchor':
      return <SquareDashedBottom className={`${className} text-emerald-600`} />;
    case 'twin_resonance':
      return <Zap className={`${className} text-violet-600`} />;
    case 'last_stand':
      return <ShieldAlert className={`${className} text-rose-600`} />;
    case 'combo_shield':
      return <Shield className={`${className} text-emerald-600`} />;
    case 'midas_touch':
      return <Coins className={`${className} text-amber-600`} />;
    case 'cross_bomb':
      return <Crosshair className={`${className} text-rose-600`} />;
    case 'bastion_plate':
      return <Shield className={`${className} text-sky-600`} />;
    case 'cobalt_prism':
      return <Sparkles className={`${className} text-blue-600`} />;
    case 'solar_echo':
      return <ArrowRight className={`${className} text-amber-600 stroke-[2.5]`} />;
    case 'blight_samples':
      return <Sparkles className={`${className} text-emerald-600`} />;
    case 'siege_drills':
      return <Bomb className={`${className} text-amber-600`} />;
    case 'extra_swap':
      return <ArrowLeftRight className={`${className} text-sky-600`} />;
    case 'single_bomb':
      return <Bomb className={`${className} text-rose-600`} />;
    case 'reroll_hand':
      return <RefreshCw className={`${className} text-emerald-600`} />;
    case 'mod_flank_power':
      return <Crosshair className={`${className} text-emerald-600`} />;
    case 'mod_pulse_power':
      return <Plus className={`${className} text-blue-600 stroke-[3]`} />;
    case 'mod_blast_power':
      return <Flame className={`${className} text-rose-600`} />;
    case 'mod_ram_power':
      return <ArrowRight className={`${className} text-amber-600 stroke-[3]`} />;
    case 'mod_interest':
      return <Percent className={`${className} text-amber-600`} />;
    case 'mod_enchant_craft':
      return <Wand2 className={`${className} text-violet-600`} />;
    default:
      return <Grid2x2 className={className} />;
  }
};
