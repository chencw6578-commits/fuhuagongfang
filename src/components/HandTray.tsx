import React from 'react';
import {
  Bomb,
  FastForward,
  Flame,
  Play,
  RefreshCw,
  RotateCw,
  ShieldPlus,
  Sparkles,
  Trash2,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import {
  getUnitCombatStats,
  getUnitSellRefund,
  getWaveIntel,
  QuickMergeAction,
  TACTICAL_BOMB_COST,
} from '../game/engine';
import { ENEMY_COPY, SYNERGY_COPY, t, UNIT_COPY } from '../game/i18n';
import { getActiveTutorialStep } from '../game/tutorial';
import {
  Coord,
  DraftCard,
  EnemyKind,
  Language,
  RunState,
  UnitInstance,
  UnitType,
} from '../game/types';
import { UnitSilhouetteSvg } from './UnitGlyph';

interface HandTrayProps {
  run: RunState;
  selectedDraftUid: string | null;
  draggingDraftUid: string | null;
  activeDragDraftCard: DraftCard | null;
  selectedBoardUnit: { coord: Coord; unit: UnitInstance } | null;
  quickMergeAction: QuickMergeAction | null;
  bombTargeting: boolean;
  battleSpeed: 1 | 2;
  remainingEnemies: number;
  language: Language;
  onDraftPointerDown: (e: React.PointerEvent<HTMLButtonElement>, card: DraftCard) => void;
  onRotateDraft: (uid: string) => void;
  onRerollDraft: () => void;
  onQuickMerge: () => void;
  onStartWave: () => void;
  onToggleSpeed: () => void;
  onRotateBoardUnit: (coord: Coord) => void;
  onSellBoardUnit: (coord: Coord) => void;
  onClearBoardSelection: () => void;
  onCoreShockwave: () => void;
  onToggleBombTargeting: () => void;
  onOverclockUnit: (coord: Coord) => void;
  onRebootUnit: (coord: Coord) => void;
  onRotateBattleRam: (coord: Coord) => void;
  onDismissTutorial: () => void;
}

const ENEMY_INTEL_ORDER: EnemyKind[] = [
  'spore',
  'thorn',
  'husk',
  'hive',
  'wisp',
  'warden',
  'boss',
];

function getUnitAccentBorder(
  unitType: UnitType,
  isSelected: boolean,
  isMergeTarget: boolean,
  affordable: boolean,
  hasTrayMergePartner: boolean
): string {
  if (isMergeTarget) return 'border-amber-400 ring-2 ring-amber-400/70 animate-pulse';
  if (!affordable && !hasTrayMergePartner) return 'border-slate-800 opacity-45';
  if (!isSelected) {
    if (!affordable && hasTrayMergePartner) {
      return 'border-amber-500/70 hover:border-amber-400';
    }
    return 'border-slate-700/80 hover:border-slate-500';
  }
  if (unitType === 'ram') return 'border-yellow-400 ring-2 ring-yellow-400/35';
  if (unitType === 'flank') return 'border-emerald-400 ring-2 ring-emerald-400/35';
  if (unitType === 'pulse') return 'border-sky-400 ring-2 ring-sky-400/35';
  return 'border-rose-400 ring-2 ring-rose-400/35';
}

export const HandTray: React.FC<HandTrayProps> = ({
  run,
  selectedDraftUid,
  draggingDraftUid,
  activeDragDraftCard,
  selectedBoardUnit,
  quickMergeAction,
  bombTargeting,
  battleSpeed,
  remainingEnemies,
  language,
  onDraftPointerDown,
  onRotateDraft,
  onRerollDraft,
  onQuickMerge,
  onStartWave,
  onToggleSpeed,
  onRotateBoardUnit,
  onSellBoardUnit,
  onClearBoardSelection,
  onCoreShockwave,
  onToggleBombTargeting,
  onOverclockUnit,
  onRebootUnit,
  onRotateBattleRam,
  onDismissTutorial,
}) => {
  const { wave, draft } = run;
  const isPrep = wave.phase === 'PREP';
  const isBattle = wave.phase === 'BATTLE';
  const canReroll = isPrep && (wave.freeRerolls > 0 || wave.energy >= wave.rerollCost);
  const hasBombConsumable = run.consumables.includes('single_bomb');
  const canAffordTacticalBomb = isBattle && wave.energy >= TACTICAL_BOMB_COST;
  const canThrowBomb = hasBombConsumable || canAffordTacticalBomb;
  const waveIntel = getWaveIntel(run);
  const tutorialStep = getActiveTutorialStep(run);

  const activeDraftSource =
    activeDragDraftCard ||
    draft.find((d) => d.uid === selectedDraftUid && !d.purchased) ||
    null;

  const selectedUnitStats = selectedBoardUnit
    ? getUnitCombatStats(
        run,
        selectedBoardUnit.unit,
        selectedBoardUnit.coord.r,
        selectedBoardUnit.coord.c
      )
    : null;
  const selectedRefund = selectedBoardUnit
    ? getUnitSellRefund(selectedBoardUnit.unit.unitType, selectedBoardUnit.unit.star)
    : 0;
  const selectedSynergyNames = selectedUnitStats
    ? selectedUnitStats.activeSynergies.map((syn) =>
        t(language, SYNERGY_COPY[syn].nameEn, SYNERGY_COPY[syn].nameZh)
      )
    : [];

  return (
    <div className="w-[min(95vw,560px)] lg:w-[560px] min-w-[272px] flex flex-col gap-2">
      {/* Selected Board Unit Inspector (Prep Mode) */}
      {isPrep && selectedBoardUnit && selectedUnitStats && (
        <div className="bg-[#151E2E] border border-slate-600 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
          <div className="flex items-center gap-2.5 min-w-0">
            <UnitSilhouetteSvg
              unitType={selectedBoardUnit.unit.unitType}
              direction={selectedBoardUnit.unit.direction}
              star={selectedBoardUnit.unit.star}
              className="w-9 h-9 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {t(
                  language,
                  UNIT_COPY[selectedBoardUnit.unit.unitType].nameEn,
                  UNIT_COPY[selectedBoardUnit.unit.unitType].nameZh
                )}{' '}
                <span className="text-amber-300 font-mono-num">
                  {'★'.repeat(selectedBoardUnit.unit.star)}
                </span>
              </div>
              <div className="text-[11px] font-mono-num text-slate-300 truncate">
                {selectedUnitStats.dmg} {t(language, 'DMG', '伤害')} ·{' '}
                {selectedBoardUnit.unit.shieldHp}/{selectedBoardUnit.unit.maxShield}{' '}
                {t(language, 'Shield', '护盾')}
                {(selectedBoardUnit.unit.damageDealt || 0) > 0 &&
                  ` · ${selectedBoardUnit.unit.damageDealt} ${t(language, 'Dealt', '总伤')}`}
              </div>
              {selectedSynergyNames.length > 0 && (
                <div className="text-[10px] font-semibold text-cyan-300 truncate">
                  {t(language, 'Synergy:', '连携:')} {selectedSynergyNames.join(' · ')}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedBoardUnit.unit.unitType === 'ram' && (
              <button
                type="button"
                onClick={() => onRotateBoardUnit(selectedBoardUnit.coord)}
                className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title={t(language, 'Rotate direction', '旋转朝向')}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{t(language, 'Aim', '转向')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSellBoardUnit(selectedBoardUnit.coord)}
              className="px-2.5 py-1.5 rounded-lg bg-rose-950/80 border border-rose-500/60 text-rose-200 hover:bg-rose-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title={t(language, 'Sell & refund energy', '回收并返还能量')}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="font-mono-num">+{selectedRefund}⚡</span>
            </button>
            <button
              type="button"
              onClick={onClearBoardSelection}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label={t(language, 'Close inspector', '关闭')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Selected Board Unit Micro-Controls (Battle Mode) */}
      {isBattle && selectedBoardUnit && selectedUnitStats && (
        <div className="bg-[#151E2E] border border-orange-500/70 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-lg">
          <div className="flex items-center gap-2.5 min-w-0">
            <UnitSilhouetteSvg
              unitType={selectedBoardUnit.unit.unitType}
              direction={selectedBoardUnit.unit.direction}
              star={selectedBoardUnit.unit.star}
              className="w-9 h-9 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {t(
                  language,
                  UNIT_COPY[selectedBoardUnit.unit.unitType].nameEn,
                  UNIT_COPY[selectedBoardUnit.unit.unitType].nameZh
                )}{' '}
                <span className="text-amber-300 font-mono-num">
                  {'★'.repeat(selectedBoardUnit.unit.star)}
                </span>
                {selectedBoardUnit.unit.overclocked && (
                  <span className="ml-1.5 text-orange-300 text-[10px]">
                    [{t(language, 'OVERCLOCK', '已超频')}]
                  </span>
                )}
                {selectedBoardUnit.unit.offline && (
                  <span className="ml-1.5 text-rose-300 text-[10px]">
                    [{t(language, 'OFFLINE', '离线中')}]
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono-num text-slate-300 truncate">
                {selectedUnitStats.dmg} {t(language, 'DMG', '伤')} ·{' '}
                {selectedBoardUnit.unit.shieldHp}/{selectedBoardUnit.unit.maxShield}🛡 ·{' '}
                {selectedBoardUnit.unit.damageDealt || 0} {t(language, 'Dealt', '累计伤害')}
                {selectedSynergyNames.length > 0 ? ` · ${selectedSynergyNames.join(' · ')}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {!selectedBoardUnit.unit.offline && !selectedBoardUnit.unit.overclocked && (
              <button
                type="button"
                disabled={wave.energy < 2}
                onClick={() => onOverclockUnit(selectedBoardUnit.coord)}
                className="px-2.5 py-1.5 rounded-lg bg-orange-500 text-slate-950 hover:bg-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title={t(language, 'Overclock +2 DMG & instant fire (2⚡)', '超频+2伤并立即装填 (2⚡)')}
              >
                <Flame className="w-3.5 h-3.5" />
                <span className="font-mono-num">{t(language, 'Overclock 2⚡', '超频 2⚡')}</span>
              </button>
            )}
            {(selectedBoardUnit.unit.offline ||
              selectedBoardUnit.unit.shieldHp < selectedBoardUnit.unit.maxShield) && (
              <button
                type="button"
                disabled={wave.energy < 2}
                onClick={() => onRebootUnit(selectedBoardUnit.coord)}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title={t(language, 'Restore full Shield & reboot (2⚡)', '满盾并立即重启 (2⚡)')}
              >
                <ShieldPlus className="w-3.5 h-3.5" />
                <span className="font-mono-num">{t(language, 'Repair 2⚡', '修复 2⚡')}</span>
              </button>
            )}
            {selectedBoardUnit.unit.unitType === 'ram' && (
              <button
                type="button"
                disabled={wave.energy < 1}
                onClick={() => onRotateBattleRam(selectedBoardUnit.coord)}
                className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title={t(language, 'Rotate Ram direction mid-battle (1⚡)', '战中调整推土机朝向 (1⚡)')}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="font-mono-num">{t(language, 'Aim 1⚡', '转向 1⚡')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClearBoardSelection}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label={t(language, 'Close battle unit panel', '关闭')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Command Deck */}
      <div className="bg-[#121824]/95 border border-slate-700/90 rounded-xl p-2.5 shadow-[0_14px_30px_rgba(0,0,0,0.5)]">
        {/* Contextual Tutorial Hint */}
        {tutorialStep && (
          <div className="flex items-start gap-2 mb-2 rounded-lg border border-sky-500/60 bg-sky-950/60 px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-extrabold text-sky-200 leading-tight">
                {t(language, tutorialStep.titleEn, tutorialStep.titleZh)}
              </div>
              <div className="text-[10px] text-slate-300 leading-snug mt-0.5">
                {t(language, tutorialStep.bodyEn, tutorialStep.bodyZh)}
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissTutorial}
              className="shrink-0 p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label={t(language, 'Dismiss tutorial', '关闭引导')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Top Row: Energy + Reroll + Quick Merge + Start Wave / Battle Speed */}
        <div className={`flex flex-wrap items-center justify-between gap-1.5 ${isPrep ? 'mb-2' : 'mb-1'}`}>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-cyan-200 mr-1">
              <Zap className="w-3.5 h-3.5 fill-current text-cyan-400" />
              <span className="font-mono-num text-sm font-extrabold text-cyan-300">
                {wave.energy}
              </span>
              <span className="text-[11px] text-slate-400 font-mono-num">
                /{wave.maxEnergy}
              </span>
            </span>

            {isPrep && (
              <button
                type="button"
                disabled={!canReroll || bombTargeting}
                onClick={onRerollDraft}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold bg-slate-800 border border-slate-600 text-slate-100 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3 text-sky-400" />
                <span>
                  {wave.freeRerolls > 0
                    ? t(language, 'Free Roll', '免费刷新')
                    : `${wave.rerollCost}⚡`}
                </span>
              </button>
            )}

            {isPrep && quickMergeAction && (
              <button
                type="button"
                disabled={bombTargeting}
                onClick={onQuickMerge}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors shadow-[0_4px_12px_rgba(250,204,21,0.3)] cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                <span>
                  {t(
                    language,
                    `Merge ★${quickMergeAction.nextStar}`,
                    `一键合成 ★${quickMergeAction.nextStar}`
                  )}
                </span>
              </button>
            )}
          </div>

          {isPrep ? (
            <div className="flex items-center gap-1.5 ml-auto">
              {hasBombConsumable && (
                <button
                  type="button"
                  onClick={onToggleBombTargeting}
                  title={t(
                    language,
                    'Orbital Shell (Free): Click any tile to deal 4 DMG in 3×3!',
                    '定点轨道弹（免费道具）：点击棋盘任意格对 3×3 范围造成 4 点伤害！'
                  )}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    bombTargeting
                      ? 'bg-rose-500 border-rose-300 text-slate-950'
                      : 'bg-rose-950/85 border-rose-400 text-rose-100 hover:bg-rose-900'
                  }`}
                >
                  <Bomb className="w-3.5 h-3.5" />
                  <span>
                    {bombTargeting
                      ? t(language, 'Cancel', '取消投弹')
                      : t(language, 'Bomb Free', '投掷炸弹 免费')}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={bombTargeting}
                onClick={onStartWave}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors shadow-[0_6px_16px_rgba(16,185,129,0.28)] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{t(language, 'Start Wave', '开始交战')}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-xs font-mono-num font-bold text-fuchsia-300 whitespace-nowrap">
                {t(language, 'Hostiles:', '余敌:')} {remainingEnemies}
              </span>
              {isBattle && (
                <>
                  <button
                    type="button"
                    disabled={!bombTargeting && !canThrowBomb}
                    onClick={onToggleBombTargeting}
                    title={
                      hasBombConsumable
                        ? t(
                            language,
                            'Orbital Shell (Free): Click any tile to blast 3×3 for 4 DMG!',
                            '定点轨道弹（免费）：点击棋盘任意格对 3×3 范围造成 4 点轰炸伤害！'
                          )
                        : t(
                            language,
                            `Throw Tactical Bomb (${TACTICAL_BOMB_COST}⚡): Click any tile to blast 3×3 for 3 DMG & trigger fuel barrels!`,
                            `投掷战术炸弹 (${TACTICAL_BOMB_COST}⚡)：向棋盘任意位置投弹，对 3×3 范围造成 3 点伤害并可引爆燃料桶！`
                          )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      bombTargeting
                        ? 'bg-rose-500 border-rose-300 text-slate-950 shadow-[0_4px_12px_rgba(244,63,94,0.35)]'
                        : canThrowBomb
                        ? 'bg-orange-500 border-orange-300 text-slate-950 hover:bg-orange-400 shadow-[0_4px_12px_rgba(249,115,22,0.3)]'
                        : 'bg-slate-800 border-slate-700 text-slate-400 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <Bomb className="w-3.5 h-3.5" />
                    <span className="font-mono-num">
                      {bombTargeting
                        ? t(language, 'Cancel', '取消投弹')
                        : hasBombConsumable
                        ? t(language, 'Bomb Free', '炸弹 免费')
                        : t(language, `Bomb ${TACTICAL_BOMB_COST}⚡`, `投掷炸弹 ${TACTICAL_BOMB_COST}⚡`)}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={wave.coreSkillCooldown > 0 || bombTargeting}
                    onClick={onCoreShockwave}
                    title={t(
                      language,
                      'Core Shockwave (0⚡): 2 DMG, knockback & stun within 2 tiles of Core!',
                      '核心震荡波 (0⚡)：对核心周围2格敌军造成2伤、击退并眩晕1拍！'
                    )}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      wave.coreSkillCooldown === 0 && !bombTargeting
                        ? 'bg-cyan-400 border-cyan-300 text-slate-950 hover:bg-cyan-300 shadow-[0_4px_12px_rgba(34,211,238,0.3)]'
                        : 'bg-slate-800 border-slate-700 text-slate-400 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <Waves className="w-3.5 h-3.5" />
                    <span className="font-mono-num">
                      {wave.coreSkillCooldown === 0
                        ? t(language, 'Pulse 0⚡', '震荡波 0⚡')
                        : `CD ${wave.coreSkillCooldown}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSpeed}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      battleSpeed === 2
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span className="font-mono-num">{battleSpeed}×</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Next Wave Intel: enemy composition + threat tier (Prep phase only) */}
        {isPrep && waveIntel.totalEnemies > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap mb-2 px-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide shrink-0">
              {t(language, 'Next Wave Intel', '下一波敌情')}
            </span>
            {ENEMY_INTEL_ORDER.map((kind) => {
              const n = waveIntel.counts[kind];
              if (!n) return null;
              const copy = ENEMY_COPY[kind];
              const isBoss = kind === 'boss';
              return (
                <span
                  key={kind}
                  title={t(language, copy.descEn, copy.descZh)}
                  className={`inline-flex items-center gap-1 px-1.5 py-[2px] rounded border text-[10px] font-bold font-mono-num leading-none ${
                    isBoss
                      ? 'bg-fuchsia-950/80 border-fuchsia-500/70 text-fuchsia-200'
                      : 'bg-slate-800/80 border-slate-600/80 text-slate-200'
                  }`}
                >
                  {t(language, copy.nameEn, copy.nameZh)}
                  <span className={isBoss ? 'text-fuchsia-300' : 'text-cyan-300'}>×{n}</span>
                </span>
              );
            })}
            <span className="inline-flex items-center gap-1 px-1.5 py-[2px] rounded border border-amber-500/60 bg-amber-950/60 text-[10px] font-bold text-amber-200 leading-none">
              {t(language, 'HP', '血量')} {waveIntel.totalHp}
            </span>
            <span
              title={t(
                language,
                'Threat tier of the incoming wave',
                '来袭波次的威胁档位'
              )}
              className="inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded border border-rose-500/60 bg-rose-950/60 text-[10px] font-bold text-rose-200 leading-none"
            >
              {t(language, 'Threat', '威胁')}
              <span className="text-rose-300 tracking-tighter">
                {'★'.repeat(waveIntel.threat)}
                <span className="opacity-30">{'★'.repeat(4 - waveIntel.threat)}</span>
              </span>
            </span>
          </div>
        )}

        {/* 5 Draft Shop Cards (collapsed during Battle so the larger arena owns the viewport) */}
        {isPrep && (
        <div className="grid grid-cols-5 gap-1 sm:gap-1.5">
          {draft.map((card) => {
            const affordable = isPrep && !card.purchased && wave.energy >= card.cost;
            const isDragging = draggingDraftUid === card.uid;
            const isSelected = selectedDraftUid === card.uid;
            const hasTrayMergePartner =
              isPrep &&
              !card.purchased &&
              card.star < 3 &&
              draft.some(
                (other) =>
                  other.uid !== card.uid &&
                  !other.purchased &&
                  other.unitType === card.unitType &&
                  other.star === card.star
              );
            const isMergePartner =
              isPrep &&
              !card.purchased &&
              activeDraftSource !== null &&
              activeDraftSource.uid !== card.uid &&
              activeDraftSource.unitType === card.unitType &&
              activeDraftSource.star === card.star &&
              card.star < 3;
            const unitCopy = UNIT_COPY[card.unitType];

            return (
              <div
                key={card.uid}
                data-draft-uid={card.purchased ? undefined : card.uid}
                className="relative h-[86px] sm:h-[92px]"
              >
                <button
                  type="button"
                  disabled={
                    bombTargeting ||
                    card.purchased ||
                    (!affordable && !isMergePartner && !hasTrayMergePartner)
                  }
                  onPointerDown={(e) => onDraftPointerDown(e, card)}
                  title={`${t(language, unitCopy.nameEn, unitCopy.nameZh)}: ${t(
                    language,
                    unitCopy.descEn,
                    unitCopy.descZh
                  )}`}
                  className={`w-full h-full rounded-lg border bg-gradient-to-b from-[#1E2636] to-[#151C28] flex flex-col items-center justify-center gap-0.5 pt-2 pb-1 transition-all duration-150 touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${getUnitAccentBorder(
                    card.unitType,
                    isSelected,
                    isMergePartner,
                    affordable,
                    hasTrayMergePartner
                  )} ${
                    card.purchased
                      ? 'opacity-20 cursor-default'
                      : isDragging
                      ? 'opacity-35 scale-95'
                      : isSelected
                      ? '-translate-y-0.5 shadow-[0_8px_18px_rgba(0,0,0,0.45)] cursor-pointer'
                      : affordable || isMergePartner || hasTrayMergePartner
                      ? 'hover:-translate-y-0.5 cursor-grab active:cursor-grabbing shadow-[0_4px_10px_rgba(0,0,0,0.3)]'
                      : 'cursor-not-allowed'
                  }`}
                >
                  <UnitSilhouetteSvg
                    unitType={card.unitType}
                    direction={card.direction}
                    star={card.star}
                    className="w-9 h-9 sm:w-10 sm:h-10 pointer-events-none"
                  />

                  <span className="text-[11px] font-bold text-slate-100 leading-none pointer-events-none truncate max-w-[92%]">
                    {t(language, unitCopy.shortEn, unitCopy.shortZh)}
                  </span>

                  <span
                    className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold pointer-events-none font-mono-num ${
                      affordable || card.purchased ? 'text-cyan-300' : 'text-rose-300/85'
                    }`}
                  >
                    <Zap className="w-2.5 h-2.5 fill-current" />
                    {card.cost}
                  </span>
                </button>

                {/* Star tier badge on every active card */}
                {!card.purchased && (
                  <span
                    className={`pointer-events-none absolute top-1 left-1 px-1 py-[1px] rounded text-[9px] font-extrabold leading-none ${
                      card.star === 3
                        ? 'bg-amber-400/25 border border-amber-400 text-amber-300'
                        : card.star === 2
                        ? 'bg-sky-400/20 border border-sky-400/70 text-sky-300'
                        : 'bg-slate-800/90 border border-slate-600/80 text-slate-300'
                    }`}
                  >
                    {'★'.repeat(card.star)}
                  </span>
                )}

                {isMergePartner && (
                  <span className="pointer-events-none absolute bottom-1 inset-x-1 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black text-center leading-none shadow">
                    {t(language, `MERGE ★${card.star + 1}`, `合成 ★${card.star + 1}`)}
                  </span>
                )}

                {card.unitType === 'ram' &&
                  (affordable || hasTrayMergePartner) &&
                  !isDragging &&
                  !isMergePartner && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRotateDraft(card.uid);
                      }}
                      aria-label={t(language, 'Rotate push direction', '旋转推挤方向')}
                      title={t(language, 'Rotate (R)', '旋转方向 (R)')}
                      className="absolute top-1 right-1 w-6 h-6 rounded bg-amber-400 hover:bg-amber-300 border border-slate-900 text-slate-950 flex items-center justify-center shadow cursor-pointer z-10"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  )}
              </div>
            );
          })}
        </div>
        )}

        <div className="mt-1.5 text-center text-[10px] text-slate-400 font-mono-num">
          {bombTargeting
            ? t(
                language,
                'Bomb Aiming: Click any tile on the battlefield to detonate a 3×3 blast!',
                '投弹瞄准中：点击棋盘任意格即可投掷 3×3 范围炸弹！'
              )
            : isPrep
            ? t(
                language,
                'Drag matching cards together OR onto matching towers on the grid to MERGE ★1→★2→★3!',
                '同星同款卡片可直接拖到一起合成升星！也可拖到棋盘同款炮塔上合并，或点上方「一键合成」！'
              )
            : isBattle
            ? t(
                language,
                `Tap tower to Overclock/Repair, click enemy to Focus (+1 DMG), or Throw Bomb (${TACTICAL_BOMB_COST}⚡)! (${wave.killsSinceEnergy}/5 kills → +1⚡)`,
                `战中点炮塔超频/修复、点敌军集火 (+1伤)，或点「投掷炸弹 ${TACTICAL_BOMB_COST}⚡」手动轰炸！（击杀充能 ${wave.killsSinceEnergy}/5 → +1⚡）`
              )
            : t(language, 'Wave cleared — advancing...', '波次肃清，准备下一波...')}
        </div>
      </div>
    </div>
  );
};
