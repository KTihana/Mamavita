import React from 'react';
import { Droplets } from 'lucide-react';

interface WaterCardProps {
  glasses: number;
  goal: number;
  onChangeWater: (delta: number) => void;
}

export const WaterCard: React.FC<WaterCardProps> = ({ glasses, goal, onChangeWater }) => {
  const dropsCount = Math.max(4, Math.min(12, goal));

  return (
    <div className="fresh-card p-[18px] space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-[42px] h-[42px] rounded-[15px] bg-[#e5f3ff] text-[#2f9bf0] flex items-center justify-center shrink-0">
            <Droplets className="w-5 h-5" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[16px] font-extrabold text-[#14281c]">Unos vode</h3>
            <p className="text-[12.5px] font-semibold text-[#6b7b70]">
              {glasses} / {goal} čaša ({glasses * 250} ml)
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
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${dropsCount}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: dropsCount }).map((_, idx) => (
          <i
            key={idx}
            className={`block h-2 rounded-full transition-colors ${
              idx < glasses ? 'bg-[#2f9bf0]' : 'bg-[#e6f2fd]'
            }`}
          />
        ))}
      </div>
    </div>
  );
};
