import React, { useRef, useState } from 'react';
import { Mic, MicOff, Utensils, BookOpen, Loader2, Check } from 'lucide-react';
import { MealEntry, MealType } from '../types';
import { analyzeMealText } from '../services/gemini';

interface DailyJournalCardProps {
  dateKey: string;
  journalText: string;
  apiKey: string;
  onUpdateJournal: (text: string) => void;
  onAddMealFromVoice: (meal: Omit<MealEntry, 'id' | 'createdAt'>) => void;
  onGoToSettings: () => void;
}

type SpeechRecInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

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
  const recRef = useRef<SpeechRecInstance | null>(null);

  function toggleVoice() {
    setStatusMsg(null);
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setStatusMsg('Glasovni unos radi na Chromeu za Android. Možeš slobodno upisati tekst.');
      return;
    }

    const rec = new SR();
    rec.lang = 'hr-HR';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        const next = journalText ? `${journalText.trim()} ${transcript}` : transcript;
        onUpdateJournal(next);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setStatusMsg('Nisam uspjela čuti. Pokušaj ponovno.');
    };
    rec.onend = () => setListening(false);

    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleLogAsMeal() {
    const text = journalText.trim();
    if (!text) return;
    setAiLoading(true);
    setStatusMsg(null);
    try {
      const res = await analyzeMealText(text, apiKey);
      const h = new Date().getHours();
      const mealType: MealType =
        h < 11 ? 'dorucak' : h < 16 ? 'rucak' : h < 21 ? 'vecera' : 'meduobrok';
      onAddMealFromVoice({
        date: dateKey,
        mealType,
        name: res.mealName,
        grams: res.grams || 200,
        calories: Math.round(res.calories || 0),
        protein: Math.round((res.protein || 0) * 10) / 10,
        carbs: Math.round((res.carbs || 0) * 10) / 10,
        fat: Math.round((res.fat || 0) * 10) / 10,
        fiber: Math.round((res.fiber || 0) * 10) / 10,
        micros: res.micros,
        ingredientsText: res.ingredientsSummary,
      });
      setStatusMsg(`Dodano u obroke: ${res.mealName} (${Math.round(res.calories)} kcal) ✓`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'MISSING_API_KEY') {
        setStatusMsg('Za pretvaranje teksta u obrok unesi Gemini ključ u Postavkama.');
      } else {
        setStatusMsg(msg || 'Nije uspjelo prepoznavanje obroka.');
      }
    } finally {
      setAiLoading(false);
    }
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
              Napiši ili reci kako ti je dan i što si jela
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
        rows={3}
        value={journalText}
        onChange={(e) => onUpdateJournal(e.target.value)}
        placeholder={
          listening
            ? 'Slušam te... govori na hrvatskom 🎤'
            : 'Npr. Šetala sam 20 min, pojela dva kuhana jaja i šnitu kruha...'
        }
        className="w-full rounded-2xl bg-[#f4f6f1] px-3.5 py-2.5 text-[13.5px] font-medium text-[#14281c] placeholder:text-[#6b7b70]/70 outline-none focus:ring-2 focus:ring-[#3f8a2a] resize-none select-text"
      />

      {journalText.trim().length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleLogAsMeal}
            disabled={aiLoading}
            className="flex-1 py-2.5 px-3 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform disabled:opacity-60"
          >
            {aiLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Utensils className="w-3.5 h-3.5" />
            )}
            {aiLoading ? 'Računam kalorije...' : 'Dodaj ovo kao obrok (AI)'}
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#2f6b2a] bg-[#f4f7f0] rounded-xl px-3 py-2">
          <span className="flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            {statusMsg}
          </span>
          {statusMsg.includes('Postavkama') && (
            <button
              type="button"
              onClick={onGoToSettings}
              className="underline shrink-0 text-[#14281c]"
            >
              Postavke
            </button>
          )}
        </div>
      )}
    </div>
  );
};
