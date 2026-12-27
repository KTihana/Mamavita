import React, { useRef, useState } from 'react';
import { Mic, MicOff, Utensils, BookOpen, Loader2, Check, X } from 'lucide-react';
import { MealEntry, MealType, MEAL_TYPE_LABELS, MICRONUTRIENT_DEFS } from '../types';
import { analyzeMealText, MealAnalysisResult } from '../services/gemini';
import { scaleMicros } from '../services/storage';
import { startCroatianSpeech, VoiceSession } from '../services/speech';

interface DailyJournalCardProps {
  dateKey: string;
  journalText: string;
  apiKey: string;
  onUpdateJournal: (text: string) => void;
  onAddMealFromVoice: (meal: Omit<MealEntry, 'id' | 'createdAt'>) => void;
  onGoToSettings: () => void;
}

function defaultMealTypeForNow(): MealType {
  const h = new Date().getHours();
  if (h < 11) return 'dorucak';
  if (h < 16) return 'rucak';
  if (h < 21) return 'vecera';
  return 'meduobrok';
}

export const DailyJournalCard: React.FC<DailyJournalCardProps> = ({
  dateKey,
  journalText,
  apiKey,
  onUpdateJournal,
  onAddMealFromVoice,
  onGoToSettings,
}) => {
  const [listening, setListening] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);
  const [suggestion, setSuggestion] = useState<MealAnalysisResult | null>(null);
  const [suggestedGrams, setSuggestedGrams] = useState(200);
  const [suggestedMealType, setSuggestedMealType] = useState<MealType>(defaultMealTypeForNow);
  const [showMacroEditors, setShowMacroEditors] = useState(false);
  const sessionRef = useRef<VoiceSession | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const journalTextRef = useRef(journalText);
  journalTextRef.current = journalText;

  async function toggleVoice() {
    setStatusMsg(null);
    if (listening) {
      sessionRef.current?.stop();
      sessionRef.current = null;
      setListening(false);
      return;
    }

    setListening(true);
    const session = await startCroatianSpeech({
      onTranscript: (transcript) => {
        const cur = journalTextRef.current.trim();
        onUpdateJournal(cur ? `${cur} ${transcript}` : transcript);
      },
      onError: (msg) => {
        setStatusMsg(msg);
      },
      onEnd: () => {
        sessionRef.current = null;
        setListening(false);
      },
    });
    sessionRef.current = session;
  }

  async function handleEstimateMeal() {
    const text = journalText.trim();
    if (!text) return;
    setAiLoading(true);
    setStatusMsg(null);
    setStatusIsError(false);
    setSuggestion(null);
    setShowMacroEditors(false);
    try {
      const res = await analyzeMealText(text, apiKey);
      setSuggestion(res);
      setSuggestedGrams(res.grams || 200);
      setSuggestedMealType(defaultMealTypeForNow());
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setStatusIsError(true);
      if (msg === 'MISSING_API_KEY') {
        setStatusMsg('Za procjenu obroka unesi Gemini ključ u Postavkama.');
      } else {
        setStatusMsg(msg || 'Nije uspjela procjena obroka. Pokušaj ponovno.');
      }
    } finally {
      setAiLoading(false);
    }
  }

  function handleConfirmSuggestion() {
    if (!suggestion) return;
    const baseG = suggestion.grams || 200;
    const factor = suggestedGrams / baseG;
    const finalCalories = Math.round((suggestion.calories || 0) * factor);

    onAddMealFromVoice({
      date: dateKey,
      mealType: suggestedMealType,
      name: suggestion.mealName.trim() || 'Obrok',
      grams: suggestedGrams,
      calories: finalCalories,
      protein: Math.round((suggestion.protein || 0) * factor * 10) / 10,
      carbs: Math.round((suggestion.carbs || 0) * factor * 10) / 10,
      fat: Math.round((suggestion.fat || 0) * factor * 10) / 10,
      fiber: Math.round((suggestion.fiber || 0) * factor * 10) / 10,
      micros: scaleMicros(suggestion.micros, factor),
      ingredientsText: suggestion.ingredientsSummary,
    });

    setSuggestion(null);
    setShowMacroEditors(false);
    setStatusIsError(false);
    journalTextRef.current = '';
    onUpdateJournal('');
    if (textareaRef.current) {
      textareaRef.current.value = '';
      textareaRef.current.blur();
    }
    setStatusMsg(`Dodano u prehranu: ${suggestion.mealName} (${finalCalories} kcal) ✓`);
  }

  function handleDismissSuggestion() {
    setSuggestion(null);
  }

  return (
    <div className="fresh-card p-[18px] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-[38px] h-[38px] rounded-[13px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[16px] font-extrabold text-[#14281c]">Moj dan</h3>
            <p className="text-[12px] font-semibold text-[#6b7b70]">
              Napiši ili reci što si jela — dobit ćeš prijedlog kalorija
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleVoice}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-95 shrink-0 ${
            listening
              ? 'bg-red-500 text-white animate-pulse'
              : 'bg-[#14281c] text-white'
          }`}
          aria-label={listening ? 'Zaustavi snimanje' : 'Snimi glasom'}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
      </div>

      {/* Textarea */}
      <textarea
        ref={textareaRef}
        rows={3}
        value={journalText}
        onChange={(e) => {
          onUpdateJournal(e.target.value);
          if (statusMsg) setStatusMsg(null);
        }}
        placeholder={
          listening
            ? 'Slušam te... govori na hrvatskom 🎤'
            : 'Npr. Popila sam kavu s mlijekom, pojela dva kuhana jaja i šnitu kruha...'
        }
        className="w-full rounded-2xl bg-[#f4f6f1] px-3.5 py-2.5 text-[13.5px] font-medium text-[#14281c] placeholder:text-[#6b7b70]/70 outline-none focus:ring-2 focus:ring-[#3f8a2a] resize-none select-text"
      />

      {journalText.trim().length > 0 && !suggestion && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleEstimateMeal}
            disabled={aiLoading}
            className="flex-1 py-2.5 px-3 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform disabled:opacity-60"
          >
            {aiLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Utensils className="w-3.5 h-3.5" />
            )}
            {aiLoading ? 'Procjenjujem kalorije...' : 'Procijeni kalorije i obrok (AI)'}
          </button>
        </div>
      )}

      {/* AI Calorie & Nutrition Suggestion Card (requires user confirmation) */}
      {suggestion && (() => {
        const factor = suggestedGrams / (suggestion.grams || 200);
        const kcal = Math.round((suggestion.calories || 0) * factor);
        const protein = Math.round((suggestion.protein || 0) * factor * 10) / 10;
        const carbs = Math.round((suggestion.carbs || 0) * factor * 10) / 10;
        const fat = Math.round((suggestion.fat || 0) * factor * 10) / 10;
        const scaledMicros = scaleMicros(suggestion.micros, factor);
        const activeMicros = MICRONUTRIENT_DEFS.filter((d) => (scaledMicros[d.key] || 0) > 0);

        return (
          <div className="rounded-2xl bg-[#f4f7f0] border border-[#d3eba5] p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#2f6b2a]">
                  Prijedlog obroka — potvrdi za unos
                </span>
                <input
                  type="text"
                  value={suggestion.mealName}
                  onChange={(e) => setSuggestion({ ...suggestion, mealName: e.target.value })}
                  className="w-full text-[15px] font-extrabold text-[#14281c] bg-transparent border-b border-[#14281c]/12 pb-0.5 mt-0.5 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleDismissSuggestion}
                className="w-7 h-7 rounded-full bg-white text-[#6b7b70] flex items-center justify-center shrink-0"
                aria-label="Odustani"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Meal Type Selector */}
            <div className="grid grid-cols-4 gap-1">
              {(Object.keys(MEAL_TYPE_LABELS) as MealType[]).map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setSuggestedMealType(mt)}
                  className={`py-1.5 rounded-full text-[11px] font-bold transition-colors ${
                    suggestedMealType === mt
                      ? 'bg-[#14281c] text-white'
                      : 'bg-white text-[#6b7b70]'
                  }`}
                >
                  {MEAL_TYPE_LABELS[mt].label}
                </button>
              ))}
            </div>

            {/* Portion size adjuster */}
            <div className="flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2">
              <span className="text-xs font-bold text-[#14281c] min-w-0 truncate">Količina (g / ml):</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSuggestedGrams(Math.max(10, suggestedGrams - 25))}
                  className="w-7 h-7 rounded-full bg-[#f4f6f1] font-extrabold text-base shrink-0 flex items-center justify-center"
                >
                  −
                </button>
                <input
                  type="number"
                  value={suggestedGrams}
                  onChange={(e) => setSuggestedGrams(Math.max(1, Number(e.target.value) || 0))}
                  className="w-14 text-center font-extrabold text-xs bg-[#f4f6f1] rounded-lg py-1 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSuggestedGrams(suggestedGrams + 25)}
                  className="w-7 h-7 rounded-full bg-[#f4f6f1] font-extrabold text-base shrink-0 flex items-center justify-center"
                >
                  +
                </button>
              </div>
            </div>

            {/* Simple prominent Calories box + optional macro editing */}
            <div className="bg-white rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-[#6b7b70] block">Procjena kalorija</span>
                  <span className="text-[11.5px] font-semibold text-[#6b7b70]">
                    P {protein} g · U {carbs} g · M {fat} g
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-[#e4f2c3] rounded-xl px-2.5 py-1.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="Kalorije (kcal)"
                    value={kcal}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      setSuggestion({ ...suggestion, calories: factor > 0 ? v / factor : v });
                    }}
                    className="w-16 text-center text-base font-extrabold text-[#14281c] bg-white/85 rounded-lg py-0.5 outline-none focus:ring-2 focus:ring-[#3f8a2a]"
                  />
                  <span className="text-xs font-extrabold text-[#2f6b2a]">kcal ✎</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowMacroEditors(!showMacroEditors)}
                className="text-[11px] font-extrabold text-[#2f6b2a]"
              >
                {showMacroEditors ? 'Sakrij uređivanje makroa' : 'Uredi proteine, ugljikohidrate i masti'}
              </button>

              {showMacroEditors && (
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
                  <div className="bg-[#f4f6f1] rounded-xl py-1.5 px-1">
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      aria-label="Proteini (g)"
                      value={protein}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setSuggestion({ ...suggestion, protein: factor > 0 ? v / factor : v });
                      }}
                      className="w-full text-center text-sm font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                    />
                    <div className="text-[10px] font-semibold text-[#6b7b70] mt-0.5">Proteini (g)</div>
                  </div>
                  <div className="bg-[#f4f6f1] rounded-xl py-1.5 px-1">
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      aria-label="Ugljikohidrati (g)"
                      value={carbs}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setSuggestion({ ...suggestion, carbs: factor > 0 ? v / factor : v });
                      }}
                      className="w-full text-center text-sm font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                    />
                    <div className="text-[10px] font-semibold text-[#6b7b70] mt-0.5">Ugljikoh. (g)</div>
                  </div>
                  <div className="bg-[#f4f6f1] rounded-xl py-1.5 px-1">
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      aria-label="Masti (g)"
                      value={fat}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setSuggestion({ ...suggestion, fat: factor > 0 ? v / factor : v });
                      }}
                      className="w-full text-center text-sm font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                    />
                    <div className="text-[10px] font-semibold text-[#6b7b70] mt-0.5">Masti (g)</div>
                  </div>
                </div>
              )}
            </div>

            {/* Detected Vitamins & Minerals */}
            {(activeMicros.length > 0 || (scaledMicros.extra?.length || 0) > 0) && (
              <div className="flex flex-wrap gap-1">
                {activeMicros.map((d) => (
                  <span
                    key={d.key}
                    className="px-2 py-0.5 rounded-full bg-white text-[10.5px] font-semibold text-[#14281c] border border-[#14281c]/6"
                  >
                    {d.emoji} {d.label}: {scaledMicros[d.key]} {d.unit}
                  </span>
                ))}
                {scaledMicros.extra?.map((ex, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-full bg-[#e4f2c3] text-[10.5px] font-semibold text-[#2f6b2a]"
                  >
                    ✨ {ex.name}: {ex.amount}
                  </span>
                ))}
              </div>
            )}

            {/* Confirm / Cancel Actions */}
            <div className="grid grid-cols-[1fr_auto] gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleConfirmSuggestion}
                className="py-2.5 px-4 rounded-full bg-[#14281c] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
              >
                <Check className="w-4 h-4" />
                Potvrdi i dodaj u prehranu
              </button>
              <button
                type="button"
                onClick={handleDismissSuggestion}
                className="py-2.5 px-3.5 rounded-full bg-white text-[#6b7b70] text-xs font-bold active:scale-95 transition-transform"
              >
                Odustani
              </button>
            </div>
          </div>
        );
      })()}

      {statusMsg && (
        <div
          className={`flex items-center justify-between gap-2 text-xs font-bold rounded-xl px-3 py-2 ${
            statusIsError ? 'bg-amber-50 text-amber-950 border border-amber-200' : 'text-[#2f6b2a] bg-[#f4f7f0]'
          }`}
        >
          <span className="flex items-center gap-1.5">
            {!statusIsError && <Check className="w-3.5 h-3.5 shrink-0" />}
            {statusMsg}
          </span>
          {statusMsg.includes('Postavkama') ? (
            <button
              type="button"
              onClick={onGoToSettings}
              className="underline shrink-0 text-[#14281c]"
            >
              Postavke
            </button>
          ) : statusIsError && journalText.trim().length > 0 ? (
            <button
              type="button"
              onClick={handleEstimateMeal}
              className="px-2.5 py-1 rounded-full bg-amber-200/70 text-amber-950 font-extrabold shrink-0"
            >
              Pokušaj ponovno
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};
