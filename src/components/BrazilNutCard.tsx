import React from 'react';
import { Check } from 'lucide-react';

interface BrazilNutCardProps {
  done: boolean;
  onToggle: () => void;
}

export const BrazilNutCard: React.FC<BrazilNutCardProps> = ({ done, onToggle }) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full fresh-card p-[18px] flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
    >
      <div className="flex items-center gap-3">
        <div className="w-[42px] h-[42px] rounded-[15px] bg-[#f6ecdc] text-[#8a5a1c] flex items-center justify-center shrink-0">
          <svg
            className="w-5 h-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3c4 0 7 4 7 9 0 5-3 9-7 9s-7-4-7-9c0-5 3-9 7-9zM12 3c-2 3-2 15 0 18" />
          </svg>
        </div>
        <div>
          <h3 className="text-[16px] font-extrabold text-[#14281c]">Brazilski orah</h3>
          <p className="text-[12.5px] font-semibold text-[#6b7b70]">
            {done
              ? '1 orah pojeden (≈ 95 µg selena) ✓'
              : '1 orah dnevno za štitnjaču i imunitet'}
          </p>
        </div>
      </div>
      <span
        className={`w-[40px] h-[40px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
          done
            ? 'bg-[#14281c] border-[#14281c] text-white'
            : 'border-[#d5ddd2] text-transparent'
        }`}
      >
        <Check className="w-5 h-5" strokeWidth={2.8} />
      </span>
    </button>
  );
};
