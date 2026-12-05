import React from 'react';
import { BlightKind, Direction, TileEnchantment, UnitType } from '../game/types';

interface UnitSilhouetteProps {
  unitType: UnitType;
  direction?: Direction;
  enchant?: TileEnchantment;
  className?: string;
}

const DIR_ANGLE: Record<Direction, number> = {
  up: -90,
  right: 0,
  down: 90,
  left: 180,
};

export const UnitSilhouetteSvg: React.FC<UnitSilhouetteProps> = ({
  unitType,
  direction = 'right',
  enchant,
  className = 'w-10 h-10',
}) => {
  const enchantStroke =
    enchant === 'bomb'
      ? '#FB7185'
      : enchant === 'gilded'
      ? '#FACC15'
      : enchant === 'glass'
      ? '#38BDF8'
      : enchant === 'prism'
      ? '#C084FC'
      : null;

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {enchantStroke && (
        <g
          fill="none"
          stroke={enchantStroke}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.9"
        >
          <path d="M6 16 v-6 h6" />
          <path d="M48 10 h6 v6" />
          <path d="M54 48 v6 h-6" />
          <path d="M16 54 h-6 v-6" />
        </g>
      )}

      {unitType === 'ram' && (
        <g transform={`translate(32 32) rotate(${DIR_ANGLE[direction]}) translate(-32 -32)`}>
          {/* Tracked treads */}
          <rect x="10" y="13" width="30" height="8" rx="2.5" fill="#1F2937" stroke="#FACC15" strokeWidth="1.5" />
          <rect x="10" y="43" width="30" height="8" rx="2.5" fill="#1F2937" stroke="#FACC15" strokeWidth="1.5" />
          {/* Tread cleats */}
          <path d="M16 13v8M24 13v8M32 13v8M16 43v8M24 43v8M32 43v8" stroke="#64748B" strokeWidth="1.5" />
          {/* Armored engineering hull */}
          <path d="M12 20 L38 20 L42 25 L42 39 L38 44 L12 44 Z" fill="#EAB308" stroke="#422006" strokeWidth="2.2" />
          <rect x="16" y="25" width="16" height="14" rx="2" fill="#FEF08A" stroke="#713F12" strokeWidth="1.5" />
          {/* Hydraulic pistons */}
          <rect x="40" y="24" width="6" height="4" fill="#94A3B8" stroke="#1E293B" strokeWidth="1" />
          <rect x="40" y="36" width="6" height="4" fill="#94A3B8" stroke="#1E293B" strokeWidth="1" />
          {/* Front curved heavy ram blade */}
          <path d="M46 12 Q56 32 46 52 L52 50 Q60 32 52 14 Z" fill="#FDE047" stroke="#422006" strokeWidth="2" />
          {/* Push directional chevron */}
          <path d="M21 28 L27 32 L21 36" fill="none" stroke="#422006" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {unitType === 'flank' && (
        <g>
          {/* Armored tripod legs */}
          <path d="M32 12 L27 24 L37 24 Z" fill="#14532D" stroke="#86EFAC" strokeWidth="1.2" />
          <path d="M14 44 L26 36 L22 46 Z" fill="#14532D" stroke="#86EFAC" strokeWidth="1.2" />
          <path d="M50 44 L38 36 L42 46 Z" fill="#14532D" stroke="#86EFAC" strokeWidth="1.2" />
          {/* Hex sentinel turret core */}
          <polygon
            points="32,17 45,24.5 45,39.5 32,47 19,39.5 19,24.5"
            fill="#16A34A"
            stroke="#052E16"
            strokeWidth="2.2"
          />
          <circle cx="32" cy="32" r="8" fill="#4ADE80" stroke="#052E16" strokeWidth="1.8" />
          <circle cx="32" cy="32" r="3.5" fill="#ECFDF5" />
          {/* Crosshair ticks */}
          <path d="M32 14v5M32 45v5M14 32h5M45 32h5" stroke="#BBF7D0" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {unitType === 'pulse' && (
        <g>
          {/* Stabilizer fins */}
          <path d="M15 44 L23 30 L27 46 Z" fill="#0369A1" stroke="#082F49" strokeWidth="1.8" />
          <path d="M49 44 L41 30 L37 46 Z" fill="#0369A1" stroke="#082F49" strokeWidth="1.8" />
          {/* Pylon tower body */}
          <path d="M25 48 L28 18 L36 18 L39 48 Z" fill="#0284C7" stroke="#082F49" strokeWidth="2" />
          {/* Tight emitter rings hugging the top sphere (no full-cell halo) */}
          <circle cx="32" cy="18" r="10" fill="none" stroke="#7DD3FC" strokeWidth="1.4" opacity="0.65" />
          <circle cx="32" cy="18" r="13" fill="none" stroke="#38BDF8" strokeWidth="1" opacity="0.35" />
          {/* Top arc emitter sphere */}
          <circle cx="32" cy="18" r="7" fill="#38BDF8" stroke="#082F49" strokeWidth="2" />
          <circle cx="32" cy="18" r="3.2" fill="#F0F9FF" />
          {/* Ortho energy prongs */}
          <path d="M32 7v4M20 18h4M40 18h4" stroke="#BAE6FD" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {unitType === 'blast' && (
        <g>
          {/* Fuse cord + spark */}
          <path d="M36 18 Q42 10 49 13" fill="none" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="50" cy="13" r="4" fill="#F97316" />
          <circle cx="50" cy="13" r="1.8" fill="#FEF9C3" />
          {/* Flask collar */}
          <rect x="26" y="16" width="12" height="6" rx="1.5" fill="#475569" stroke="#0F172A" strokeWidth="1.8" />
          {/* Alchemical bomb sphere */}
          <circle cx="32" cy="36" r="16" fill="#E11D48" stroke="#4C0519" strokeWidth="2.4" />
          <circle cx="32" cy="36" r="9" fill="#FB7185" opacity="0.65" />
          <circle cx="27" cy="31" r="3.5" fill="#FFE4E6" opacity="0.9" />
          {/* Hazard ring */}
          <path d="M22 38 Q32 45 42 38" fill="none" stroke="#881337" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

interface BlightSilhouetteProps {
  kind: BlightKind;
  hp?: number;
  className?: string;
}

export const BlightSilhouetteSvg: React.FC<BlightSilhouetteProps> = ({
  kind,
  hp = 1,
  className = 'w-10 h-10',
}) => {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {kind === 'spore' && (
        <g>
          <path d="M16 42 Q22 30 32 34 Q42 30 48 42 Q38 50 32 46 Q26 50 16 42 Z" fill="#581C87" />
          <circle cx="32" cy="32" r="14" fill="#7E22CE" stroke="#2E1065" strokeWidth="2.2" />
          <circle cx="27" cy="27" r="4" fill="#D8B4FE" />
          <circle cx="38" cy="34" r="3" fill="#C084FC" />
          <circle cx="29" cy="39" r="2.2" fill="#E9D5FF" />
        </g>
      )}
      {kind === 'thorn' && (
        <g>
          <polygon
            points="32,8 41,19 54,20 46,32 52,46 38,45 32,56 26,45 12,46 18,32 10,20 23,19"
            fill="#4C1D95"
            stroke="#1E0B3B"
            strokeWidth="2.2"
          />
          <polygon points="32,16 44,32 32,48 20,32" fill="#7C3AED" stroke="#DDD6FE" strokeWidth="1.5" />
          <text
            x="32"
            y="36"
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fill="#FFFFFF"
            fontFamily="JetBrains Mono, monospace"
          >
            {hp}
          </text>
        </g>
      )}
      {kind === 'husk' && (
        <g>
          <path
            d="M18 50 Q14 34 24 28 Q20 14 34 18 Q48 12 46 26 Q56 32 48 44 Q44 54 32 52 Q22 56 18 50 Z"
            fill="#3F0D2B"
            stroke="#1B040F"
            strokeWidth="2.2"
          />
          <circle cx="26" cy="30" r="4.5" fill="#F43F5E" stroke="#881337" strokeWidth="1.4" />
          <circle cx="40" cy="34" r="3.4" fill="#FB7185" stroke="#881337" strokeWidth="1.2" />
          <path d="M24 44 Q32 48 44 42" stroke="#FB7185" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <text
            x="32"
            y="26"
            textAnchor="middle"
            fontSize="12"
            fontWeight="800"
            fill="#FDA4AF"
            fontFamily="JetBrains Mono, monospace"
          >
            {hp}
          </text>
        </g>
      )}
      {kind === 'rift' && (
        <g>
          <polygon
            points="32,4 40,14 52,12 50,24 60,32 50,40 52,52 40,50 32,60 24,50 12,52 14,40 4,32 14,24 12,12 24,14"
            fill="#3B0764"
            stroke="#E879F9"
            strokeWidth="2"
          />
          <ellipse cx="32" cy="32" rx="8" ry="13" fill="#09010F" stroke="#F0ABFC" strokeWidth="1.5" />
          <path d="M32 20 L29 32 L32 44 L35 32 Z" fill="#F5D0FE" />
          <text
            x="32"
            y="36"
            textAnchor="middle"
            fontSize="13"
            fontWeight="800"
            fill="#FFFFFF"
            fontFamily="JetBrains Mono, monospace"
          >
            {hp}
          </text>
        </g>
      )}
      {kind === 'hive' && (
        <g>
          <path d="M14 48 L22 20 L32 10 L42 20 L50 48 Z" fill="#3B0764" stroke="#1E0638" strokeWidth="2.2" />
          <circle cx="32" cy="32" r="11" fill="#A855F7" stroke="#F3E8FF" strokeWidth="1.8" />
          <text
            x="32"
            y="37"
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fill="#FFFFFF"
            fontFamily="JetBrains Mono, monospace"
          >
            {hp}
          </text>
        </g>
      )}
    </svg>
  );
};
