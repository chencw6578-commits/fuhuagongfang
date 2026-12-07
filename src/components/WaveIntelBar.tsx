import React from 'react';
import { AlertTriangle, Compass, Skull, Sparkles } from 'lucide-react';
import { ENEMY_COPY, t } from '../game/i18n';
import type { EnemyKind, Language } from '../game/types';
import type { WaveIntel } from '../game/waveIntel';

const ENEMY_ACCENT: Record<EnemyKind, string> = {
  spore: 'text-lime-300',
  thorn: 'text-amber-300',
  hive: 'text-fuchsia-300',
  husk: 'text-orange-300',
  wisp: 'text-cyan-300',
  warden: 'text-sky-300',
  boss: 'text-rose-300',
};

const ENEMY_DOT: Record<EnemyKind, string> = {
  spore: 'bg-lime-400',
  thorn: 'bg-amber-400',
  hive: 'bg-fuchsia-400',
  husk: 'bg-orange-400',
  wisp: 'bg-cyan-400',
  warden: 'bg-sky-400',
  boss: 'bg-rose-500',
};

const SIDE_LABEL: Record<string, [string, string]> = {
  north: ['North', '北侧'],
  south: ['South', '南侧'],
  east: ['East', '东侧'],
  west: ['West', '西侧'],
  multi: ['Multiple Sides', '多方向'],
};

const HINT_LABEL: Record<string, [string, string]> = {
  swarm: ['Swarm — spam cheap fast towers', '虫潮 — 用廉价快速塔压制'],
  armored: ['Armored — bring heavy damage', '重甲 — 需要高单发伤害'],
  spawner: ['Spawner — kill it early', '母巢 — 优先点掉'],
  flyer: ['Flyers — they ignore walls', '飞行 — 无视岩壁，需覆盖'],
  breacher: ['Breakers — they chew shields', '破盾 — 会拆塔，需护甲'],
  boss: ['BOSS WAVE', 'BOSS 波次'],
};

interface WaveIntelBarProps {
  intel: WaveIntel;
  approachSide: 'north' | 'south' | 'east' | 'west' | 'multi';
  language: Language;
}

export const WaveIntelBar: React.FC<WaveIntelBarProps> = ({
  intel,
  approachSide,
  language,
}) => {
  const sideLabel = SIDE_LABEL[approachSide] ?? SIDE_LABEL.multi;
  const hint = intel.hint ? HINT_LABEL[intel.hint] : null;

  return (
    <div className="bg-[#151E2E] border border-slate-600 rounded-xl px-3 py-2 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Compass className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
          <span className="text-[11px] font-bold text-white truncate">
            {t(language, 'Wave Intel', '敌情')}
            <span className="text-slate-400 font-mono-num">
              {' '}
              {intel.wave}/{intel.totalWaves}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {intel.bossId && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-950 border border-rose-500 text-[10px] font-bold text-rose-200">
              <Skull className="w-3 h-3" />
              BOSS
            </span>
          )}
          <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] font-bold text-cyan-200 whitespace-nowrap">
            {t(language, sideLabel[0], sideLabel[1])}
          </span>
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {intel.entries.map((entry) => (
          <span key={entry.kind} className="inline-flex items-center gap-1 text-[11px]">
            <span className={`w-1.5 h-1.5 rounded-full ${ENEMY_DOT[entry.kind]}`} />
            <span className={`font-mono-num font-bold ${ENEMY_ACCENT[entry.kind]}`}>
              {entry.count}×
            </span>
            <span className="text-slate-300 truncate">
              {t(
                language,
                ENEMY_COPY[entry.kind].nameEn,
                ENEMY_COPY[entry.kind].nameZh
              )}
            </span>
          </span>
        ))}
        {intel.entries.length === 0 && (
          <span className="text-[11px] text-slate-400">
            {t(language, 'No incoming units', '本波无敌军')}
          </span>
        )}
      </div>

      {hint && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-200">
          {intel.hint === 'boss' ? (
            <AlertTriangle className="w-3 h-3 shrink-0" />
          ) : (
            <Sparkles className="w-3 h-3 shrink-0" />
          )}
          <span className="truncate">{t(language, hint[0], hint[1])}</span>
        </div>
      )}
    </div>
  );
};
