import React, { useEffect, useState } from 'react';
import {
  Award,
  Bomb,
  Cpu,
  Crown,
  Film,
  Flame,
  Infinity as InfinityIcon,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import {
  ALL_BOSS_IDS,
  ALL_DIFFICULTIES,
  ALL_META_UPGRADES,
  ALL_UNIT_TYPES,
  META_UPGRADE_SPECS,
  UNIT_SPECS,
} from '../game/catalog';
import { getRunMvpUnit } from '../game/engine';
import {
  BOSS_COPY,
  COLOR_THEMES,
  DIFFICULTY_COPY,
  ENEMY_COPY,
  META_UPGRADE_COPY,
  SYNERGY_COPY,
  t,
  UNIT_COPY,
} from '../game/i18n';
import {
  DifficultyId,
  EnemyKind,
  Language,
  MetaUpgradeId,
  PersistentStats,
  RunState,
  UnitType,
} from '../game/types';
import { ActiveAdOverlay } from '../services/adManager';
import { EnemySilhouetteSvg, UnitSilhouetteSvg } from './UnitGlyph';

interface TitleScreenProps {
  stats: PersistentStats;
  hasSavedRun: boolean;
  difficulty: DifficultyId;
  language: Language;
  onSelectDifficulty: (d: DifficultyId) => void;
  onOpenTechLab: () => void;
  onToggleLanguage: () => void;
  onContinueRun: () => void;
  onStartNormal: () => void;
  onLuckyStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  stats,
  hasSavedRun,
  difficulty,
  language,
  onSelectDifficulty,
  onOpenTechLab,
  onToggleLanguage,
  onContinueRun,
  onStartNormal,
  onLuckyStart,
}) => {
  const diffCopy = DIFFICULTY_COPY[difficulty];

  return (
    <div className="min-h-dvh bg-arena-stage flex flex-col justify-between px-4 sm:px-6 py-4 sm:py-6 overflow-y-auto text-slate-100">
      <div className="w-full max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300 font-mono-num">
          <span className="font-bold text-slate-100">
            {t(language, '9×9 Merge Grid Tower Defense', '9×9 阵地塔防 · 合成升星肉鸽')}
          </span>
          {stats.bestScore > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-amber-300 font-bold">
                {t(language, 'Best', '最高分')} {stats.bestScore.toLocaleString()}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-sky-300 font-bold">
                {t(language, 'Stage', '最高关')} {stats.bestStage}
              </span>
            </>
          )}
          {stats.victories > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-emerald-300 font-bold">
                {t(language, 'Wins', '通关')} {stats.victories}
              </span>
            </>
          )}
          {stats.bestEndlessStage > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-fuchsia-300 font-bold">
                {t(language, 'Endless', '无尽')} S{stats.bestEndlessStage}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenTechLab}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#162235] border border-cyan-500/60 text-cyan-200 hover:bg-[#1C2D46] transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono-num"
          >
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t(language, 'Tech Lab', '科技实验室')}</span>
            <span className="text-cyan-300 font-extrabold">({stats.techCores})</span>
          </button>
          <button
            type="button"
            onClick={onToggleLanguage}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 border border-slate-600 text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {language === 'en' ? '中文' : 'English'}
          </button>
        </div>
      </div>

      {/* Center Stage Tactical Emblem */}
      <div className="w-full max-w-2xl mx-auto my-auto py-5 flex flex-col items-center text-center">
        <div className="relative mb-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 rounded-3xl bg-sky-500/15 blur-2xl"
          />
          <div className="relative p-2 rounded-2xl bg-[#121824] border border-slate-700 shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
            <div className="grid grid-cols-4 gap-1 w-28 h-28 sm:w-32 sm:h-32 p-1.5 rounded-xl bg-[#1A2230] border border-slate-700/80">
              <UnitSilhouetteSvg unitType="pulse" star={2} className="w-full h-full" />
              <EnemySilhouetteSvg kind="spore" hp={3} className="w-full h-full" />
              <EnemySilhouetteSvg kind="hive" hp={14} className="w-full h-full" />
              <UnitSilhouetteSvg unitType="flank" star={2} className="w-full h-full" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <EnemySilhouetteSvg kind="spore" hp={3} className="w-full h-full" />
              <EnemySilhouetteSvg kind="thorn" hp={10} className="w-full h-full" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <UnitSilhouetteSvg unitType="ram" direction="right" star={3} className="w-full h-full" />
              <EnemySilhouetteSvg kind="husk" hp={7} className="w-full h-full" />
              <UnitSilhouetteSvg unitType="blast" star={2} className="w-full h-full" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <UnitSilhouetteSvg unitType="flank" star={1} className="w-full h-full" />
              <EnemySilhouetteSvg kind="boss" bossId="blight_matriarch" hp={40} className="w-full h-full" />
              <UnitSilhouetteSvg unitType="pulse" star={1} className="w-full h-full" />
            </div>
          </div>
        </div>

        <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white text-balance">
          Block Rogue
        </h1>
        <p className="text-sm sm:text-base text-slate-300 mt-2.5 max-w-lg leading-relaxed">
          {t(
            language,
            'Draft & merge towers on a 9×9 grid, trigger tactical unit synergies, fire Core Shockwaves mid-battle, and conquer Campaign or Endless Abyss!',
            '自由布阵、同星合成升星！触发炮塔连携、战中操控超频与核心震荡波，引爆高爆燃料桶，迎战四大差异化首领与无尽深渊！'
          )}
        </p>

        {/* 4 Tactical Unit Showcase */}
        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-5 text-left">
          {ALL_UNIT_TYPES.map((uid) => {
            const color = UNIT_SPECS[uid].color;
            const theme = COLOR_THEMES[color];
            return (
              <div
                key={uid}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#151D2B] border border-slate-700/90"
              >
                <UnitSilhouetteSvg unitType={uid} direction="right" className="w-8 h-8 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {t(language, theme.labelEn, theme.labelZh)}
                  </div>
                  <div className="text-[10px] font-medium text-slate-400 truncate">
                    {t(language, theme.tagEn, theme.tagZh)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Difficulty Selector */}
        <div className="w-full max-w-lg mb-5 bg-[#121824]/95 border border-slate-700/90 rounded-xl p-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {ALL_DIFFICULTIES.map((did) => {
              const active = difficulty === did;
              const copy = DIFFICULTY_COPY[did];
              return (
                <button
                  key={did}
                  type="button"
                  onClick={() => onSelectDifficulty(did)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? did === 'abyss'
                        ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                        : did === 'veteran'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  {t(language, copy.nameEn, copy.nameZh)}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 font-mono-num">
            <span>{t(language, diffCopy.descEn, diffCopy.descZh)}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-cyan-300 font-bold">
              {t(language, diffCopy.rewardTagEn, diffCopy.rewardTagZh)}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          {hasSavedRun && (
            <button
              type="button"
              onClick={onContinueRun}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t(language, 'Resume Siege', '继续战局')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStartNormal}
            className={`inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hasSavedRun
                ? 'bg-slate-800 border border-slate-600 text-slate-100 hover:bg-slate-700'
                : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t(language, 'Start Defense', '开始布防')}</span>
          </button>

          <button
            type="button"
            onClick={onLuckyStart}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t(language, 'Lucky Start (Ad)', '开局稀有遗物 (广告)')}</span>
          </button>
        </div>
      </div>

      <div aria-hidden="true" className="h-2" />
    </div>
  );
};

interface TechLabModalProps {
  stats: PersistentStats;
  language: Language;
  onUpgrade: (id: MetaUpgradeId) => void;
  onRefundAll: () => void;
  onClose: () => void;
}

export const TechLabModal: React.FC<TechLabModalProps> = ({
  stats,
  language,
  onUpgrade,
  onRefundAll,
  onClose,
}) => {
  const hasAnyLevel = ALL_META_UPGRADES.some((id) => (stats.metaUpgrades[id] || 0) > 0);

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-lg bg-[#121824] border border-slate-700 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto text-slate-100">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-cyan-400 shrink-0" />
                <h2 className="font-display text-xl font-extrabold text-white">
                  {t(language, 'Commander Tech Lab', '指挥官科技实验室')}
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {t(
                  language,
                  'Spend Tech Cores earned from battles to unlock permanent run bonuses.',
                  '消耗每局战斗结算获得的科技核心，永久解锁开局强力增益，可随时免费重置返还。'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label={t(language, 'Close', '关闭')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#182234] border border-cyan-500/40 mb-3.5">
            <span className="text-xs font-bold text-slate-300">
              {t(language, 'Available Tech Cores', '当前可用科技核心')}
            </span>
            <span className="font-mono-num text-base font-extrabold text-cyan-300">
              {stats.techCores} {t(language, 'Cores', '核心')}
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            {ALL_META_UPGRADES.map((id) => {
              const spec = META_UPGRADE_SPECS[id];
              const copy = META_UPGRADE_COPY[id];
              const level = stats.metaUpgrades[id] || 0;
              const isMax = level >= spec.maxLevel;
              const cost = isMax ? 0 : spec.costs[level];
              const affordable = !isMax && stats.techCores >= cost;

              return (
                <div
                  key={id}
                  className="p-3 rounded-xl bg-[#182030] border border-slate-700/80 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">
                        {t(language, copy.nameEn, copy.nameZh)}
                      </span>
                      <span className="font-mono-num text-xs font-extrabold text-cyan-300 shrink-0">
                        Lv.{level}/{spec.maxLevel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-snug">
                      {t(language, copy.descEn, copy.descZh)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isMax || !affordable}
                    onClick={() => onUpgrade(id)}
                    className={`px-3 py-2 rounded-lg text-xs font-extrabold font-mono-num whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isMax
                        ? 'bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 cursor-default'
                        : affordable
                        ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                        : 'bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isMax
                      ? t(language, 'MAX', '已满级')
                      : t(language, `Upgrade (${cost})`, `升级 (${cost})`)}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            {hasAnyLevel ? (
              <button
                type="button"
                onClick={onRefundAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-slate-800 border border-slate-600 text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{t(language, 'Reset & Refund', '重置并返还核心')}</span>
              </button>
            ) : (
              <div />
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer whitespace-nowrap"
            >
              {t(language, 'Done', '完成')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface VictoryChoiceModalProps {
  run: RunState;
  language: Language;
  onEnterEndless: () => void;
  onClaimVictory: () => void;
}

export const VictoryChoiceModal: React.FC<VictoryChoiceModalProps> = ({
  run,
  language,
  onEnterEndless,
  onClaimVictory,
}) => {
  const mvp = getRunMvpUnit(run);

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-md bg-[#121824] border border-emerald-500/70 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto text-slate-100">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 mb-1">
            <Crown className="w-4 h-4" />
            <span>{t(language, 'Stage 6 Campaign Boss Defeated!', '第 6 关战役首领已被击破！')}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            {t(language, 'Sector Secured', '防线战役胜利')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
            {t(
              language,
              'Your grid held through all 6 sectors! Settle your victory now to bank Tech Cores, or push deeper into Endless Abyss (Stage 7+).',
              '你已成功守住全部 6 关防线！现在可以选择光荣凯旋并结算科技核心，或带着现有阵型直面第 7 关起的无尽深渊！'
            )}
          </p>

          <div className="grid grid-cols-2 gap-2.5 my-4 font-mono-num">
            <div className="p-3 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-[11px] text-slate-400">{t(language, 'Core HP', '核心余血')}</div>
              <div className="text-lg font-extrabold text-cyan-300 mt-0.5">
                {run.core.hp}/{run.core.maxHp}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-[11px] text-slate-400">{t(language, 'Total Kills', '累计歼敌')}</div>
              <div className="text-lg font-extrabold text-white mt-0.5">{run.totalKills}</div>
            </div>
          </div>

          {mvp && (
            <div className="mb-4 p-3 rounded-xl bg-[#162133] border border-amber-500/40 flex items-center gap-3">
              <UnitSilhouetteSvg
                unitType={mvp.unit.unitType}
                direction={mvp.unit.direction}
                star={mvp.unit.star}
                className="w-10 h-10 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" />
                  <span>{t(language, 'Campaign MVP Tower', '当前功勋 MVP 炮塔')}</span>
                </div>
                <div className="text-xs font-bold text-white truncate">
                  {t(language, UNIT_COPY[mvp.unit.unitType].nameEn, UNIT_COPY[mvp.unit.unitType].nameZh)}{' '}
                  <span className="text-amber-300 font-mono-num">{'★'.repeat(mvp.unit.star)}</span>
                </div>
                <div className="text-[11px] font-mono-num text-slate-300">
                  {mvp.unit.damageDealt || 0} {t(language, 'DMG', '伤害')} · {mvp.unit.kills || 0}{' '}
                  {t(language, 'Kills', '击杀')}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onEnterEndless}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-extrabold bg-fuchsia-500 text-slate-950 hover:bg-fuchsia-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <InfinityIcon className="w-4 h-4" />
              <span>{t(language, 'Enter Endless Abyss (Stage 7+)', '挑战无尽深渊模式 (第 7 关起)')}</span>
            </button>
            <button
              type="button"
              onClick={onClaimVictory}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4" />
              <span>{t(language, 'Claim Campaign Victory', '结算胜利并领取科技核心')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface UnitGuideModalProps {
  unitLevels: Record<UnitType, number>;
  language: Language;
  onClose: () => void;
}

export const UnitGuideModal: React.FC<UnitGuideModalProps> = ({
  unitLevels,
  language,
  onClose,
}) => {
  const enemies: EnemyKind[] = ['spore', 'thorn', 'wisp', 'warden', 'husk', 'hive'];
  const synergyEntries = Object.entries(SYNERGY_COPY) as Array<
    [keyof typeof SYNERGY_COPY, (typeof SYNERGY_COPY)[keyof typeof SYNERGY_COPY]]
  >;

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-lg bg-[#121824] border border-slate-700 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto text-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-extrabold text-white">
                {t(language, 'Towers, Synergies & Hostiles', '炮塔连携与敌军首领图鉴')}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t(
                  language,
                  'Merge identical towers (★1+★1 → ★2 → ★3) and position adjacent types for cross-unit synergies.',
                  '同星同款合成升星（★1→★2→★3），邻近搭配不同兵种还可激活强力战术连携！'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {ALL_UNIT_TYPES.map((uid) => {
              const lv = unitLevels[uid] || 1;
              const copy = UNIT_COPY[uid];
              const spec = UNIT_SPECS[uid];
              return (
                <div
                  key={uid}
                  className="flex items-start gap-3 p-2.5 rounded-xl bg-[#182030] border border-slate-700/80"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
                    <UnitSilhouetteSvg unitType={uid} direction="right" className="w-8 h-8" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        {t(language, copy.nameEn, copy.nameZh)}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-emerald-400 shrink-0">
                        Lv.{lv} · {spec.cost}⚡
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5 leading-snug">
                      {t(language, copy.descEn, copy.descZh)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4 Cross-Unit Tactical Synergies */}
          <div className="mt-3 p-3 rounded-xl bg-[#112334] border border-cyan-500/50 text-xs">
            <div className="font-bold text-cyan-300 mb-1.5 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              <span>{t(language, '4 Cross-Unit Synergies', '四大跨兵种阵型连携')}</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {synergyEntries.map(([key, sc]) => (
                <div key={key} className="leading-snug text-slate-200">
                  <span className="font-bold text-cyan-200">{t(language, sc.nameEn, sc.nameZh)}:</span>{' '}
                  <span className="text-slate-300">{t(language, sc.descEn, sc.descZh)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Regular Hostiles & 4 Distinct Bosses */}
          <div className="mt-3 p-3 rounded-xl bg-[#1F122E] border border-purple-700/60 text-xs text-purple-100">
            <div className="font-bold text-purple-200 mb-2">
              {t(language, 'Hostiles & Siege Bosses', '常规敌军与四大首领机制')}
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {enemies.map((ek) => (
                <div key={ek} className="flex items-center gap-2">
                  <EnemySilhouetteSvg kind={ek} className="w-6 h-6 shrink-0" />
                  <span className="font-bold text-white shrink-0">
                    {t(language, ENEMY_COPY[ek].nameEn, ENEMY_COPY[ek].nameZh)}:
                  </span>
                  <span className="text-purple-200/85 truncate">
                    {t(language, ENEMY_COPY[ek].descEn, ENEMY_COPY[ek].descZh)}
                  </span>
                </div>
              ))}
              {ALL_BOSS_IDS.map((bid) => (
                <div key={bid} className="flex items-start gap-2 pt-1 border-t border-purple-800/50">
                  <EnemySilhouetteSvg kind="boss" bossId={bid} hp={40} className="w-6 h-6 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-bold text-rose-300">
                      {t(language, BOSS_COPY[bid].nameEn, BOSS_COPY[bid].nameZh)}:
                    </span>{' '}
                    <span className="text-purple-200/90">
                      {t(language, BOSS_COPY[bid].descEn, BOSS_COPY[bid].descZh)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer"
            >
              {t(language, 'Close', '关闭')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  run: RunState;
  bestScore: number;
  earnedTechCores: number;
  language: Language;
  onReviveAd: () => void;
  onBackToUseConsumable: () => void;
  onRestart: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  run,
  bestScore,
  earnedTechCores,
  language,
  onReviveAd,
  onBackToUseConsumable,
  onRestart,
}) => {
  const isVictory = run.gameOverReason === 'campaign_victory';
  const canRevive = !isVictory && !run.reviveUsed;
  const hasRepair = !isVictory && run.consumables.includes('core_repair');
  const mvp = getRunMvpUnit(run);

  const dmgTotals = ALL_UNIT_TYPES.map((ut) => ({
    unitType: ut,
    dmg: run.damageByType?.[ut] || 0,
  }));
  const maxUnitDmg = Math.max(1, ...dmgTotals.map((d) => d.dmg));
  const totalDealt = dmgTotals.reduce((acc, d) => acc + d.dmg, 0);

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-md bg-[#121824] border border-slate-700 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto text-slate-100">
          <div className={`text-xs font-bold mb-1 ${isVictory ? 'text-emerald-400' : 'text-rose-400'}`}>
            {isVictory
              ? t(language, 'Campaign Victory Secured', '战役防线全面告捷')
              : run.endlessMode
              ? t(language, 'Endless Abyss Terminated', '无尽深渊极限终结')
              : t(language, 'Core Beacon Breached', '核心信标已被摧毁')}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            {isVictory
              ? t(language, 'Victory!', '防线凯旋！')
              : t(language, 'Defense Fallen', '防线失守')}
          </h2>

          <div className="grid grid-cols-2 gap-2.5 my-4">
            <div className="p-3 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-xs text-slate-400">{t(language, 'Total Kills', '击杀敌军')}</div>
              <div className="font-mono-num text-xl font-extrabold text-white mt-0.5">
                {run.totalKills}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-xs text-slate-400">{t(language, 'Stage Reached', '到达关卡')}</div>
              <div className="font-mono-num text-xl font-extrabold text-sky-400 mt-0.5">
                {run.endlessMode ? `∞ S${run.stage}` : `S${run.stage}`} · W{run.wave.index}/{run.wave.total}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-xs text-slate-400">{t(language, 'Score / Best', '得分 / 历史最高')}</div>
              <div className="font-mono-num text-xs font-bold text-slate-200 mt-1">
                {run.totalScore.toLocaleString()}{' '}
                <span className="text-amber-300">/ {Math.max(bestScore, run.totalScore).toLocaleString()}</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#162336] border border-cyan-500/40">
              <div className="text-xs text-cyan-300 flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5" />
                <span>{t(language, 'Tech Cores Earned', '收获科技核心')}</span>
              </div>
              <div className="font-mono-num text-lg font-extrabold text-cyan-200 mt-0.5">
                +{earnedTechCores}
              </div>
            </div>
          </div>

          {/* MVP Tower */}
          {mvp && (
            <div className="mb-3 p-3 rounded-xl bg-[#182030] border border-amber-500/40 flex items-center gap-3">
              <UnitSilhouetteSvg
                unitType={mvp.unit.unitType}
                direction={mvp.unit.direction}
                star={mvp.unit.star}
                className="w-9 h-9 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>{t(language, 'MVP Tower', '本局最佳功勋炮塔')}</span>
                </div>
                <div className="text-xs font-bold text-white truncate">
                  {t(language, UNIT_COPY[mvp.unit.unitType].nameEn, UNIT_COPY[mvp.unit.unitType].nameZh)}{' '}
                  <span className="text-amber-300 font-mono-num">{'★'.repeat(mvp.unit.star)}</span>
                </div>
              </div>
              <div className="text-right font-mono-num shrink-0">
                <div className="text-xs font-extrabold text-white">
                  {(mvp.unit.damageDealt || 0).toLocaleString()} {t(language, 'DMG', '伤')}
                </div>
                <div className="text-[11px] text-slate-400">
                  {mvp.unit.kills || 0} {t(language, 'Kills', '杀')}
                </div>
              </div>
            </div>
          )}

          {/* 4-Tower Damage Breakdown */}
          {totalDealt > 0 && (
            <div className="mb-4 p-3 rounded-xl bg-[#182030] border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 mb-1">
                <span>{t(language, 'Tower Damage Breakdown', '兵种输出统计')}</span>
                <span className="font-mono-num text-slate-300">
                  {totalDealt.toLocaleString()} {t(language, 'Total', '总伤')}
                </span>
              </div>
              {dmgTotals.map(({ unitType, dmg }) => {
                const pct = Math.round((dmg / maxUnitDmg) * 100);
                const share = totalDealt > 0 ? Math.round((dmg / totalDealt) * 100) : 0;
                const barCls =
                  unitType === 'pulse'
                    ? 'bg-sky-400'
                    : unitType === 'flank'
                    ? 'bg-emerald-400'
                    : unitType === 'ram'
                    ? 'bg-amber-400'
                    : 'bg-rose-400';
                return (
                  <div key={unitType} className="flex items-center gap-2 text-[11px]">
                    <span className="w-16 truncate font-semibold text-slate-200">
                      {t(language, UNIT_COPY[unitType].shortEn, UNIT_COPY[unitType].shortZh)}
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-slate-900 overflow-hidden">
                      <div className={`h-full rounded-full ${barCls}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-20 text-right font-mono-num text-slate-300 shrink-0">
                      {dmg} ({share}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            {canRevive && (
              <button
                type="button"
                onClick={onReviveAd}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>
                  {t(
                    language,
                    'Emergency Reboot: Clear Board & Restore 60% Core HP (Ad)',
                    '绝境重启：看广告清屏并恢复 60% 核心血量'
                  )}
                </span>
              </button>
            )}

            {hasRepair && (
              <button
                type="button"
                onClick={onBackToUseConsumable}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-slate-800 border border-rose-500/60 text-rose-200 hover:bg-rose-950/60 transition-colors cursor-pointer"
              >
                <Bomb className="w-4 h-4" />
                <span>{t(language, 'Use Repair Kit to Survive', '使用核心维修包自救')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRestart}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors mt-1 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t(language, 'Play Again', '再守一局')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AdSimulationModalProps {
  overlay: ActiveAdOverlay;
  language: Language;
}

export const AdSimulationModal: React.FC<AdSimulationModalProps> = ({ overlay, language }) => {
  const [secondsLeft, setSecondsLeft] = useState(1);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isRewarded = overlay.type === 'rewarded';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#121824] border border-slate-700 rounded-2xl p-6 text-center shadow-2xl text-slate-100">
        <div className="text-xs font-bold text-slate-400 mb-2">
          {isRewarded
            ? t(language, 'Rewarded Ad Break', '激励视频广告位')
            : t(language, 'Midgame Interstitial Break', '关卡插播广告位')}
        </div>
        <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center mx-auto my-3">
          <Film className="w-6 h-6 text-amber-400" />
        </div>
        <h3 className="font-display text-xl font-extrabold text-white">
          {t(language, 'Sponsor Showcase', '平台广告 SDK 演示')}
        </h3>
        <p className="text-xs text-slate-400 mt-1.5">
          {t(
            language,
            'Audio muted and gameplay paused via Poki / CrazyGames lifecycle.',
            '已自动调用 gameplayStop 并静音全部音效。'
          )}
        </p>

        <div className="mt-5 flex items-center justify-center gap-2.5">
          {isRewarded && (
            <button
              type="button"
              onClick={() => overlay.finish(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-bold bg-slate-800 border border-slate-600 text-slate-200 hover:bg-slate-700"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t(language, 'Cancel', '放弃')}</span>
            </button>
          )}
          <button
            type="button"
            disabled={secondsLeft > 0}
            onClick={() => overlay.finish(true)}
            className="px-5 py-2.5 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            {secondsLeft > 0
              ? t(language, `Wait ${secondsLeft}s...`, `请稍候 ${secondsLeft}s...`)
              : isRewarded
              ? t(language, 'Claim Reward', '领取奖励并返回')
              : t(language, 'Continue', '继续游戏')}
          </button>
        </div>
      </div>
    </div>
  );
};
