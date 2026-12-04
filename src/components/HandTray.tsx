import React from 'react';
import { ArrowLeftRight, Ban, Check, Inbox, Lock, Repeat, RotateCw, X } from 'lucide-react';
import { countEmptyCells } from '../game/engine';
import { ENCHANT_COPY, t, UNIT_COPY } from '../game/i18n';
import { Board, HandTile, Language, TileEnchantment, UnitType } from '../game/types';
import { UnitSilhouetteSvg } from './UnitGlyph';

interface HandTrayProps {
  hand: HandTile[];
  heldTile: HandTile | null;
  holdUsedThisTurn: boolean;
  holdHovered: boolean;
  holdSlotRef: React.RefObject<HTMLButtonElement | null>;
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
  onDiscardTile: (tileUid: string) => void;
  onHoldSlotClick: () => void;
  onToggleSwapMode: () => void;
}

function getEnchantChipStyle(enchant: TileEnchantment): string {
  if (enchant === 'bomb') return 'bg-rose-950/90 border-rose-500/60 text-rose-200';
  if (enchant === 'gilded') return 'bg-amber-950/90 border-amber-400/60 text-amber-200';
  if (enchant === 'glass') return 'bg-sky-950/90 border-sky-400/60 text-sky-200';
  return 'bg-purple-950/90 border-purple-400/60 text-purple-200';
}

function getUnitAccentBorder(unitType: UnitType, isSelected: boolean): string {
  if (!isSelected) return 'border-slate-700/80 hover:border-slate-500';
  if (unitType === 'ram') return 'border-yellow-400 ring-2 ring-yellow-400/35';
  if (unitType === 'flank') return 'border-emerald-400 ring-2 ring-emerald-400/35';
  if (unitType === 'pulse') return 'border-sky-400 ring-2 ring-sky-400/35';
  return 'border-rose-400 ring-2 ring-rose-400/35';
}

export const HandTray: React.FC<HandTrayProps> = ({
  hand,
  heldTile,
  holdUsedThisTurn,
  holdHovered,
  holdSlotRef,
  board,
  core,
  draggingUid,
  selectedUid,
  bombTargeting,
  swapsRemaining,
  swapMode,
  swapHasSource,
  language,
  onTilePointerDown,
  onRotateTile,
  onDiscardTile,
  onHoldSlotClick,
  onToggleSwapMode,
}) => {
  const hasEmptyCell = countEmptyCells(board, core) > 0;
  const hasSelectedHandTile = Boolean(
    selectedUid && hand.some((p) => p.uid === selectedUid && !p.placed)
  );
  const canDepositSelected = hasSelectedHandTile && !holdUsedThisTurn && !bombTargeting;
  const isHeldDragging = Boolean(heldTile && draggingUid === heldTile.uid);
  const isHeldSelected = Boolean(heldTile && selectedUid === heldTile.uid);

  const selectedTile =
    selectedUid && heldTile?.uid === selectedUid
      ? heldTile
      : hand.find((p) => p.uid === selectedUid && !p.placed) ?? null;

  const playableLeft =
    hand.filter((p) => !p.placed).length + (heldTile && !heldTile.placed ? 1 : 0);

  return (
    <div className="w-[min(94vw,448px)] lg:w-[460px] min-w-[272px] flex flex-col gap-1.5">
      {/* Lower-Mid Compact Tactical Assist Strip: Hold Vault + Swap + Context Hint */}
      <div className="grid grid-cols-[1fr_1fr] gap-1.5 bg-[#121824]/95 border border-slate-700/80 rounded-xl p-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.4)]">
        {/* Hold Vault Button */}
        <button
          ref={holdSlotRef}
          type="button"
          disabled={bombTargeting}
          onPointerDown={(e) => {
            if (heldTile && !canDepositSelected) {
              onTilePointerDown(e, heldTile);
            }
          }}
          onClick={() => {
            if (canDepositSelected || (!heldTile && !holdUsedThisTurn) || heldTile) {
              onHoldSlotClick();
            }
          }}
          className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition-all select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            holdHovered
              ? 'border-sky-400 bg-sky-950/60 text-sky-100'
              : canDepositSelected
              ? 'border-sky-400/80 bg-sky-900/40 hover:bg-sky-900/60 text-sky-100 cursor-pointer'
              : isHeldDragging
              ? 'opacity-40 border-slate-700 bg-slate-900'
              : isHeldSelected
              ? 'border-amber-400 bg-slate-800 ring-1 ring-amber-400/40 text-slate-100 cursor-pointer'
              : heldTile
              ? 'border-slate-600 bg-[#1B2434] hover:border-slate-400 text-slate-100 cursor-grab active:cursor-grabbing'
              : 'border-slate-700/80 bg-[#161D2B] text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 pointer-events-none">
            {heldTile ? (
              <UnitSilhouetteSvg
                unitType={heldTile.unitType}
                direction={heldTile.direction}
                enchant={heldTile.enchant}
                className="w-7 h-7 shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded border border-dashed border-slate-600 bg-slate-900/60 flex items-center justify-center shrink-0">
                <Inbox className="w-3.5 h-3.5 text-slate-400" />
              </div>
            )}
            <div className="min-w-0 text-left">
              <div className="text-[11px] font-bold leading-tight text-slate-100 truncate">
                {heldTile
                  ? t(language, UNIT_COPY[heldTile.unitType].shortEn, UNIT_COPY[heldTile.unitType].shortZh)
                  : canDepositSelected
                  ? t(language, 'Store Selected', '点击存入暂存')
                  : t(language, 'Hold Vault', '战术暂存槽')}
              </div>
              <div className="text-[10px] font-medium text-slate-400 leading-tight truncate">
                {heldTile?.enchant
                  ? t(
                      language,
                      ENCHANT_COPY[heldTile.enchant].shortEn,
                      ENCHANT_COPY[heldTile.enchant].shortZh
                    )
                  : holdUsedThisTurn
                  ? t(language, 'Locked this turn', '本回合已暂存')
                  : t(language, 'Drag / tap to swap', '拖入或点击换牌')}
              </div>
            </div>
          </div>
          <span className="shrink-0 text-slate-400 pointer-events-none">
            {holdUsedThisTurn ? (
              <Lock className="w-3.5 h-3.5 text-amber-400/80" />
            ) : (
              <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
            )}
          </span>
        </button>

        {/* Tactical Swap Button */}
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
            <div
              className={`w-7 h-7 rounded border flex items-center justify-center shrink-0 ${
                swapMode
                  ? 'border-sky-400 bg-sky-950 text-sky-300'
                  : swapsRemaining > 0
                  ? 'border-slate-600 bg-slate-900 text-sky-300'
                  : 'border-slate-800 bg-slate-900/50 text-slate-600'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </div>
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
          <span
            className={`font-mono-num text-xs font-extrabold px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-700 shrink-0 ${
              swapsRemaining > 0 ? 'text-sky-300' : 'text-slate-500'
            }`}
          >
            {swapsRemaining}
          </span>
        </button>
      </div>

      {/* Bottom Hand Dispatch Console */}
      <div className="bg-[#121824]/95 border border-slate-700/90 rounded-xl p-2 shadow-[0_14px_30px_rgba(0,0,0,0.5)]">
        <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium px-1 mb-1.5">
          <span>
            {selectedTile?.unitType === 'ram'
              ? t(
                  language,
                  'Swipe on board or tap ↻ to aim push direction',
                  '在棋盘滑动或点 ↻ 调整重锤朝向'
                )
              : selectedTile
              ? t(
                  language,
                  'Tap highlighted cell on battlefield to deploy',
                  '点击战场空位部署，或直接拖放落子'
                )
              : t(language, 'Tactical Dispatch Hand', '战术手牌调度台')}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {selectedTile?.unitType === 'ram' && (
              <button
                type="button"
                onClick={() => onRotateTile(selectedTile.uid)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/70 text-amber-200 text-[10px] font-bold hover:bg-amber-500/30 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span>{t(language, 'Rotate (R)', '旋转 (R)')}</span>
              </button>
            )}
            <span className="font-mono-num text-slate-300 font-bold">
              {playableLeft}/3
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {hand.map((tile) => {
            if (tile.placed) {
              return (
                <div
                  key={tile.uid}
                  className="h-[74px] sm:h-[82px] rounded-lg bg-[#0E141E] border border-slate-800 flex flex-col items-center justify-center gap-1 select-none"
                >
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span className="text-[11px] text-slate-500 font-semibold">
                    {t(language, 'Deployed', '已部署')}
                  </span>
                </div>
              );
            }

            const isDragging = draggingUid === tile.uid;
            const isSelected = selectedUid === tile.uid;
            const unitCopy = UNIT_COPY[tile.unitType];

            return (
              <div key={tile.uid} className="relative h-[74px] sm:h-[82px]">
                <button
                  type="button"
                  disabled={bombTargeting || !hasEmptyCell}
                  onPointerDown={(e) => onTilePointerDown(e, tile)}
                  title={`${t(language, unitCopy.nameEn, unitCopy.nameZh)}: ${t(
                    language,
                    unitCopy.descEn,
                    unitCopy.descZh
                  )}`}
                  className={`w-full h-full rounded-lg border bg-gradient-to-b from-[#1E2636] to-[#151C28] flex flex-col items-center justify-center gap-0.5 pt-2 pb-1 transition-all duration-150 touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${getUnitAccentBorder(
                    tile.unitType,
                    isSelected
                  )} ${
                    isDragging
                      ? 'opacity-35 scale-95'
                      : isSelected
                      ? '-translate-y-0.5 shadow-[0_8px_18px_rgba(0,0,0,0.45)] cursor-pointer'
                      : hasEmptyCell
                      ? 'hover:-translate-y-0.5 cursor-grab active:cursor-grabbing shadow-[0_4px_10px_rgba(0,0,0,0.3)]'
                      : 'border-rose-700/80 opacity-75 cursor-not-allowed'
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

                  {!hasEmptyCell && (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-rose-400 pointer-events-none">
                      <Ban className="w-2.5 h-2.5" />
                      {t(language, 'Full', '已满')}
                    </span>
                  )}
                </button>

                {/* Rotate trigger for Ram Titan */}
                {tile.unitType === 'ram' && hasEmptyCell && !isDragging && (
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

                {/* Discard trigger: sell the card for +2 gold (uses hold budget) */}
                {!holdUsedThisTurn && hasEmptyCell && !isDragging && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDiscardTile(tile.uid);
                    }}
                    aria-label={t(language, 'Discard for 2 gold', '弃牌换 2 金币')}
                    title={t(language, 'Discard +2g (uses Hold budget)', '弃牌 +2g（占用暂存额度）')}
                    className="absolute bottom-1 right-1 px-1 h-5 rounded bg-slate-800 hover:bg-emerald-600 border border-slate-600 text-slate-300 hover:text-white text-[9px] font-bold flex items-center gap-0.5 shadow cursor-pointer z-10"
                  >
                    <X className="w-2.5 h-2.5" />
                    2g
                  </button>
                )}

                {/* Enchantment marker */}
                {tile.enchant && hasEmptyCell && !isDragging && (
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
      </div>
    </div>
  );
};
