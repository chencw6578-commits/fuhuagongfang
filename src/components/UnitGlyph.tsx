import React from 'react';
import { BossId, Direction, EnemyKind, UnitType } from '../game/types';
import { getCutoutSpriteUrl, useSpriteAssetVersion } from '../services/spriteAssets';

interface UnitSilhouetteProps {
  unitType: UnitType;
  direction?: Direction;
  star?: 1 | 2 | 3;
  className?: string;
}

const DIR_ANGLE: Record<Direction, number> = {
  up: -90,
  right: 0,
  down: 90,
  left: 180,
};

const BOSS_FILTER: Record<BossId, string> = {
  blight_matriarch: 'none',
  thorn_carapace: 'hue-rotate(-35deg) saturate(1.15)',
  plague_wind: 'hue-rotate(-110deg) brightness(1.08)',
  shield_breaker: 'hue-rotate(125deg) saturate(1.2)',
};

export const UnitSilhouetteSvg: React.FC<UnitSilhouetteProps> = ({
  unitType,
  direction = 'right',
  star = 1,
  className = 'w-10 h-10',
}) => {
  useSpriteAssetVersion();
  const spriteUrl = getCutoutSpriteUrl(unitType);
  const rotationDeg = unitType === 'ram' ? DIR_ANGLE[direction] : 0;

  if (spriteUrl) {
    return (
      <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
        {star >= 2 && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-lg border ${
              star === 3 ? 'border-amber-400/90 shadow-[0_0_8px_rgba(250,204,21,0.35)]' : 'border-sky-400/75 border-dashed'
            }`}
          />
        )}
        <img
          src={spriteUrl}
          alt={unitType}
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-[92%] h-[92%] object-contain drop-shadow-[0_3px_5px_rgba(0,0,0,0.75)] select-none"
          style={rotationDeg !== 0 ? { transform: `rotate(${rotationDeg}deg)` } : undefined}
        />
      </div>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {star >= 2 && (
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="12"
          fill="none"
          stroke={star === 3 ? '#FDE047' : '#38BDF8'}
          strokeWidth={star === 3 ? '2.5' : '1.8'}
          strokeDasharray={star === 3 ? undefined : '5 4'}
          opacity="0.85"
        />
      )}

      {unitType === 'ram' && (
        <g transform={`translate(32 32) rotate(${DIR_ANGLE[direction]}) translate(-32 -32)`}>
          <rect x="10" y="13" width="30" height="8" rx="2.5" fill="#1F2937" stroke="#FACC15" strokeWidth="1.5" />
          <rect x="10" y="43" width="30" height="8" rx="2.5" fill="#1F2937" stroke="#FACC15" strokeWidth="1.5" />
          <path d="M12 20 L38 20 L42 25 L42 39 L38 44 L12 44 Z" fill="#EAB308" stroke="#422006" strokeWidth="2.2" />
          <path d="M46 12 Q56 32 46 52 L52 50 Q60 32 52 14 Z" fill="#FDE047" stroke="#422006" strokeWidth="2" />
        </g>
      )}

      {unitType === 'flank' && (
        <g>
          <polygon
            points="32,17 45,24.5 45,39.5 32,47 19,39.5 19,24.5"
            fill="#16A34A"
            stroke="#052E16"
            strokeWidth="2.2"
          />
          <circle cx="32" cy="32" r="8" fill="#4ADE80" stroke="#052E16" strokeWidth="1.8" />
        </g>
      )}

      {unitType === 'pulse' && (
        <g>
          <path d="M25 48 L28 18 L36 18 L39 48 Z" fill="#0284C7" stroke="#082F49" strokeWidth="2" />
          <circle cx="32" cy="18" r="7" fill="#38BDF8" stroke="#082F49" strokeWidth="2" />
        </g>
      )}

      {unitType === 'blast' && (
        <g>
          <rect x="16" y="42" width="32" height="10" rx="3" fill="#475569" stroke="#0F172A" strokeWidth="2" />
          <path d="M24 44 L28 16 L36 16 L40 44 Z" fill="#E11D48" stroke="#4C0519" strokeWidth="2.2" />
          <ellipse cx="32" cy="16" rx="6" ry="3" fill="#FDA4AF" stroke="#4C0519" strokeWidth="1.8" />
        </g>
      )}
    </svg>
  );
};

interface EnemySilhouetteProps {
  kind: EnemyKind;
  bossId?: BossId;
  hp?: number;
  className?: string;
}

export const EnemySilhouetteSvg: React.FC<EnemySilhouetteProps> = ({
  kind,
  bossId,
  hp,
  className = 'w-10 h-10',
}) => {
  useSpriteAssetVersion();
  const spriteUrl = getCutoutSpriteUrl(kind);

  if (spriteUrl) {
    return (
      <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
        <img
          src={spriteUrl}
          alt={kind === 'boss' ? bossId || 'boss' : kind}
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.8)] select-none"
          style={kind === 'boss' && bossId ? { filter: BOSS_FILTER[bossId] } : undefined}
        />
        {typeof hp === 'number' && kind !== 'boss' && (
          <span className="pointer-events-none absolute -bottom-0.5 left-1/2 -translate-x-1/2 px-1 rounded bg-slate-950/90 border border-slate-700/80 text-[10px] font-extrabold font-mono text-white leading-tight">
            {hp}
          </span>
        )}
      </div>
    );
  }

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {kind === 'spore' && (
        <g>
          {/* 6 skittering legs */}
          <path d="M18 24 L9 18 M16 32 L7 32 M18 40 L9 46 M46 24 L55 18 M48 32 L57 32 M46 40 L55 46" stroke="#C084FC" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="32" cy="24" rx="11" ry="12" fill="#7E22CE" stroke="#2E1065" strokeWidth="2" />
          <circle cx="32" cy="36" r="12" fill="#A855F7" stroke="#2E1065" strokeWidth="2" />
          <circle cx="27" cy="40" r="2.8" fill="#FDE047" />
          <circle cx="37" cy="40" r="2.8" fill="#FDE047" />
          <path d="M26 47 L30 53 M38 47 L34 53" stroke="#E9D5FF" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'thorn' && (
        <g>
          {/* Armored side spines */}
          <path d="M15 22 L7 16 L17 29 M14 35 L6 38 L16 42 M49 22 L57 16 L47 29 M50 35 L58 38 L48 42" fill="#5B21B6" stroke="#DDD6FE" strokeWidth="1.4" />
          {/* Segmented beetle carapace */}
          <path d="M20 14 L32 8 L44 14 L48 34 L38 52 L26 52 L16 34 Z" fill="#4C1D95" stroke="#DDD6FE" strokeWidth="2" />
          <path d="M20 26 Q32 22 44 26 M19 36 Q32 32 45 36" fill="none" stroke="#A78BFA" strokeWidth="1.8" />
          <circle cx="26" cy="46" r="2.5" fill="#F9A8D4" />
          <circle cx="38" cy="46" r="2.5" fill="#F9A8D4" />
        </g>
      )}
      {kind === 'husk' && (
        <g>
          {/* Twin scythe blades */}
          <path d="M22 36 Q10 42 14 54 Q22 48 25 41 Z" fill="#FDA4AF" stroke="#4C0519" strokeWidth="1.8" />
          <path d="M42 36 Q54 42 50 54 Q42 48 39 41 Z" fill="#FDA4AF" stroke="#4C0519" strokeWidth="1.8" />
          {/* Stalker carapace */}
          <path d="M24 12 L40 12 L46 28 L38 44 L26 44 L18 28 Z" fill="#9F1239" stroke="#FECDD3" strokeWidth="2" />
          <circle cx="27" cy="36" r="2.8" fill="#FEF08A" />
          <circle cx="37" cy="36" r="2.8" fill="#FEF08A" />
        </g>
      )}
      {kind === 'boss' && (
        <g>
          <path d="M14 26 L6 18 M12 36 L4 36 M50 26 L58 18 M52 36 L60 36" stroke="#F0ABFC" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M20 10 L44 10 L50 32 L38 54 L26 54 L14 32 Z" fill="#701A75" stroke="#F5D0FE" strokeWidth="2.2" />
          <circle cx="24" cy="24" r="5" fill="#F472B6" />
          <circle cx="40" cy="24" r="5" fill="#F472B6" />
          <circle cx="27" cy="44" r="3" fill="#FBBF24" />
          <circle cx="37" cy="44" r="3" fill="#FBBF24" />
        </g>
      )}
      {kind === 'wisp' && (
        <g>
          <path d="M8 22 Q20 10 31 28 Q18 36 8 22 Z" fill="#38BDF8" opacity="0.72" stroke="#E0F2FE" strokeWidth="1.5" />
          <path d="M56 22 Q44 10 33 28 Q46 36 56 22 Z" fill="#38BDF8" opacity="0.72" stroke="#E0F2FE" strokeWidth="1.5" />
          <path d="M14 34 Q22 30 30 38 Q20 44 14 34 Z" fill="#22D3EE" opacity="0.65" />
          <path d="M50 34 Q42 30 34 38 Q44 44 50 34 Z" fill="#22D3EE" opacity="0.65" />
          <ellipse cx="32" cy="32" rx="7" ry="15" fill="#0891B2" stroke="#CFFAFE" strokeWidth="2" />
          <circle cx="29" cy="41" r="2.2" fill="#FEF08A" />
          <circle cx="35" cy="41" r="2.2" fill="#FEF08A" />
        </g>
      )}
      {kind === 'warden' && (
        <g>
          <circle cx="32" cy="32" r="25" fill="rgba(34, 211, 238, 0.14)" stroke="#22D3EE" strokeWidth="2" strokeDasharray="6 3" />
          <path d="M18 22 L10 18 M16 32 L8 32 M18 42 L10 46 M46 22 L54 18 M48 32 L56 32 M46 42 L54 46" stroke="#5EEAD4" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="32" cy="31" rx="15" ry="17" fill="#0F766E" stroke="#99F6E4" strokeWidth="2" />
          <line x1="32" y1="16" x2="32" y2="47" stroke="#134E4A" strokeWidth="2.2" />
          <path d="M25 46 L28 54 M39 46 L36 54" stroke="#FACC15" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {kind === 'hive' && (
        <g>
          <path d="M16 48 Q20 20 32 14 Q44 20 48 48 Z" fill="#4A044E" stroke="#E879F9" strokeWidth="2" />
          <circle cx="25" cy="34" r="6" fill="#C026D3" stroke="#FAE8FF" strokeWidth="1.4" />
          <circle cx="39" cy="34" r="6" fill="#C026D3" stroke="#FAE8FF" strokeWidth="1.4" />
          <circle cx="32" cy="24" r="6.5" fill="#D946EF" stroke="#FAE8FF" strokeWidth="1.4" />
        </g>
      )}
      {typeof hp === 'number' && kind !== 'boss' && (
        <text
          x="32"
          y="58"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          fill="#FFFFFF"
          stroke="#090D16"
          strokeWidth="2.6"
          paintOrder="stroke"
          fontFamily="JetBrains Mono, monospace"
        >
          {hp}
        </text>
      )}
    </svg>
  );
};

