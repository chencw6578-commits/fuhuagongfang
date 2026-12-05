import React from 'react';
import { Gem, Repeat, RotateCw, Zap } from 'lucide-react';
import { getUnitEnergyCost } from '../game/engine';
import { ENCHANT_COPY, t, UNIT_COPY } from '../game/i18n';
import { Board, HandTile, Language, TileEnchantment, UnitType, WavePhase } from '../game/types';
import { UnitSilhouetteSvg } from './UnitGlyph';

interface HandTrayProps {
  hand: HandTile[];
  energy: number;
  maxEnergy: number;
  phase: WavePhase;
  riftHp: number | null;
  riftMaxHp: number;
  surgeCount: number;
  board: Board;
  core: { r: number; c: number };
  draggingUid: string | null;
  selectedUid: string | null;
  bombTargeting: boolean;
  swapsRemaining: number;
  swapMode: boolean;
  swapHasSource: boolean;
  language: Language;
  onTilePointerDown: (e: React.PointerEvent<HTMLButtonElement>, tile: HandTile) => void;
  onRotateTile: (tileUid: string) => void;
  onToggleSwapMode: () => void;
}

function getEnchantChipStyle(enchant: TileEnchantment): string {
  if (enchant === 'bomb') return 'bg-rose-950/90 border-rose-500/60 text-rose-200';
  if (enchant === 'gilded') return 'bg-amber-950/90 border-amber-400/60 text-amber-200';
  if (enchant === 'glass') return 'bg-sky-950/90 border-sky-400/60 text-sky-200';
  return 'bg-purple-950/90 border-purple-400/60 text-purple-200';
}

function getUnitAccentBorder(unitType: UnitType, isSelected: boolean, affordable: boolean): string {
  if (!affordable) return 'border-slate-800 opacity-45';
  if (!isSelected) return 'border-slate-700/80 hover:border-slate-500';
  if (unitType === 'ram') return 'border-yellow-400 ring-2 ring-yellow-400/35';
  if (unitType === 'flank') return 'border-emerald-400 ring-2 ring-emerald-400/35';
  if (unitType === 'pulse') return 'border-sky-400 ring-2 ring-sky-400/35';
  return 'border-rose-400 ring-2 ring-rose-400/35';
}

export const HandTray: React.FC<HandTrayProps> = ({
  hand,
  energy,
  maxEnergy,
  phase,
  riftHp,
  riftMaxHp,
  surgeCount,
  board: _board,
  core: _core,
  draggingUid,
  selectedUid,
  bombTargeting,
  swapsRemaining,
  swapMode,
  swapHasSource,
  language,
  onTilePointerDown,
  onRotateTile,
  onToggleSwapMode,
}) => {
  const isDeploy = phase === 'DEPLOY';
  const selectedTile = selectedUid ? hand.find((p) => p.uid === selectedUid) ?? null : null;

  return (
    <div className="w-[min(94vw,448px)] lg:w-[460px] min-w-[272px] flex flex-col gap-1.5">
      {/* Swap + Assault controls */}
      <div className="grid grid-cols-[1fr_1.35fr] gap-1.5 bg-[#121824]/95 border border-slate-700/80 rounded-xl p-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.4)]">
        <button
          type="button"
          disabled={bombTargeting || swapsRemaining <= 0}
          onClick={onToggleSwapMode}
          className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            swapMode
              ? 'border-sky-400 bg-sky-900/60 ring-1 ring-sky-400/50 text-sky-100 cursor-pointer'
              : swapsRemaining > 0
              ? 'border-slate-600 bg-[#1B2434] hover:border-sky-400/80 text-slate-100 cursor-pointer'
              : 'border-slate-800 bg-[#141A26] text-slate-500 opacity-65 cursor-not-allowed'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Repeat className="w-4 h-4 shrink-0" />
            <div className="min-w-0 text-left">
              <div className="text-[11px] font-bold leading-tight truncate">
                {swapMode
                  ? t(language, 'Cancel Swap', '取消换位')
                  : t(language, 'Tactical Swap', '棋盘换位')}
              </div>
              <div className="text-[10px] font-medium text-slate-400 leading-tight truncate">
                {swapMode
                  ? swapHasSource
                    ? t(language, 'Tap neighbor', '点相邻格交换')
                    : t(language, 'Pick any unit/blight', '选任意友军/腐化')
                  : t(language, 'Adjacent 2 tiles', '相邻两格互换')}
              </div>
            </div>
          </div>
          <span className="font-mono-num text-xs font-extrabold px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-700 shrink-0">
            {swapsRemaining}
          </span>
        </button>

        <div
          className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border flex flex-col justify-center gap-1 select-none ${
            riftHp !== null && riftHp <= Math.ceil(riftMaxHp / 2)
              ? 'border-rose-400/80 bg-rose-950/50 text-rose-100'
              : isDeploy
              ? 'border-fuchsia-500/50 bg-fuchsia-950/35 text-fuchsia-100'
              : 'border-slate-700 bg-slate-900/70 text-slate-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold leading-none">
              <Gem className="w-3.5 h-3.5 shrink-0" />
              {t(language, 'Blight Matriarch', '腐化母体')}
            </span>
            <span className="font-mono-num text-[11px] font-extrabold leading-none">
              {riftHp === null ? '—' : `${riftHp}/${riftMaxHp}`}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                riftHp !== null && riftHp <= Math.ceil(riftMaxHp / 2)
                  ? 'bg-rose-400 animate-pulse'
                  : 'bg-fuchsia-400'
              }`}
              style={{
                width: `${riftHp !== null ? Math.max(0, Math.min(100, (riftHp / Math.max(1, riftMaxHp)) * 100)) : 0}%`,
              }}
            />
          </div>
          <div
            className={`text-[10px] leading-tight truncate ${
              riftHp !== null && riftHp <= Math.ceil(riftMaxHp / 2)
                ? 'text-rose-200 font-bold'
                : isDeploy
                ? 'text-fuchsia-200/80'
                : 'text-slate-500'
            }`}
          >
            {riftHp === null
              ? t(language, 'Matriarch slain — stage clearing', '母体已击杀 · 结算中')
              : riftHp <= Math.ceil(riftMaxHp / 2)
              ? t(language, 'MOTHER ENRAGED · corruption spreads faster', '母体狂暴 · 蔓延加快')
              : surgeCount > 0
              ? t(language, `Surge ×${surgeCount} · +2 energy refill`, `涌潮 ×${surgeCount} · 自动 +2 能量`)
              : t(language, 'Tap corruption to strike · units make energy', '点腐化格打击 · 单位会产能量')}
          </div>
        </div>
      </div>

      {/* Energy + unit deployment console */}
      <div className="bg-[#121824]/95 border border-slate-700/90 rounded-xl p-2 shadow-[0_14px_30px_rgba(0,0,0,0.5)]">
        <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium px-1 mb-1.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-cyan-200">
            <Zap className="w-3.5 h-3.5 fill-current" />
            {t(language, 'Energy', '能量')}
          </span>
          <span className="font-mono-num text-cyan-300 font-extrabold">
            {energy}/{maxEnergy}
          </span>
        </div>

        {/* Energy meter */}
        <div className="mb-2 h-1.5 w-full rounded bg-slate-900 border border-slate-700 overflow-hidden">
          <div
            className="h-full bg-cyan-400 transition-all duration-300"
            style={{ width: `${maxEnergy > 0 ? Math.min(100, (energy / maxEnergy) * 100) : 0}%` }}
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {hand.map((tile) => {
            const cost = getUnitEnergyCost(tile.unitType);
            const affordable = isDeploy && energy >= cost;
            const isDragging = draggingUid === tile.uid;
            const isSelected = selectedUid === tile.uid;
            const unitCopy = UNIT_COPY[tile.unitType];

            return (
              <div key={tile.uid} className="relative h-[78px] sm:h-[86px]">
                <button
                  type="button"
                  disabled={bombTargeting || !affordable}
                  onPointerDown={(e) => onTilePointerDown(e, tile)}
                  title={`${t(language, unitCopy.nameEn, unitCopy.nameZh)}: ${t(
                    language,
                    unitCopy.descEn,
                    unitCopy.descZh
                  )}`}
                  className={`w-full h-full rounded-lg border bg-gradient-to-b from-[#1E2636] to-[#151C28] flex flex-col items-center justify-center gap-0.5 pt-2 pb-1 transition-all duration-150 touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${getUnitAccentBorder(
                    tile.unitType,
                    isSelected,
                    affordable
                  )} ${
                    isDragging
                      ? 'opacity-35 scale-95'
                      : isSelected
                      ? '-translate-y-0.5 shadow-[0_8px_18px_rgba(0,0,0,0.45)] cursor-pointer'
                      : affordable
                      ? 'hover:-translate-y-0.5 cursor-grab active:cursor-grabbing shadow-[0_4px_10px_rgba(0,0,0,0.3)]'
                      : 'cursor-not-allowed'
                  }`}
                >
                  <UnitSilhouetteSvg
                    unitType={tile.unitType}
                    direction={tile.direction}
                    enchant={tile.enchant}
                    className="w-9 h-9 sm:w-10 sm:h-10 pointer-events-none"
                  />

                  <span className="text-[11px] font-bold text-slate-100 leading-none pointer-events-none truncate max-w-[92%]">
                    {t(language, unitCopy.shortEn, unitCopy.shortZh)}
                  </span>

                  <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-cyan-300 pointer-events-none">
                    <Zap className="w-2.5 h-2.5 fill-current" />
                    {cost}
                  </span>
                </button>

                {tile.unitType === 'ram' && affordable && !isDragging && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRotateTile(tile.uid);
                    }}
                    aria-label={t(language, 'Rotate push direction', '旋转推挤方向')}
                    title={t(language, 'Rotate (R)', '旋转方向 (R)')}
                    className="absolute top-1 right-1 w-6 h-6 rounded bg-amber-400 hover:bg-amber-300 border border-slate-900 text-slate-950 flex items-center justify-center shadow cursor-pointer z-10"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                )}

                {tile.enchant && affordable && !isDragging && (
                  <span
                    className={`pointer-events-none absolute top-1 left-1 px-1 py-[1px] rounded border text-[9px] font-bold leading-none ${getEnchantChipStyle(
                      tile.enchant
                    )}`}
                  >
                    {t(
                      language,
                      ENCHANT_COPY[tile.enchant].shortEn,
                      ENCHANT_COPY[tile.enchant].shortZh
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {selectedTile && isDeploy && (
          <div className="mt-1.5 text-center text-[10px] text-slate-400">
            {selectedTile.unitType === 'ram'
              ? t(
                  language,
                  'Swipe on board (or tap ↻) to aim the push, then tap a cell',
                  '在棋盘滑动（或点 ↻）调整重锤朝向，再点空位部署'
                )
              : t(
                  language,
                  'Tap a highlighted cell to deploy — foes act right after each deploy',
                  '点击高亮空位部署 · 每次部署后腐化立即行动'
                )}
          </div>
        )}
      </div>
    </div>
  );
};
