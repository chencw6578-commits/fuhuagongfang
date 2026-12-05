import React from 'react';
import { Play, Repeat, RotateCw, Zap } from 'lucide-react';
import { getUnitEnergyCost } from '../game/engine';
import { ENCHANT_COPY, t, UNIT_COPY } from '../game/i18n';
import { Board, HandTile, Language, TileEnchantment, UnitType, WavePhase } from '../game/types';
import { UnitSilhouetteSvg } from './UnitGlyph';

interface HandTrayProps {
  hand: HandTile[];
  energy: number;
  maxEnergy: number;
  phase: WavePhase;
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
  onStartAssault: () => void;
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
  onStartAssault,
}) => {
  const isDeploy = phase === 'DEPLOY';
  const energyExhausted = isDeploy && energy < 2;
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

        <button
          type="button"
          disabled={!isDeploy}
          onClick={onStartAssault}
          className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border flex items-center justify-center gap-2 font-extrabold transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            !isDeploy
              ? 'border-slate-700 bg-slate-900 text-slate-500 cursor-not-allowed'
              : energyExhausted
              ? 'border-amber-300 bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer shadow-[0_0_22px_rgba(245,158,11,0.6)] ring-2 ring-amber-300/70 animate-pulse'
              : 'border-amber-400 bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer shadow-[0_0_16px_rgba(245,158,11,0.35)]'
          }`}
        >
          <Play className="w-4 h-4 fill-current" />
          <span className={energyExhausted ? 'text-xs' : 'text-sm'}>
            {energyExhausted
              ? t(language, 'Energy Spent · Assault', '能量已用尽 · 开战')
              : t(language, 'Start Assault', '开战')}
          </span>
        </button>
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

        {energyExhausted && (
          <div className="mb-2 px-2 py-1.5 rounded-md bg-amber-500/15 border border-amber-400/50 text-[10.5px] leading-snug text-amber-200 font-semibold">
            {energy > 0
              ? t(
                  language,
                  `Energy spent — assault now to convert ${energy} energy into ${energy * 2} gold.`,
                  `能量已用尽 — 现在开战，剩余 ${energy} 点能量折算为 ${energy * 2} 金币。`
                )
              : t(
                  language,
                  'Out of energy — tap Assault to resolve this wave.',
                  '能量已用尽 — 点「开战」结算本波。'
                )}
          </div>
        )}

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
                  'Tap a highlighted cell to deploy · Space to start assault',
                  '点击高亮空位部署 · 空格键开战'
                )}
          </div>
        )}
      </div>
    </div>
  );
};
