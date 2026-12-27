import React from 'react';
import { Droplets } from 'lucide-react';

interface WaterCardProps {
  glasses: number;
  goal: number;
  onChangeWater: (delta: number) => void;
}

const WaterGlassSvg: React.FC<{ filled: boolean; isNext: boolean; idx: number }> = ({
  filled,
  isNext,
  idx,
}) => {
  const gradId = `waterGrad-${idx}`;
  return (
    <svg
      viewBox="0 0 44 54"
      className="w-10 h-12 block mx-auto transition-transform duration-200"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#63c5ff" />
          <stop offset="100%" stopColor="#1e88e5" />
        </linearGradient>
      </defs>

      {/* Glass outer body */}
      <path
        d="M6 6 L10.5 46 C11 49.2 13.5 51 16.8 51 L27.2 51 C30.5 51 33 49.2 33.5 46 L38 6 Z"
        fill={filled ? '#e8f6ff' : '#f4f8fb'}
        stroke={filled ? '#2b95e8' : isNext ? '#7cc4fa' : '#cbd9e6'}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Water fill inside glass */}
      {filled && (
        <>
          <path
            d="M8.8 18 C14 15.5 20 20.5 26 18 C30 16.5 33 17.5 35.2 18.2 L32.2 45.2 C31.8 47.6 29.8 49 27 49 L17 49 C14.2 49 12.2 47.6 11.8 45.2 Z"
            fill={`url(#${gradId})`}
          />
          {/* Water surface sheen */}
          <ellipse cx="22" cy="18.2" rx="12.6" ry="2.2" fill="#9be0ff" fillOpacity="0.65" />
          {/* Glass reflection highlight */}
          <path
            d="M12.5 13 L14.8 43"
            stroke="#ffffff"
            strokeOpacity="0.55"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )}

      {/* Subtle plus sign on the next empty glass */}
      {!filled && isNext && (
        <g stroke="#2f9bf0" strokeWidth="2.2" strokeLinecap="round">
          <line x1="22" y1="24" x2="22" y2="34" />
          <line x1="17" y1="29" x2="27" y2="29" />
        </g>
      )}

      {/* Top rim ellipse */}
      <ellipse
        cx="22"
        cy="6"
        rx="16"
        ry="2.6"
        fill={filled ? '#f0f9ff' : '#ffffff'}
        stroke={filled ? '#2b95e8' : isNext ? '#7cc4fa' : '#cbd9e6'}
        strokeWidth="1.8"
      />
    </svg>
  );
};

export const WaterCard: React.FC<WaterCardProps> = ({ glasses, goal, onChangeWater }) => {
  const dropsCount = Math.max(4, Math.min(12, goal));
  const colsClass =
    dropsCount <= 8 ? 'grid-cols-4' : dropsCount <= 10 ? 'grid-cols-5' : 'grid-cols-6';

  function handleGlassClick(idx: number) {
    const target = idx + 1;
    if (target === glasses) {
      // tapping the last filled glass empties it
      onChangeWater(-1);
    } else {
      onChangeWater(target - glasses);
    }
  }

  return (
    <div className="fresh-card p-[18px] space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-[42px] h-[42px] rounded-[15px] bg-[#e5f3ff] text-[#2f9bf0] flex items-center justify-center shrink-0">
            <Droplets className="w-5 h-5" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[16px] font-extrabold text-[#14281c]">Unos vode</h3>
            <p className="text-[12.5px] font-semibold text-[#6b7b70]">
              {glasses} / {goal} čaša ({(glasses * 250).toLocaleString('hr-HR')} ml)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeWater(-1)}
            className="w-10 h-10 rounded-full bg-[#f4f6f1] font-extrabold text-lg text-[#14281c] active:scale-95 transition-transform"
            aria-label="Smanji vodu"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => onChangeWater(1)}
            className="w-10 h-10 rounded-full bg-[#2f9bf0] text-white font-extrabold text-lg active:scale-95 transition-transform"
            aria-label="Dodaj čašu vode"
          >
            +
          </button>
        </div>
      </div>

      {/* Visual interactive water glasses grid */}
      <div className={`grid ${colsClass} gap-y-2.5 gap-x-1 pt-0.5`}>
        {Array.from({ length: dropsCount }).map((_, idx) => {
          const filled = idx < glasses;
          const isNext = idx === glasses;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleGlassClick(idx)}
              aria-label={`Čaša ${idx + 1} (${filled ? 'popijena' : 'prazna'})`}
              className="flex flex-col items-center justify-center py-1 rounded-2xl active:scale-90 transition-transform"
            >
              <WaterGlassSvg filled={filled} isNext={isNext} idx={idx} />
            </button>
          );
        })}
      </div>
    </div>
  );
};
