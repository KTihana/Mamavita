import React, { useState } from 'react';
import { Coffee, Plus, Check, Trash2, X } from 'lucide-react';
import { MealEntry, TeaItem, TEA_TIME_LABELS } from '../types';
import { POPULAR_TEAS, suggestTeaTiming } from '../data/teas';

interface TeaCardProps {
  teas: TeaItem[];
  todayMeals: MealEntry[];
  dateKey: string;
  onAddTea: (tea: Omit<TeaItem, 'id' | 'createdAt'>) => void;
  onDeleteTea: (teaId: string) => void;
  onDrinkTea: (tea: TeaItem) => void;
}

export const TeaCard: React.FC<TeaCardProps> = ({
  teas,
  todayMeals,
  onAddTea,
  onDeleteTea,
  onDrinkTea,
}) => {
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');

  const liveSuggestion = draftName.trim().length > 0 ? suggestTeaTiming(draftName) : null;

  function handleSaveTea(nameToAdd?: string) {
    const clean = (nameToAdd ?? draftName).trim();
    if (!clean) return;
    // Avoid duplicates by case-insensitive name
    if (teas.some((t) => t.name.toLowerCase() === clean.toLowerCase())) {
      setDraftName('');
      setAdding(false);
      return;
    }
    const info = suggestTeaTiming(clean);
    onAddTea({
      name: clean,
      suggestedTime: info.suggestedTime,
      suggestionReason: info.suggestionReason,
      micros: info.micros,
    });
    setDraftName('');
    setAdding(false);
  }

  function countTodayForTea(tea: TeaItem): number {
    const label = `Čaj: ${tea.name}`.toLowerCase();
    return todayMeals.filter((m) => m.name.toLowerCase() === label).length;
  }

  return (
    <div className="fresh-card p-[18px] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="w-[42px] h-[42px] rounded-[15px] bg-[#e9f4d8] text-[#2f6b2a] flex items-center justify-center shrink-0">
            <Coffee className="w-5 h-5" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[16px] font-extrabold text-[#14281c]">Moji čajevi</h3>
            <p className="text-[12px] font-semibold text-[#6b7b70]">
              Preporuka kad ih piti · klik dodaje u prehranu
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAdding(!adding)}
          className="h-9 px-3 rounded-full bg-[#14281c] text-white text-xs font-extrabold flex items-center gap-1 active:scale-95 transition-transform shrink-0"
        >
          {adding ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {adding ? 'Zatvori' : 'Dodaj'}
        </button>
      </div>

      {/* Add Tea Form */}
      {adding && (
        <div className="rounded-2xl bg-[#f4f7f0] p-3 space-y-2.5">
          <div className="flex gap-2 min-w-0">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveTea();
              }}
              placeholder="Upiši naziv čaja (npr. Kamilica, Kopriva...)"
              className="flex-1 min-w-0 w-full bg-white rounded-xl px-3 py-2 text-xs font-bold text-[#14281c] outline-none focus:ring-2 focus:ring-[#3f8a2a]"
              autoFocus
            />
            <button
              type="button"
              onClick={() => handleSaveTea()}
              disabled={!draftName.trim()}
              className="px-3.5 py-2 rounded-xl bg-[#2f6b2a] text-white text-xs font-extrabold shrink-0 disabled:opacity-40"
            >
              Spremi
            </button>
          </div>

          {liveSuggestion && (
            <div className="text-[11.5px] font-semibold text-[#2f6b2a] bg-white rounded-xl px-3 py-2">
              <strong>
                Preporuka: {TEA_TIME_LABELS[liveSuggestion.suggestedTime].emoji}{' '}
                {TEA_TIME_LABELS[liveSuggestion.suggestedTime].label}
              </strong>{' '}
              — {liveSuggestion.suggestionReason}
            </div>
          )}

          <div>
            <p className="text-[11px] font-bold text-[#6b7b70] mb-1.5">Brzi odabir:</p>
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_TEAS.filter(
                (p) => !teas.some((t) => t.name.toLowerCase() === p.toLowerCase())
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleSaveTea(preset)}
                  className="px-2.5 py-1 rounded-full bg-white text-[11px] font-bold text-[#14281c] border border-[#14281c]/8 active:scale-95 transition-transform"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* User's Tea List */}
      {teas.length === 0 ? (
        !adding && (
          <p className="text-[12.5px] font-medium text-[#6b7b70]">
            Dodaj svoje omiljene čajeve (npr. kamilica, zeleni čaj, kopriva) — dobit ćeš savjet kad je najbolje vrijeme za svaki.
          </p>
        )
      ) : (
        <div className="divide-y divide-[#14281c]/8">
          {teas.map((tea) => {
            const count = countTodayForTea(tea);
            const slotInfo = TEA_TIME_LABELS[tea.suggestedTime];
            return (
              <div key={tea.id} className="py-2.5 first:pt-0.5 last:pb-0 flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <b className="text-[14px] font-extrabold text-[#14281c]">{tea.name}</b>
                    <span className="px-2 py-0.5 rounded-full bg-[#e4f2c3] text-[10.5px] font-extrabold text-[#2f6b2a]">
                      {slotInfo.emoji} {slotInfo.label}
                    </span>
                  </div>
                  <p className="text-[11.5px] font-medium text-[#6b7b70] mt-0.5 leading-snug">
                    {tea.suggestionReason}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onDrinkTea(tea)}
                  className={`h-9 px-3 rounded-full text-xs font-extrabold flex items-center gap-1 shrink-0 active:scale-95 transition-transform ${
                    count > 0
                      ? 'bg-[#e4f2c3] text-[#2f6b2a]'
                      : 'bg-[#14281c] text-white'
                  }`}
                >
                  {count > 0 ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  {count > 0 ? `${count}× danas` : 'Popila'}
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteTea(tea.id)}
                  aria-label={`Ukloni ${tea.name}`}
                  className="w-7 h-7 rounded-full text-[#6b7b70] hover:text-red-600 flex items-center justify-center shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
