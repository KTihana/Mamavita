import React from 'react';
import { Home, Utensils, Pill, Flower2, Camera } from 'lucide-react';
import { ActiveTab } from '../types';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenScanner: () => void;
  lowStockCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenScanner,
  lowStockCount,
}) => {
  const item = (tab: ActiveTab, label: string, Icon: typeof Home, badge = false) => {
    const isActive = activeTab === tab;
    return (
      <button
        type="button"
        onClick={() => onSelectTab(tab)}
        aria-label={label}
        className={`relative h-[60px] w-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
          isActive ? 'text-[#14281c]' : 'text-[#8a998f]'
        }`}
      >
        <span
          className={`w-[50px] h-[30px] rounded-[15px] flex items-center justify-center transition-colors ${
            isActive ? 'bg-[#d3eba5] text-[#2f6b2a]' : 'bg-transparent'
          }`}
        >
          <Icon className="w-[21px] h-[21px] shrink-0" strokeWidth={2} />
        </span>
        <span className="text-[11px] font-bold leading-none">{label}</span>
        {badge && (
          <span className="absolute top-1.5 left-1/2 ml-2.5 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
        )}
      </button>
    );
  };

  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 w-full bg-white/92 backdrop-blur-xl border-t border-[#14281c]/8 shadow-[0_-8px_28px_rgba(20,40,28,0.1)] pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5 items-center w-full max-w-[640px] mx-auto px-2 h-[72px]">
        {item('danas', 'Danas', Home)}
        {item('prehrana', 'Prehrana', Utensils)}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onOpenScanner}
            className="-mt-7 w-16 h-16 rounded-full text-white flex items-center justify-center border-[6px] border-[#f4f6f1] shadow-[0_12px_26px_rgba(47,122,42,0.45)] active:scale-95 transition-transform"
            style={{ background: 'linear-gradient(145deg, #7cc23a, #2f7a2a)' }}
            aria-label="Pametni skener"
          >
            <Camera className="w-7 h-7" strokeWidth={2} />
          </button>
        </div>
        {item('tablete', 'Tablete', Pill, lowStockCount > 0)}
        {item('njega', 'Njega', Flower2)}
      </div>
    </nav>
  );
};
