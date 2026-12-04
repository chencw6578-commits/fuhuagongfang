import React, { useState } from 'react';
import { ArrowRight, Check, Coins, Film, RefreshCw } from 'lucide-react';
import { ALL_UNIT_TYPES } from '../game/catalog';
import { getUnitStats, MAX_CONSUMABLES, MAX_RELICS } from '../game/engine';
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
  onPickCard: (card: ShopCard) => void;
  onTakeAllAd: () => void;
  onPaidReroll: () => void;
  onAdReroll: () => void;
  onSkipShop: () => void;
}

function getCardMeta(card: ShopCard, run: RunState): ItemCopy {
  if (card.category === 'relic') return RELIC_COPY[card.itemId as RelicId];
  if (card.category === 'consumable') return CONSUMABLE_COPY[card.itemId as ConsumableId];
  if (card.category === 'unit_upgrade') {
    const uid = card.itemId as UnitType;
    const uCopy = UNIT_COPY[uid];
    const curLv = run.unitLevels[uid] || 1;
    const curStats = getUnitStats(uid, curLv);
    const nextStats = getUnitStats(uid, curLv + 1);
    const extraPerkEn =
      uid === 'pulse' && curLv + 1 === 2
        ? ' Unlocks Range 2 Cross!'
        : nextStats.dmg > curStats.dmg
        ? ` DMG ${curStats.dmg}→${nextStats.dmg}!`
        : '';
    const extraPerkZh =
      uid === 'pulse' && curLv + 1 === 2
        ? ' 解锁2格超远十字！'
        : nextStats.dmg > curStats.dmg
        ? ` 伤害 ${curStats.dmg}→${nextStats.dmg}！`
        : '';

    return {
      nameEn: `${uCopy.nameEn} Lv.${curLv + 1}`,
      nameZh: `${uCopy.nameZh} Lv.${curLv + 1}`,
      descEn: `Kill Base ${curStats.baseScorePerKill}→${nextStats.baseScorePerKill}, Mult +${curStats.multAdd}×→+${nextStats.multAdd}×.${extraPerkEn}`,
      descZh: `击杀基础分 ${curStats.baseScorePerKill}→${nextStats.baseScorePerKill}，倍率 +${curStats.multAdd}×→+${nextStats.multAdd}×。${extraPerkZh}`,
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

function getRarityFrame(rarity: ShopCard['rarity'], isSelected: boolean) {
  if (isSelected) {
    return 'bg-[#1D283A] border-sky-400 ring-2 ring-sky-400/50 -translate-y-0.5 shadow-[0_14px_28px_rgba(14,165,233,0.2)]';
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
  onPickCard,
  onTakeAllAd,
  onPaidReroll,
  onAdReroll,
  onSkipShop,
}) => {
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [hoveredRelic, setHoveredRelic] = useState<RelicId | null>(null);

  const rerollCost = 3;
  const canPaidReroll = !run.shopRerollUsedPaid && run.coins >= rerollCost;
  const canAdReroll = !run.shopRerollUsedAd;

  const activeModsList = (Object.entries(run.blockMods) as [BlockModId, number][]).filter(
    ([, count]) => count > 0
  );
  const leveledUnits = ALL_UNIT_TYPES.filter((id) => (run.unitLevels[id] || 1) > 1);

  const categoryLabel = (cat: ShopCard['category']) => {
    if (cat === 'relic') return t(language, 'Passive Relic', '被动遗物');
    if (cat === 'unit_upgrade') return t(language, 'Unit Blueprint', '兵种蓝图');
    if (cat === 'consumable') return t(language, 'Consumable', '战术道具');
    return t(language, 'Craft Upgrade', '工坊强化');
  };

  const rarityLabel = (rarity: ShopCard['rarity']) => {
    if (rarity === 'epic') return t(language, 'Epic', '史诗');
    if (rarity === 'rare') return t(language, 'Rare', '稀有');
    return t(language, 'Common', '普通');
  };

  const handleConfirmSingle = () => {
    const picked = run.shopOfferings.find((c) => c.uid === selectedUid);
    if (picked) onPickCard(picked);
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-3xl bg-[#111722] border border-slate-700 rounded-2xl p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] my-auto text-slate-100">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <div className="text-xs font-bold text-emerald-400 flex flex-wrap items-center gap-2">
                <span>
                  {run.boss
                    ? t(language, `Boss Wave ${run.stage} Repelled`, `第 ${run.stage} 波首领已击退`)
                    : t(language, `Wave ${run.stage} Survived`, `第 ${run.stage} 波守卫成功`)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-amber-300">
                  +{stageGoldBonus} {t(language, 'Gold Earned', '金币奖励')}
                  {run.boss ? t(language, ' (incl. +6g Bounty)', '（含 +6g 首领赏金）') : ''}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-1">
                {t(language, 'Choose Your Reinforcement', '选择你的战备强化')}
              </h2>
            </div>

            <div className="flex items-center gap-3 text-sm shrink-0 px-3 py-1.5 rounded-xl bg-[#182030] border border-slate-700">
              <div className="flex items-center gap-1.5 font-mono-num font-extrabold text-amber-300">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>{run.coins}</span>
              </div>
              <span aria-hidden="true" className="text-slate-600">|</span>
              <span className="text-xs text-slate-300 font-semibold font-mono-num">
                {t(language, 'Relics', '遗物')} {run.relics.length}/{MAX_RELICS} · {t(language, 'Items', '道具')} {run.consumables.length}/{MAX_CONSUMABLES}
              </span>
            </div>
          </div>

          {/* 3 Collectible Upgrade Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-5">
            {run.shopOfferings.map((card) => {
              const meta = getCardMeta(card, run);
              const style = getCategoryStyle(card.category);
              const isSelected = selectedUid === card.uid;

              const isRelicFull =
                card.category === 'relic' && run.relics.length >= MAX_RELICS;
              const isConsumableFull =
                card.category === 'consumable' && run.consumables.length >= MAX_CONSUMABLES;

              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => setSelectedUid(card.uid)}
                  className={`group relative overflow-hidden text-left rounded-xl p-4 pt-4.5 border transition-all duration-150 flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${getRarityFrame(
                    card.rarity,
                    isSelected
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
                      <span className="flex items-center gap-1.5">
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
                        {isSelected && <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />}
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

                  {(isRelicFull || isConsumableFull) && (
                    <p className="mt-3 text-xs font-bold text-amber-300">
                      {t(
                        language,
                        'Slots full — converts to bonus Gold',
                        '栏位已满 — 自动转化为金币奖励'
                      )}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Current Loadout Comparison Tray */}
          <div className="mt-4 px-3 py-2.5 rounded-xl bg-[#161E2C] border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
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
                <span>{t(language, `Reroll (${rerollCost}g)`, `刷新 (${rerollCost}金币)`)}</span>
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
                disabled={run.shopTakeAllUsed}
                onClick={onTakeAllAd}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-amber-400/70 bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>{t(language, 'Take All 3 (Ad)', '看广告我全都要')}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onSkipShop}
                className="px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t(language, 'Skip', '跳过')}
              </button>
              <button
                type="button"
                disabled={!selectedUid}
                onClick={handleConfirmSingle}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-sky-500 text-slate-950 hover:bg-sky-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t(language, 'Claim & Next Wave', '领取并迎战下波')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
