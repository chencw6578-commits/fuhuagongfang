import React, { useState } from 'react';
import { ArrowRight, Check, Coins, Film, RefreshCw, Zap } from 'lucide-react';
import {
  ALL_UNIT_TYPES,
  getShopCardPrice,
  SHOP_ENERGY_BOOST_AMOUNT,
  SHOP_ENERGY_BOOST_COST,
  SHOP_REROLL_GOLD_COST,
} from '../game/catalog';
import { MAX_CONSUMABLES, MAX_RELICS } from '../game/engine';
import {
  BLOCK_MOD_COPY,
  CONSUMABLE_COPY,
  ItemCopy,
  RELIC_COPY,
  t,
  UNIT_COPY,
} from '../game/i18n';
import {
  BlockModId,
  ConsumableId,
  Language,
  RelicId,
  RunState,
  ShopCard,
  UnitType,
} from '../game/types';
import { ItemIcon } from './ItemIcon';

interface ShopModalProps {
  run: RunState;
  stageGoldBonus: number;
  language: Language;
  onBuyCard: (card: ShopCard) => void;
  onBuyEnergyBoost: () => void;
  onTakeAllAd: () => void;
  onPaidReroll: () => void;
  onAdReroll: () => void;
  onProceedNext: () => void;
}

function getCardMeta(card: ShopCard, run: RunState): ItemCopy {
  if (card.category === 'relic') return RELIC_COPY[card.itemId as RelicId];
  if (card.category === 'consumable') return CONSUMABLE_COPY[card.itemId as ConsumableId];
  if (card.category === 'unit_upgrade') {
    const uid = card.itemId as UnitType;
    const uCopy = UNIT_COPY[uid];
    const curLv = run.unitLevels[uid] || 1;
    const nextLv = curLv + 1;

    let perkEn = `Permanent +1 Damage (total +${Math.max(1, nextLv - 2)}) to all deployed units of this class.`;
    let perkZh = `该兵种全场所有星级单位永久 +1 伤害（累计 +${Math.max(1, nextLv - 2)}）。`;
    if (nextLv === 2) {
      if (uid === 'pulse') {
        perkEn = 'Unlocks +1 Cross Laser Range across all stars!';
        perkZh = '解锁十字激光射程永久 +1 格！';
      } else if (uid === 'flank') {
        perkEn = 'Unlocks +1 Arc Fence Link Range across all stars!';
        perkZh = '解锁电弧哨兵连线距离永久 +1 格！';
      } else if (uid === 'ram') {
        perkEn = 'Unlocks +1 Hydraulic Ram Reach across all stars!';
        perkZh = '解锁重锤推土机冲击射程永久 +1 格！';
      } else if (uid === 'blast') {
        perkEn = 'Unlocks +2 Mortar Bombing Range across all stars!';
        perkZh = '解锁炼金迫击炮索敌射程永久 +2 格！';
      }
    }

    return {
      nameEn: `${uCopy.nameEn} Lv.${nextLv}`,
      nameZh: `${uCopy.nameZh} Lv.${nextLv}`,
      descEn: perkEn,
      descZh: perkZh,
      rarity: card.rarity,
    };
  }
  return BLOCK_MOD_COPY[card.itemId as BlockModId];
}

function getCategoryStyle(category: ShopCard['category']) {
  if (category === 'relic') {
    return {
      topStrip: 'bg-amber-400',
      iconBox: 'bg-amber-950/60 border-amber-500/60',
      kicker: 'text-amber-300',
    };
  }
  if (category === 'unit_upgrade') {
    return {
      topStrip: 'bg-emerald-400',
      iconBox: 'bg-emerald-950/60 border-emerald-500/60',
      kicker: 'text-emerald-300',
    };
  }
  if (category === 'consumable') {
    return {
      topStrip: 'bg-rose-400',
      iconBox: 'bg-rose-950/60 border-rose-500/60',
      kicker: 'text-rose-300',
    };
  }
  return {
    topStrip: 'bg-sky-400',
    iconBox: 'bg-sky-950/60 border-sky-500/60',
    kicker: 'text-sky-300',
  };
}

function getRarityFrame(rarity: ShopCard['rarity'], isPurchased: boolean) {
  if (isPurchased) {
    return 'bg-[#121923] border-emerald-500/60 opacity-75';
  }
  if (rarity === 'epic') {
    return 'bg-gradient-to-b from-[#1D2434] to-[#261D36] border-amber-500/60 hover:border-amber-400';
  }
  if (rarity === 'rare') {
    return 'bg-gradient-to-b from-[#1A2232] to-[#16273B] border-sky-500/55 hover:border-sky-400';
  }
  return 'bg-[#161E2C] border-slate-700 hover:border-slate-500';
}

export const ShopModal: React.FC<ShopModalProps> = ({
  run,
  stageGoldBonus,
  language,
  onBuyCard,
  onBuyEnergyBoost,
  onTakeAllAd,
  onPaidReroll,
  onAdReroll,
  onProceedNext,
}) => {
  const [hoveredRelic, setHoveredRelic] = useState<RelicId | null>(null);

  const canPaidReroll = run.coins >= SHOP_REROLL_GOLD_COST;
  const canAdReroll = !run.shopRerollUsedAd;
  const hasRemainingCards = run.shopOfferings.some((c) => !c.purchased);
  const currentSurge = run.nextStageBonusEnergy || 0;
  const canBuyEnergyBoost =
    run.coins >= SHOP_ENERGY_BOOST_COST && currentSurge < SHOP_ENERGY_BOOST_AMOUNT * 2;

  const activeModsList = (Object.entries(run.blockMods) as [BlockModId, number][]).filter(
    ([, count]) => count > 0
  );
  const leveledUnits = ALL_UNIT_TYPES.filter((id) => (run.unitLevels[id] || 1) > 1);

  const categoryLabel = (cat: ShopCard['category']) => {
    if (cat === 'relic') return t(language, 'Passive Relic', '被动遗物');
    if (cat === 'unit_upgrade') return t(language, 'Tower Blueprint', '炮塔蓝图');
    if (cat === 'consumable') return t(language, 'Tactical Item', '战地道具');
    return t(language, 'Workshop Mod', '工坊模组');
  };

  const rarityLabel = (rarity: ShopCard['rarity']) => {
    if (rarity === 'epic') return t(language, 'Epic', '史诗');
    if (rarity === 'rare') return t(language, 'Rare', '稀有');
    return t(language, 'Common', '普通');
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-3xl bg-[#111722] border border-slate-700 rounded-2xl p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] my-auto text-slate-100">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <div className="text-xs font-bold text-emerald-400 flex flex-wrap items-center gap-2">
                <span>
                  {run.boss
                    ? t(language, `Boss Stage ${run.stage} Cleared`, `第 ${run.stage} 关首领已击溃`)
                    : t(language, `Stage ${run.stage} Cleared`, `第 ${run.stage} 关防守成功`)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-amber-300">
                  +{stageGoldBonus} {t(language, 'Gold', '金币')} · {'★'.repeat(run.stageStars)}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-1">
                {t(language, 'Gold Supply Depot', '战备金币补给站')}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t(
                  language,
                  'Spend Gold to buy as many upgrades as you can afford, reroll stock, or save for interest.',
                  '用金币自由购买多项强化或刷新货架！余下金币也可保留触发战备利息。'
                )}
              </p>
            </div>

            <div className="flex items-center gap-3 text-sm shrink-0 px-3 py-1.5 rounded-xl bg-[#182030] border border-slate-700">
              <div className="flex items-center gap-1.5 font-mono-num font-extrabold text-amber-300">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>{run.coins}g</span>
              </div>
              <span aria-hidden="true" className="text-slate-600">|</span>
              <span className="text-xs text-slate-300 font-semibold font-mono-num">
                {t(language, 'Relics', '遗物')} {run.relics.length}/{MAX_RELICS} · {t(language, 'Items', '道具')} {run.consumables.length}/{MAX_CONSUMABLES}
              </span>
            </div>
          </div>

          {/* 4 Gold-Priced Offerings */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 mt-5">
            {run.shopOfferings.map((card) => {
              const meta = getCardMeta(card, run);
              const style = getCategoryStyle(card.category);
              const isPurchased = Boolean(card.purchased);
              const price = card.cost ?? getShopCardPrice(card.category, card.rarity);

              const isRelicBlocked =
                card.category === 'relic' &&
                (run.relics.length >= MAX_RELICS || run.relics.includes(card.itemId as RelicId));
              const isConsumableFull =
                card.category === 'consumable' && run.consumables.length >= MAX_CONSUMABLES;
              const slotBlocked = !isPurchased && (isRelicBlocked || isConsumableFull);
              const canAfford = run.coins >= price;
              const canBuy = !isPurchased && !slotBlocked && canAfford;

              return (
                <div
                  key={card.uid}
                  className={`relative overflow-hidden text-left rounded-xl p-4 pt-4.5 border transition-all duration-150 flex flex-col justify-between ${getRarityFrame(
                    card.rarity,
                    isPurchased
                  )}`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute top-0 inset-x-0 h-[4px] ${style.topStrip}`}
                  />

                  <div>
                    <div className="flex items-center justify-between text-xs mb-3">
                      <span className={`font-bold ${style.kicker}`}>
                        {categoryLabel(card.category)}
                      </span>
                      <span
                        className={
                          card.rarity === 'epic'
                            ? 'text-amber-300 font-bold'
                            : card.rarity === 'rare'
                            ? 'text-sky-300 font-bold'
                            : 'text-slate-400 font-semibold'
                        }
                      >
                        {rarityLabel(card.rarity)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 mb-2.5">
                      <div
                        className={`w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 ${style.iconBox}`}
                      >
                        <ItemIcon id={card.itemId} className="w-5 h-5" />
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-white leading-snug">
                        {t(language, meta.nameEn, meta.nameZh)}
                      </h3>
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed">
                      {t(language, meta.descEn, meta.descZh)}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800/80">
                    {isPurchased ? (
                      <div className="w-full py-2 px-3 rounded-lg bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>{t(language, 'Purchased', '已购入')}</span>
                      </div>
                    ) : slotBlocked ? (
                      <div className="w-full py-2 px-3 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 text-xs font-bold text-center">
                        {t(language, 'Slots Full', '栏位已满')}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={() => onBuyCard(card)}
                        className="w-full py-2 px-3 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 disabled:border disabled:border-slate-700 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span className="font-mono-num">{price}g</span>
                        <span>· {t(language, 'Buy', '购买')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Prep Energy Surge Strip */}
          <div className="mt-3.5 px-3.5 py-2.5 rounded-xl bg-[#142235] border border-cyan-500/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-cyan-950 border border-cyan-500/60 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4 text-cyan-300" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-cyan-200">
                  {t(
                    language,
                    `Next Stage Prep Surge (+${SHOP_ENERGY_BOOST_AMOUNT}⚡)`,
                    `下关开局增援充能 (+${SHOP_ENERGY_BOOST_AMOUNT}⚡)`
                  )}
                  {currentSurge > 0 && (
                    <span className="ml-2 font-mono-num text-emerald-300">
                      [{t(language, `Active +${currentSurge}⚡`, `已储备 +${currentSurge}⚡`)}]
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  {t(
                    language,
                    'Start Stage ' + (run.stage + 1) + ' Wave 1 with extra deployment Energy (up to 2×).',
                    `第 ${run.stage + 1} 关首波额外获得部署能量（每局商店最多购入 2 次）。`
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!canBuyEnergyBoost}
              onClick={onBuyEnergyBoost}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5" />
              <span className="font-mono-num">{SHOP_ENERGY_BOOST_COST}g</span>
              <span>
                ·{' '}
                {currentSurge >= SHOP_ENERGY_BOOST_AMOUNT * 2
                  ? t(language, 'Maxed', '已满')
                  : t(language, `Buy +${SHOP_ENERGY_BOOST_AMOUNT}⚡`, `购买 +${SHOP_ENERGY_BOOST_AMOUNT}⚡`)}
              </span>
            </button>
          </div>

          {/* Current Loadout Tray */}
          <div className="mt-3.5 px-3 py-2.5 rounded-xl bg-[#161E2C] border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-300 font-bold">
                {t(language, 'Current Build:', '当前构筑：')}
              </span>

              <div className="flex items-center gap-1.5">
                {Array.from({ length: MAX_RELICS }).map((_, idx) => {
                  const relicId = run.relics[idx];
                  if (!relicId) {
                    return (
                      <div
                        key={`empty_${idx}`}
                        className="w-7 h-7 rounded-md border border-dashed border-slate-700 bg-slate-900/60 flex items-center justify-center"
                      >
                        <span aria-hidden="true" className="w-1.5 h-1.5 rotate-45 rounded-[1px] bg-slate-700" />
                      </div>
                    );
                  }
                  const copy = RELIC_COPY[relicId];
                  const isOpen = hoveredRelic === relicId;
                  return (
                    <div
                      key={relicId}
                      className="relative"
                      onMouseEnter={() => setHoveredRelic(relicId)}
                      onMouseLeave={() => setHoveredRelic((prev) => (prev === relicId ? null : prev))}
                    >
                      <button
                        type="button"
                        onClick={() => setHoveredRelic((prev) => (prev === relicId ? null : relicId))}
                        className="w-7 h-7 rounded-md border border-slate-600 bg-slate-800 hover:border-slate-400 flex items-center justify-center transition-colors cursor-pointer"
                        aria-label={t(language, copy.nameEn, copy.nameZh)}
                      >
                        <ItemIcon id={relicId} className="w-4 h-4" />
                      </button>
                      {isOpen && (
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-52 p-2.5 rounded-xl bg-slate-900 border border-slate-600 shadow-2xl pointer-events-none">
                          <div className="font-bold text-white text-xs">
                            {t(language, copy.nameEn, copy.nameZh)}
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                            {t(language, copy.descEn, copy.descZh)}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {run.consumables.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <div className="flex items-center gap-1.5 text-slate-200">
                    {run.consumables.map((itemId, idx) => (
                      <span
                        key={`${itemId}_${idx}`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-semibold"
                        title={t(language, CONSUMABLE_COPY[itemId].descEn, CONSUMABLE_COPY[itemId].descZh)}
                      >
                        <ItemIcon id={itemId} className="w-3.5 h-3.5" />
                        <span className="text-[11px]">
                          {t(language, CONSUMABLE_COPY[itemId].nameEn, CONSUMABLE_COPY[itemId].nameZh)}
                        </span>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            {(leveledUnits.length > 0 || activeModsList.length > 0) && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-300 font-semibold font-mono-num text-[11px]">
                {leveledUnits.map((uid) => (
                  <span key={uid} className="text-emerald-300 font-bold">
                    {t(language, UNIT_COPY[uid].shortEn, UNIT_COPY[uid].shortZh)} Lv.{run.unitLevels[uid]}
                  </span>
                ))}
                {activeModsList.map(([modId, stacks]) => (
                  <span key={modId}>
                    {t(language, BLOCK_MOD_COPY[modId].nameEn, BLOCK_MOD_COPY[modId].nameZh)} ×{stacks}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Action Row */}
          <div className="mt-4 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canPaidReroll}
                onClick={onPaidReroll}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-sky-400" />
                <span>
                  {t(language, `Reroll (${SHOP_REROLL_GOLD_COST}g)`, `刷新 (${SHOP_REROLL_GOLD_COST}金币)`)}
                </span>
              </button>

              <button
                type="button"
                disabled={!canAdReroll}
                onClick={onAdReroll}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-emerald-500/70 bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Film className="w-4 h-4 text-white" />
                <span>{t(language, 'Free Reroll (Ad)', '看广告免费刷新')}</span>
              </button>

              <button
                type="button"
                disabled={run.shopTakeAllUsed || !hasRemainingCards}
                onClick={onTakeAllAd}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-amber-400/70 bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>{t(language, 'Take Remaining (Ad)', '看广告全收')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onProceedNext}
              className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-extrabold bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t(language, `Deploy Stage ${run.stage + 1}`, `进军第 ${run.stage + 1} 关`)}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
