import React, { useEffect, useState } from 'react';
import { Bomb, Film, Play, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import { ALL_UNIT_TYPES } from '../game/catalog';
import { BLIGHT_OVERLOAD_LIMIT, countBlightCells, getUnitStats } from '../game/engine';
import { COLOR_THEMES, t, UNIT_COPY } from '../game/i18n';
import { Language, PersistentStats, RunState, UnitType } from '../game/types';
import { ActiveAdOverlay } from '../services/adManager';
import { ItemIcon } from './ItemIcon';
import { BlightSilhouetteSvg, UnitSilhouetteSvg } from './UnitGlyph';

interface TitleScreenProps {
  stats: PersistentStats;
  hasSavedRun: boolean;
  language: Language;
  onToggleLanguage: () => void;
  onContinueRun: () => void;
  onStartNormal: () => void;
  onLuckyStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  stats,
  hasSavedRun,
  language,
  onToggleLanguage,
  onContinueRun,
  onStartNormal,
  onLuckyStart,
}) => {
  return (
    <div className="min-h-dvh bg-arena-stage flex flex-col justify-between px-4 sm:px-6 py-4 sm:py-6 overflow-y-auto text-slate-100">
      <div className="w-full max-w-3xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-slate-300 font-mono-num">
          <span className="font-bold text-slate-100">
            {t(language, '7×7 Territory Siege Roguelike', '7×7 领地攻防·腐化蔓延肉鸽')}
          </span>
          {stats.bestScore > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-amber-300 font-bold">
                {t(language, 'Best', '最高分')} {stats.bestScore.toLocaleString()}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-sky-300 font-bold">
                {t(language, 'Wave', '最高波次')} {stats.bestStage}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleLanguage}
          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 border border-slate-600 text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {language === 'en' ? '中文' : 'English'}
        </button>
      </div>

      {/* Center Stage Tactical Emblem */}
      <div className="w-full max-w-2xl mx-auto my-auto py-6 flex flex-col items-center text-center">
        <div className="relative mb-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 rounded-3xl bg-purple-600/20 blur-2xl"
          />
          <div className="relative p-2 rounded-2xl bg-[#121824] border border-slate-700 shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
            <div className="grid grid-cols-4 gap-1 w-28 h-28 sm:w-32 sm:h-32 p-1.5 rounded-xl bg-[#1A2230] border border-slate-700/80">
              <UnitSilhouetteSvg unitType="pulse" className="w-full h-full" />
              <BlightSilhouetteSvg kind="spore" className="w-full h-full" />
              <BlightSilhouetteSvg kind="hive" hp={2} className="w-full h-full" />
              <UnitSilhouetteSvg unitType="flank" enchant="prism" className="w-full h-full" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <BlightSilhouetteSvg kind="spore" className="w-full h-full" />
              <BlightSilhouetteSvg kind="thorn" hp={2} className="w-full h-full" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <UnitSilhouetteSvg unitType="ram" direction="right" className="w-full h-full" />
              <BlightSilhouetteSvg kind="spore" className="w-full h-full" />
              <UnitSilhouetteSvg unitType="blast" enchant="bomb" className="w-full h-full" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <div className="rounded bg-slate-800/60 border border-slate-700/50" />
              <UnitSilhouetteSvg unitType="flank" enchant="gilded" className="w-full h-full" />
              <BlightSilhouetteSvg kind="spore" className="w-full h-full" />
              <UnitSilhouetteSvg unitType="pulse" className="w-full h-full" />
            </div>
          </div>
        </div>

        <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white text-balance">
          Block Rogue
        </h1>
        <p className="text-sm sm:text-base text-slate-300 mt-3 max-w-lg leading-relaxed">
          {t(
            language,
            'Hold back the creeping Blight! Deploy Pincer Sentinels, Pulse Towers, Ram Titans & Blast Charges — but Blight reacts after EVERY card, creeping toward the Core Beacon. If the Core falls or Blight fills 30 cells, you lose. Each stage has its own map theme, core position and affix — watch the badge!',
            '阻击不断蔓延的暗紫腐化！部署夹击哨兵、脉冲塔、重锤推土机与爆破弹——但每部署一张牌，腐化就会立刻向核心信标推进。核心被摧毁或腐化占满 30 格即告败北！每一关都有专属地图主题、核心方位与词缀——留意关卡徽章！'
          )}
        </p>

        {/* 4 Tactical Unit Showcase */}
        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-6 text-left">
          {ALL_UNIT_TYPES.map((uid) => {
            const color =
              uid === 'flank'
                ? 'green'
                : uid === 'pulse'
                ? 'blue'
                : uid === 'ram'
                ? 'yellow'
                : 'red';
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
            <span>{t(language, 'Start Siege', '开始守城')}</span>
          </button>

          <button
            type="button"
            onClick={onLuckyStart}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t(language, 'Lucky Start (Ad)', '开局神级祝福 (广告)')}</span>
          </button>
        </div>

        <p className="mt-5 text-xs text-slate-400 leading-relaxed max-w-lg">
          {t(
            language,
            'Lucky Start grants 1 random Rare Relic at Wave 1. Surviving units block Blight spread with their Shields!',
            '开局祝福直接携带 1 件随机稀有遗物。驻场友军拥有护盾，可直接在前线阻挡腐化蔓延！'
          )}
        </p>
      </div>

      <div aria-hidden="true" className="h-2" />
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
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-lg bg-[#121824] border border-slate-700 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto text-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-xl font-extrabold text-white">
                {t(language, 'Tactical Units & Blight Intel', '战术兵种与腐化情报')}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t(
                  language,
                  'Upgrade unit blueprints in the Shop to scale damage, range, and kill multipliers.',
                  '在商店购买兵种蓝图可升级基础伤害、射程与击杀倍率。'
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

          <div className="grid grid-cols-1 gap-2.5">
            {ALL_UNIT_TYPES.map((uid) => {
              const lv = unitLevels[uid] || 1;
              const stats = getUnitStats(uid, lv);
              const copy = UNIT_COPY[uid];
              return (
                <div
                  key={uid}
                  className="flex items-start gap-3 p-3 rounded-xl bg-[#182030] border border-slate-700/80"
                >
                  <div className="w-11 h-11 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
                    <UnitSilhouetteSvg unitType={uid} direction="right" className="w-9 h-9" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">
                        {t(language, copy.nameEn, copy.nameZh)}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-emerald-400 shrink-0">
                        Lv.{lv} · {stats.dmg} {t(language, 'DMG', '伤')} · +{stats.baseScorePerKill} · +{stats.multAdd}×
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-snug">
                      {t(language, copy.descEn, copy.descZh)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 p-3 rounded-xl bg-[#1F122E] border border-purple-700/60 text-xs text-purple-100">
            <div className="font-bold text-purple-200 mb-1.5">
              {t(language, 'Enemy Blight Threats', '敌方腐化单位说明')}
            </div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <div className="flex items-center gap-1.5">
                <BlightSilhouetteSvg kind="spore" className="w-6 h-6" />
                <span>{t(language, 'Spore (1)', '孢子(1血)')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <BlightSilhouetteSvg kind="thorn" hp={2} className="w-6 h-6" />
                <span>{t(language, 'Thorn (2)', '荆棘(2血)')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <BlightSilhouetteSvg kind="hive" hp={3} className="w-6 h-6" />
                <span>{t(language, 'Hive (2–3)', '母巢(2~3血)')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <BlightSilhouetteSvg kind="husk" hp={2} className="w-6 h-6" />
                <span>{t(language, 'Husk (2)', '腐化怪(2血)')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <BlightSilhouetteSvg kind="rift" hp={10} className="w-6 h-6" />
                <span>{t(language, 'Matriarch', '母体')}</span>
              </div>
            </div>
            <p className="leading-relaxed text-purple-200/90">
              {t(
                language,
                'Every stage there is ONE Blight Matriarch — the SOURCE. She anchors at a random spot, then CRAWLS through her own corruption toward your Core every tick: she eats an adjacent Blight cell to move (leaving spores in her wake) and spits fresh corruption around herself. Her next cell and every spreading cell are highlighted before they act — blast her path to interrupt the crawl. Whatever the front touches is consumed: units rise again as corrupted Husks (2 HP); the Core takes damage when the mother reaches it. The stage is only cleared when the Matriarch herself DIES. At half HP the mother enrages and spreads faster. When energy runs dry a SURGE refills +2 energy, but the corruption keeps creeping. Core HP is PERMANENT across the run and only repairs heal it — hit 0 and the run ends. If 30+ cells are corrupted the defense collapses too. Tap a same-type adjacent unit to MERGE into an Elite (+shield, frees a cell).',
                '每一关只有一个【腐化母体】——她就是源头。母体会在随机位置扎根，然后每个回合在自己腐化区内【向核心爬行】：吃掉相邻的一个腐化格作为移动代价（身后留下新孢子），并在身边不断喷吐新腐化。她下一格的去向和所有蔓延格都会提前高亮预告——把她的路炸掉就能打断爬行。前沿吞噬到什么，什么就遭殃：友军被吞噬后会化为【腐化怪】（2 血）重新站起；母体爬到核心旁边时核心掉血。击败母体本身，这一关才算通关。母体血量低于一半时进入狂暴、蔓延加快。能量见底会触发【涌潮】：+2 能量，但蔓延不会停止。核心 HP 跨关永久累积，只有维修才能回复，归零即败；腐化占满 30 格防线同样崩溃。点击相邻同型单位可【合并】为精锐（护盾+1、腾出格子）。'
              )}
            </p>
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
  language: Language;
  onReviveAd: () => void;
  onExtraTurnsAd: () => void;
  onBackToUseConsumable: () => void;
  onRestart: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  run,
  bestScore,
  language,
  onReviveAd,
  onExtraTurnsAd,
  onBackToUseConsumable,
  onRestart,
}) => {
  const blightCount = countBlightCells(run.board);
  const canRevive =
    (run.gameOverReason === 'blight_overload' || run.gameOverReason === 'core_breached') &&
    !run.reviveUsed;
  const nearTarget = false;
  const hasConsumableRescue = run.consumables.length > 0;

  const reasonText =
    run.gameOverReason === 'core_breached'
      ? t(language, 'Core Beacon Destroyed by Blight', '核心信标被腐化摧毁')
      : run.gameOverReason === 'blight_overload'
      ? t(
          language,
          `Blight Overrun (${blightCount}/${BLIGHT_OVERLOAD_LIMIT} Cells Corrupted)`,
          `防线崩溃（腐化占领 ${blightCount}/${BLIGHT_OVERLOAD_LIMIT} 格）`
        )
      : t(language, 'The Blight Broke Through', '腐化突破了防线');

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-md bg-[#121824] border border-slate-700 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto text-slate-100">
          <div className="text-xs font-bold text-rose-400 mb-1">{reasonText}</div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            {t(language, 'Defense Fallen', '防线失守')}
          </h2>

          <div className="grid grid-cols-2 gap-2.5 my-5">
            <div className="p-3.5 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-xs text-slate-400">{t(language, 'Total Score', '本局总分')}</div>
              <div className="font-mono-num text-xl font-extrabold text-white mt-0.5">
                {run.totalScore.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-xs text-slate-400">{t(language, 'Wave Reached', '到达波次')}</div>
              <div className="font-mono-num text-xl font-extrabold text-sky-400 mt-0.5">
                {run.stage}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-xs text-slate-400">{t(language, 'Wave Progress', '本波进度')}</div>
              <div className="font-mono-num text-sm font-bold text-slate-200 mt-1">
                W{run.wave.index} / {run.wave.total}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#182030] border border-slate-800">
              <div className="text-xs text-slate-400 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>{t(language, 'All-Time Best', '历史最高')}</span>
              </div>
              <div className="font-mono-num text-sm font-bold text-amber-300 mt-1">
                {Math.max(bestScore, run.totalScore).toLocaleString()}
              </div>
            </div>
          </div>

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
                    'Orbital Purge: Clear Center & 5 Spores (Ad)',
                    '绝境空袭：看广告清扫中心与5个孢子'
                  )}
                </span>
              </button>
            )}

            {nearTarget && (
              <button
                type="button"
                onClick={onExtraTurnsAd}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
              >
                <Film className="w-4 h-4" />
                <span>
                  {t(
                    language,
                    'Low on Energy? +4 Energy (Ad)',
                    '能量不足？看广告立即 +4 能量'
                  )}
                </span>
              </button>
            )}

            {hasConsumableRescue && (
              <button
                type="button"
                onClick={onBackToUseConsumable}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-slate-800 border border-rose-500/60 text-rose-200 hover:bg-rose-950/60 transition-colors cursor-pointer"
              >
                <Bomb className="w-4 h-4" />
                <span>{t(language, 'Use Saved Consumable Item', '返回使用道具自救')}</span>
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
