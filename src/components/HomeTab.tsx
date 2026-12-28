import React, { useState } from 'react';
import {
  Settings,
  Camera,
  Plus,
  Check,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Flame,
  Sun,
  Moon,
  Clock,
  Flower2,
  BarChart3,
} from 'lucide-react';
import {
  ActiveTab,
  DailyNutritionMeta,
  MamavitaData,
  MealEntry,
  PillLogStatus,
  PillTimeSlot,
  PILL_TIME_LABELS,
  ScannerMode,
  TeaItem,
} from '../types';
import {
  formatCroatianDate,
  formatCroatianHeaderDate,
  getDailyMeta,
  getGreetingHr,
  getTodayKey,
  shiftDateKey,
} from '../services/storage';
import { CalorieChart } from './CalorieChart';
import { WaterCard } from './WaterCard';
import { BrazilNutCard } from './BrazilNutCard';
import { TeaCard } from './TeaCard';
import { DailyJournalCard } from './DailyJournalCard';
import { DraggableItem, DraggableStack } from './DraggableStack';

interface HomeTabProps {
  data: MamavitaData;
  dateKey: string;
  onChangeDate: (newDate: string) => void;
  updateAvailable: boolean;
  onNavigate: (tab: ActiveTab) => void;
  onOpenScanner: (mode: ScannerMode) => void;
  onToggleBrazilNut: () => void;
  onChangeWater: (delta: number) => void;
  onTogglePillStatus: (pillId: string, slot: PillTimeSlot, status: PillLogStatus) => void;
  onReorderCards: (newOrder: string[]) => void;
  onUpdateJournal: (text: string) => void;
  onUpdateMood: (mood: DailyNutritionMeta['mood']) => void;
  onAddMeal: (meal: Omit<MealEntry, 'id' | 'createdAt'>) => void;
  onAddTea: (tea: Omit<TeaItem, 'id' | 'createdAt'>) => void;
  onDeleteTea: (teaId: string) => void;
  onDrinkTea: (tea: TeaItem) => void;
}

const DEFAULT_HOME_ORDER = ['hero', 'journal', 'water', 'nut', 'teas', 'pills', 'chart', 'skincare', 'overview'];
const RING_R = 58;
const RING_C = 2 * Math.PI * RING_R;

function fmtHr(n: number): string {
  return Math.round(n).toLocaleString('hr-HR');
}

export const HomeTab: React.FC<HomeTabProps> = ({
  data,
  dateKey,
  onChangeDate,
  updateAvailable,
  onNavigate,
  onOpenScanner,
  onToggleBrazilNut,
  onChangeWater,
  onTogglePillStatus,
  onReorderCards,
  onUpdateJournal,
  onUpdateMood,
  onAddMeal,
  onAddTea,
  onDeleteTea,
  onDrinkTea,
}) => {
  const { settings } = data;
  const [showRemainingKcal, setShowRemainingKcal] = useState(false);
  const todayKey = getTodayKey();
  const isToday = dateKey === todayKey;
  const dayLabel = formatCroatianDate(dateKey);
  const todayMeals = data.meals.filter((m) => m.date === dateKey);
  const totalKcal = todayMeals.reduce((acc, m) => acc + m.calories, 0);
  const totalProtein = Math.round(todayMeals.reduce((acc, m) => acc + m.protein, 0));
  const totalCarbs = Math.round(todayMeals.reduce((acc, m) => acc + m.carbs, 0));
  const totalFat = Math.round(todayMeals.reduce((acc, m) => acc + m.fat, 0));
  const totalFiber = Math.round(todayMeals.reduce((acc, m) => acc + m.fiber, 0));

  const meta = getDailyMeta(data, dateKey);

  const activePills = data.pills.filter((p) => p.active);
  const pillLogsToday = data.pillLogs[dateKey] || {};
  const scheduledDoses: {
    pillId: string;
    name: string;
    dosage: string;
    slot: PillTimeSlot;
    timeStr: string;
    taken: boolean;
  }[] = [];

  for (const pill of activePills) {
    for (const slot of pill.times) {
      if (slot === 'po_potrebi') continue;
      scheduledDoses.push({
        pillId: pill.id,
        name: pill.name,
        dosage: pill.dosage,
        slot,
        timeStr: settings.reminderTimes[slot] || PILL_TIME_LABELS[slot].defaultTime,
        taken: pillLogsToday[`${pill.id}__${slot}`] === 'taken',
      });
    }
  }
  const takenCount = scheduledDoses.filter((d) => d.taken).length;
  const lowStockPills = activePills.filter((p) => p.remainingCount <= p.lowStockThreshold);

  const kcalRatio = settings.dailyCalorieGoal > 0 ? totalKcal / settings.dailyCalorieGoal : 0;
  const ringPct = Math.min(1, Math.max(0, kcalRatio));
  const ringOffset = RING_C * (1 - Math.max(ringPct, totalKcal > 0 ? 0.01 : 0));

  const macros = [
    { label: 'Proteini', val: totalProtein, goal: settings.dailyProteinGoal, color: '#3f8a2a' },
    { label: 'Ugljikoh.', val: totalCarbs, goal: settings.dailyCarbsGoal, color: '#e8a317' },
    { label: 'Masti', val: totalFat, goal: settings.dailyFatGoal, color: '#ef7b5b' },
    { label: 'Vlakna', val: totalFiber, goal: 25, color: '#2eaa94' },
  ];

  const cards: DraggableItem[] = [
    {
      id: 'hero',
      content: (
        <section className="fresh-hero p-[20px_18px_18px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 bg-white/70 rounded-full px-3 py-1.5 text-[12.5px] font-bold text-[#2f6b2a]">
              <Flame className="w-[15px] h-[15px]" strokeWidth={2.2} />
              Dnevni cilj kalorija
            </span>
            <span className="inline-flex items-center bg-white/70 rounded-full px-3 py-1.5 text-[12.5px] font-bold text-[#2f6b2a]">
              {totalKcal >= settings.dailyCalorieGoal
                ? 'Cilj dosegnut'
                : `Još ${fmtHr(settings.dailyCalorieGoal - totalKcal)} kcal`}
            </span>
          </div>

          <div className="flex items-center gap-4 my-4">
            <button
              type="button"
              onClick={() => setShowRemainingKcal((v) => !v)}
              aria-label="Prebaci prikaz pojedeno / preostalo kalorija"
              className="relative w-[138px] h-[138px] shrink-0 active:scale-95 transition-transform"
            >
              <svg viewBox="0 0 140 140" className="w-full h-full block">
                <defs>
                  <linearGradient id="freshRingGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#8fd14a" />
                    <stop offset="100%" stopColor="#2f7a2a" />
                  </linearGradient>
                </defs>
                <circle
                  cx="70"
                  cy="70"
                  r={RING_R}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.8"
                  strokeWidth="14"
                />
                {totalKcal > 0 && (
                  <>
                    <circle
                      cx="70"
                      cy="70"
                      r={RING_R}
                      fill="none"
                      stroke="url(#freshRingGrad)"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeDasharray={RING_C}
                      strokeDashoffset={ringOffset}
                      transform="rotate(-90 70 70)"
                      className="transition-all duration-700 ease-out"
                    />
                    <g
                      style={{
                        transformOrigin: '70px 70px',
                        transform: `rotate(${ringPct * 360}deg)`,
                        transition: 'transform 0.7s ease-out',
                      }}
                    >
                      <circle cx="70" cy="12" r="3.2" fill="#ffffff" />
                    </g>
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                {showRemainingKcal ? (
                  totalKcal <= settings.dailyCalorieGoal ? (
                    <>
                      <b className="text-[30px] font-extrabold tracking-[-0.04em] leading-none text-[#14281c]">
                        {fmtHr(settings.dailyCalorieGoal - totalKcal)}
                      </b>
                      <small className="text-[11px] font-bold text-[#2f6b2a] mt-1">
                        preostalo kcal
                      </small>
                    </>
                  ) : (
                    <>
                      <b className="text-[28px] font-extrabold tracking-[-0.04em] leading-none text-[#b35a00]">
                        +{fmtHr(totalKcal - settings.dailyCalorieGoal)}
                      </b>
                      <small className="text-[11px] font-bold text-[#b35a00] mt-1">
                        iznad cilja
                      </small>
                    </>
                  )
                ) : (
                  <>
                    <b className="text-[32px] font-extrabold tracking-[-0.04em] leading-none text-[#14281c]">
                      {fmtHr(totalKcal)}
                    </b>
                    <small className="text-[11.5px] font-bold text-[#2f6b2a] mt-1">
                      od {fmtHr(settings.dailyCalorieGoal)} kcal
                    </small>
                  </>
                )}
              </div>
            </button>

            <div className="flex-1 flex flex-col gap-2.5 min-w-0">
              {macros.map((m) => (
                <div key={m.label}>
                  <div className="flex items-center justify-between text-[12.5px] font-bold">
                    <span className="text-[#14281c]">{m.label}</span>
                    <span className="text-[#14281c]">
                      {m.val}
                      <small className="font-semibold text-[#14281c]/55 text-[12px]">
                        {' '}
                        / {m.goal} g
                      </small>
                    </span>
                  </div>
                  <div className="h-[6px] rounded-full bg-white/75 mt-1 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, (m.val / Math.max(1, m.goal)) * 100)}%`,
                        backgroundColor: m.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-[1.25fr_1fr] gap-2.5">
            <button
              type="button"
              onClick={() => onOpenScanner('meal')}
              className="fresh-btn-primary h-[52px] font-extrabold text-[14.5px] flex items-center justify-center gap-2 px-3 active:scale-[0.97] transition-transform"
            >
              <Camera className="w-[19px] h-[19px]" strokeWidth={2} />
              Slikaj obrok
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prehrana')}
              className="fresh-btn-white h-[52px] font-extrabold text-[14.5px] flex items-center justify-center gap-1.5 px-3 active:scale-[0.97] transition-transform"
            >
              <Plus className="w-[19px] h-[19px]" strokeWidth={2.2} />
              Brzi unos
            </button>
          </div>
        </section>
      ),
    },
    {
      id: 'journal',
      content: (
        <DailyJournalCard
          dateKey={dateKey}
          journalText={meta.journalText || ''}
          apiKey={settings.geminiApiKey}
          onUpdateJournal={onUpdateJournal}
          onAddMealFromVoice={onAddMeal}
          onGoToSettings={() => onNavigate('postavke')}
        />
      ),
    },
    {
      id: 'water',
      content: (
        <WaterCard
          glasses={meta.waterGlasses}
          goal={settings.dailyWaterGoal}
          onChangeWater={onChangeWater}
        />
      ),
    },
    {
      id: 'nut',
      content: <BrazilNutCard done={meta.brazilNutDone} onToggle={onToggleBrazilNut} />,
    },
    {
      id: 'teas',
      content: (
        <TeaCard
          teas={data.teas || []}
          todayMeals={todayMeals}
          dateKey={dateKey}
          onAddTea={onAddTea}
          onDeleteTea={onDeleteTea}
          onDrinkTea={onDrinkTea}
        />
      ),
    },
    {
      id: 'pills',
      content: (
        <div className="fresh-card p-[18px]">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
              Na redu danas
            </h3>
            <span className="text-[12.5px] font-semibold text-[#6b7b70]">
              {scheduledDoses.length === 0
                ? 'Nema tableta'
                : `${takenCount} od ${scheduledDoses.length} uzeto`}
            </span>
          </div>

          {scheduledDoses.length === 0 ? (
            <div className="pt-2 flex items-center justify-between gap-3">
              <p className="text-[13px] font-medium text-[#6b7b70]">
                Dodaj svoje tablete ili suplemente da ih možeš označiti jednim dodirom.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('tablete')}
                className="px-4 h-10 rounded-full bg-[#e9eee4] text-[#14281c] text-xs font-extrabold shrink-0"
              >
                Dodaj
              </button>
            </div>
          ) : (
            <div className="mt-1.5 divide-y divide-[#14281c]/8">
              {scheduledDoses.map((dose) => {
                const isMorning = dose.slot === 'jutro' || dose.slot === 'podne';
                return (
                  <div
                    key={`${dose.pillId}-${dose.slot}`}
                    className="flex items-center gap-3 py-3 first:pt-1.5 last:pb-0"
                  >
                    <div
                      className="w-[42px] h-[42px] rounded-[15px] flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: isMorning ? '#fff0c4' : '#e3e6ff',
                        color: isMorning ? '#c27a00' : '#4a4adf',
                      }}
                    >
                      {isMorning ? (
                        <Sun className="w-5 h-5" strokeWidth={2} />
                      ) : dose.slot === 'vecer' || dose.slot === 'spavanje' ? (
                        <Moon className="w-5 h-5" strokeWidth={2} />
                      ) : (
                        <Clock className="w-5 h-5" strokeWidth={2} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <b className="block text-[15px] font-extrabold text-[#14281c] truncate">
                        {dose.name}
                      </b>
                      <small className="block text-[12.5px] font-semibold text-[#6b7b70]">
                        {dose.timeStr ? `${dose.timeStr} · ` : ''}
                        {dose.dosage}
                      </small>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTogglePillStatus(dose.pillId, dose.slot, 'taken')}
                      aria-label={`Označi ${dose.name}`}
                      className={`w-[44px] h-[44px] rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${
                        dose.taken
                          ? 'bg-[#14281c] border-[#14281c] text-white'
                          : 'border-[#d5ddd2] text-transparent'
                      }`}
                    >
                      <Check className="w-[22px] h-[22px]" strokeWidth={2.6} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'chart',
      content: (
        <div className="fresh-card p-[18px]">
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
              Kalorije ovaj tjedan
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('prehrana')}
              className="text-[13px] font-extrabold text-[#2f6b2a] flex items-center gap-0.5"
            >
              Sve
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <CalorieChart
            meals={data.meals}
            goal={settings.dailyCalorieGoal}
            mode="week"
            mini
            onMiniClick={() => onNavigate('prehrana')}
          />
        </div>
      ),
    },
    {
      id: 'skincare',
      content: (
        <button
          type="button"
          onClick={() => onNavigate('njega')}
          className="w-full fresh-card p-[18px] flex items-center justify-between active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center gap-3">
            <div className="w-[42px] h-[42px] rounded-[15px] bg-[#fce8f3] text-[#be185d] flex items-center justify-center">
              <Flower2 className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="text-left">
              <b className="block text-[15px] font-extrabold text-[#14281c]">Njega i aktivnost</b>
              <small className="block text-[12.5px] font-semibold text-[#6b7b70]">
                {(meta.steps || 0) > 0
                  ? `${(meta.steps || 0).toLocaleString('hr-HR')} koraka danas · Njega kože i mjere`
                  : 'Njega kože, koraci, težina, tlak i šećer'}
              </small>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#6b7b70]" />
        </button>
      ),
    },
    {
      id: 'overview',
      content: (
        <button
          type="button"
          onClick={() => onNavigate('pregled')}
          className="w-full fresh-card p-[18px] flex items-center justify-between active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center gap-3">
            <div className="w-[42px] h-[42px] rounded-[15px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="text-left">
              <b className="block text-[15px] font-extrabold text-[#14281c]">Pregled</b>
              <small className="block text-[12.5px] font-semibold text-[#6b7b70]">
                Prosjek prehrane, kalorije, težina, tlak i šećer
              </small>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#6b7b70]" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-3.5 pb-28 pt-3">
      {/* Header */}
      <div className="flex items-center gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <div className="text-[12.5px] font-semibold text-[#6b7b70]">
            {formatCroatianHeaderDate(dateKey)}
          </div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.025em] leading-[1.15] text-[#14281c] truncate">
            {getGreetingHr()}, {settings.momName}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('postavke')}
          className="fresh-icon-btn relative text-[#14281c] active:scale-95 transition-transform"
          aria-label="Postavke"
        >
          <Settings className="w-[21px] h-[21px]" strokeWidth={1.9} />
          {updateAvailable && (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#3f8a2a] ring-2 ring-white" />
          )}
        </button>
      </div>

      {/* Clear Day Switcher (Yesterday / Today) */}
      <div className="fresh-card !rounded-full px-2 py-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChangeDate(shiftDateKey(dateKey, -1))}
          className="h-9 px-3 rounded-full bg-[#f4f6f1] text-[#14281c] text-xs font-extrabold flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
          aria-label="Prethodni dan"
        >
          <ChevronLeft className="w-4 h-4" />
          {isToday ? 'Jučer' : 'Prije'}
        </button>

        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[13px] font-extrabold text-[#14281c] truncate">
            {dayLabel}
          </span>
          {!isToday && (
            <button
              type="button"
              onClick={() => onChangeDate(todayKey)}
              className="px-2.5 py-1 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-[11px] font-extrabold shrink-0"
            >
              Danas
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onChangeDate(shiftDateKey(dateKey, 1))}
          disabled={isToday}
          className="h-9 px-3 rounded-full bg-[#f4f6f1] text-[#14281c] text-xs font-extrabold flex items-center gap-1 shrink-0 active:scale-95 transition-transform disabled:opacity-35"
          aria-label="Sljedeći dan"
        >
          Dalje
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Low Stock Pills Alert Banner */}
      {lowStockPills.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('tablete')}
          className="w-full text-left bg-[#fff6dc] rounded-[22px] p-3 pr-4 flex items-center gap-3 active:scale-[0.98] transition-transform"
        >
          <div className="w-10 h-10 rounded-[14px] bg-[#ffe39a] text-[#8a5200] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" strokeWidth={2} />
          </div>
          <div className="flex-1 min-w-0">
            <b className="block text-[14.5px] font-extrabold text-[#4a2c00]">Tablete pri kraju</b>
            <small className="block text-[12.5px] font-semibold text-[#8a6a2c] truncate">
              {lowStockPills.map((p) => `${p.name} · ${p.remainingCount} kom`).join(', ')}
            </small>
          </div>
          <ChevronRight className="w-[18px] h-[18px] text-[#8a6a2c] shrink-0" />
        </button>
      )}

      {/* Draggable Cards (Hold & Drag to reorder) */}
      <DraggableStack
        items={cards}
        order={settings.homeCardOrder || DEFAULT_HOME_ORDER}
        onReorder={onReorderCards}
      />
    </div>
  );
};
