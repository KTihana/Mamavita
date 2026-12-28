import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Camera,
  Barcode,
  FileText,
  Search,
  Trash2,
  Check,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
  Sparkles,
  Edit3,
} from 'lucide-react';
import {
  FoodProduct,
  MamavitaData,
  MealEntry,
  MealType,
  MEAL_TYPE_LABELS,
  MICRONUTRIENT_DEFS,
  ScannerMode,
  TeaItem,
} from '../types';
import {
  formatCroatianDate,
  formatCroatianHeaderDate,
  getDailyMeta,
  getTakenPillMicros,
  getTodayKey,
  scaleMicros,
  shiftDateKey,
  sumMicros,
} from '../services/storage';
import { CROATIAN_FOODS } from '../data/croatianFoods';
import { searchOpenFoodFactsHr } from '../services/openFoodFacts';
import { analyzeMealText, MealAnalysisResult } from '../services/gemini';
import { computeMacroSplit, parseServingUnit } from '../utils/nutritionMath';
import { CalorieChart } from './CalorieChart';
import { WaterCard } from './WaterCard';
import { BrazilNutCard } from './BrazilNutCard';
import { TeaCard } from './TeaCard';
import { DraggableItem, DraggableStack } from './DraggableStack';

interface NutritionTabProps {
  data: MamavitaData;
  dateKey: string;
  onChangeDate: (newDate: string) => void;
  onOpenScanner: (mode: ScannerMode, mealType?: MealType) => void;
  onAddMeal: (meal: Omit<MealEntry, 'id' | 'createdAt'>, saveProduct?: FoodProduct) => void;
  onUpdateMeal: (meal: MealEntry) => void;
  onDeleteMeal: (mealId: string) => void;
  onChangeWater: (delta: number) => void;
  onToggleBrazilNut: () => void;
  onSetBrazilNutCount: (count: number) => void;
  onReorderCards: (newOrder: string[]) => void;
  onAddTea: (tea: Omit<TeaItem, 'id' | 'createdAt'>) => void;
  onDeleteTea: (teaId: string) => void;
  onDrinkTea: (tea: TeaItem) => void;
  onGoToSettings: () => void;
}

const DEFAULT_NUTRITION_ORDER = ['chart', 'macros', 'tiles', 'water', 'nut', 'teas', 'vitamins', 'meals'];

function fmtHr(n: number): string {
  return Math.round(n).toLocaleString('hr-HR');
}

export const NutritionTab: React.FC<NutritionTabProps> = ({
  data,
  dateKey,
  onChangeDate,
  onOpenScanner,
  onAddMeal,
  onUpdateMeal,
  onDeleteMeal,
  onChangeWater,
  onToggleBrazilNut,
  onReorderCards,
  onAddTea,
  onDeleteTea,
  onDrinkTea,
  onGoToSettings,
}) => {
  const { settings } = data;
  const meta = getDailyMeta(data, dateKey);
  const todayKey = getTodayKey();
  const isToday = dateKey === todayKey;
  const dayLabel = formatCroatianDate(dateKey);

  const [chartMode, setChartMode] = useState<'week' | 'month'>('week');
  const [showVitamins, setShowVitamins] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMealType, setSearchMealType] = useState<MealType>('rucak');
  const [query, setQuery] = useState('');
  const [onlineResults, setOnlineResults] = useState<FoodProduct[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [aiEstimating, setAiEstimating] = useState(false);
  const [aiEstimate, setAiEstimate] = useState<MealAnalysisResult | null>(null);
  const [aiEstimateGrams, setAiEstimateGrams] = useState(250);
  const [aiError, setAiError] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<FoodProduct | null>(null);
  const [selectedGrams, setSelectedGrams] = useState(100);
  const [portionMode, setPortionMode] = useState<'pieces' | 'grams'>('pieces');
  const [selectedPieces, setSelectedPieces] = useState(1);
  const [expandedMealId, setExpandedMealId] = useState<string | null>(null);
  const [editingMeal, setEditingMeal] = useState<MealEntry | null>(null);

  const todayMeals = useMemo(
    () => data.meals.filter((m) => m.date === dateKey),
    [data.meals, dateKey]
  );

  const totalKcal = todayMeals.reduce((acc, m) => acc + m.calories, 0);
  const totalProtein = Math.round(todayMeals.reduce((acc, m) => acc + m.protein, 0));
  const totalCarbs = Math.round(todayMeals.reduce((acc, m) => acc + m.carbs, 0));
  const totalFat = Math.round(todayMeals.reduce((acc, m) => acc + m.fat, 0));
  const totalFiber = Math.round(todayMeals.reduce((acc, m) => acc + m.fiber, 0));

  const hasBrazilNutMeal = todayMeals.some((m) => m.id === `brazil-nut-${dateKey}`);
  const dailyMicros = useMemo(
    () =>
      sumMicros(
        [...todayMeals.map((m) => m.micros), ...getTakenPillMicros(data, dateKey)],
        meta.brazilNutDone && !hasBrazilNutMeal,
        1
      ),
    [todayMeals, data, dateKey, meta.brazilNutDone, hasBrazilNutMeal]
  );

  const allLocalFoods = useMemo(
    () => [...data.customProducts, ...CROATIAN_FOODS],
    [data.customProducts]
  );

  // Top 6 most frequent meals (prioritizing ones logged for this mealType)
  const frequentMeals = useMemo(() => {
    const map = new Map<string, { meal: MealEntry; count: number; sameSlot: number }>();
    for (const m of data.meals) {
      if (m.id.startsWith('brazil-nut-') || m.name.startsWith('Čaj: ')) continue;
      const key = m.name.trim().toLowerCase();
      const prev = map.get(key);
      const isSame = m.mealType === searchMealType ? 1 : 0;
      if (prev) {
        prev.count += 1;
        prev.sameSlot += isSame;
        if (m.createdAt > prev.meal.createdAt) prev.meal = m;
      } else {
        map.set(key, { meal: m, count: 1, sameSlot: isSame });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.sameSlot - a.sameSlot || b.count - a.count || b.meal.createdAt - a.meal.createdAt)
      .slice(0, 6)
      .map((x) => x.meal);
  }, [data.meals, searchMealType]);

  function quickAddFrequentMeal(m: MealEntry) {
    onAddMeal({
      date: dateKey,
      mealType: searchMealType,
      name: m.name,
      brand: m.brand,
      grams: m.grams,
      calories: m.calories,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      fiber: m.fiber,
      micros: m.micros,
      ingredientsText: m.ingredientsText,
    });
    setSearchOpen(false);
  }

  const filteredLocalFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allLocalFoods.slice(0, 20);
    return allLocalFoods.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.brand && f.brand.toLowerCase().includes(q)) ||
        f.category.toLowerCase().includes(q)
    );
  }, [allLocalFoods, query]);

  async function handleSearchOnline() {
    if (query.trim().length < 2) return;
    setSearchingOnline(true);
    try {
      const res = await searchOpenFoodFactsHr(query);
      setOnlineResults(res);
    } finally {
      setSearchingOnline(false);
    }
  }

  async function handleAiEstimateQuery() {
    const q = query.trim();
    if (q.length < 2) return;
    setAiEstimating(true);
    setAiError(null);
    setAiEstimate(null);
    try {
      const res = await analyzeMealText(q, settings.geminiApiKey);
      setAiEstimate(res);
      setAiEstimateGrams(res.grams || 250);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'MISSING_API_KEY') {
        setAiError('MISSING_API_KEY');
      } else {
        setAiError(msg || 'Nije uspjela AI procjena.');
      }
    } finally {
      setAiEstimating(false);
    }
  }

  function confirmAddAiEstimate() {
    if (!aiEstimate) return;
    const f = aiEstimateGrams / (aiEstimate.grams || 250);
    onAddMeal({
      date: dateKey,
      mealType: searchMealType,
      name: aiEstimate.mealName.trim() || query.trim(),
      grams: aiEstimateGrams,
      calories: Math.round(aiEstimate.calories * f),
      protein: Math.round(aiEstimate.protein * f * 10) / 10,
      carbs: Math.round(aiEstimate.carbs * f * 10) / 10,
      fat: Math.round(aiEstimate.fat * f * 10) / 10,
      fiber: Math.round(aiEstimate.fiber * f * 10) / 10,
      micros: scaleMicros(aiEstimate.micros, f),
      ingredientsText: aiEstimate.ingredientsSummary,
    });
    setSearchOpen(false);
    setAiEstimate(null);
    setQuery('');
  }

  function openSearchFor(mt: MealType) {
    setSearchMealType(mt);
    setSelectedProduct(null);
    setAiEstimate(null);
    setAiError(null);
    setOnlineResults([]);
    setQuery('');
    setSearchOpen(true);
  }

  function selectProductForLog(p: FoodProduct) {
    const unit = parseServingUnit(p.servingLabel, p.servingSizeG);
    setSelectedProduct(p);
    setSelectedPieces(unit.defaultCount);
    setSelectedGrams(Math.round(unit.defaultCount * unit.gramsPerUnit));
    setPortionMode('pieces');
  }

  function confirmAddSelectedProduct() {
    if (!selectedProduct) return;
    const f = selectedGrams / 100;
    onAddMeal(
      {
        date: dateKey,
        mealType: searchMealType,
        name: selectedProduct.name,
        brand: selectedProduct.brand,
        grams: selectedGrams,
        calories: Math.round(selectedProduct.calories * f),
        protein: Math.round(selectedProduct.protein * f * 10) / 10,
        carbs: Math.round(selectedProduct.carbs * f * 10) / 10,
        fat: Math.round(selectedProduct.fat * f * 10) / 10,
        fiber: Math.round(selectedProduct.fiber * f * 10) / 10,
        micros: scaleMicros(selectedProduct.micros, f),
        ingredientsText: selectedProduct.ingredientsText,
      },
      selectedProduct.source === 'openfoodfacts' ? selectedProduct : undefined
    );
    setSearchOpen(false);
    setSelectedProduct(null);
    setQuery('');
  }

  const macros = [
    { label: 'Proteini', val: totalProtein, goal: settings.dailyProteinGoal, color: '#3f8a2a' },
    { label: 'Ugljikoh.', val: totalCarbs, goal: settings.dailyCarbsGoal, color: '#e8a317' },
    { label: 'Masti', val: totalFat, goal: settings.dailyFatGoal, color: '#ef7b5b' },
    { label: 'Vlakna', val: totalFiber, goal: 25, color: '#2eaa94' },
  ];

  const cards: DraggableItem[] = [
    {
      id: 'chart',
      content: (
        <div className="fresh-card p-[18px]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
              Kalorije po danima
            </h3>
            <div className="inline-grid grid-cols-2 bg-[#e9eee4] rounded-full p-1">
              {(['week', 'month'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMode(m)}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] font-extrabold transition-all ${
                    chartMode === m
                      ? 'bg-white text-[#14281c] shadow-[0_2px_8px_rgba(20,40,28,0.1)]'
                      : 'text-[#6b7b70]'
                  }`}
                >
                  {m === 'week' ? 'Tjedan' : 'Mjesec'}
                </button>
              ))}
            </div>
          </div>

          <CalorieChart
            meals={data.meals}
            goal={settings.dailyCalorieGoal}
            mode={chartMode}
            selectedDateKey={dateKey}
            onSelectDate={onChangeDate}
          />
        </div>
      ),
    },
    {
      id: 'macros',
      content: (
        <div className="fresh-card p-[18px]">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
              {isToday ? 'Makronutrijenti danas' : `Makronutrijenti · ${dayLabel}`}
            </h3>
            <span className="text-[12.5px] font-semibold text-[#6b7b70]">{fmtHr(totalKcal)} kcal</span>
          </div>
          <div className="flex flex-col gap-3.5">
            {macros.map((m) => (
              <div key={m.label}>
                <div className="flex items-center justify-between text-[13px] font-bold">
                  <span className="text-[#14281c]">{m.label}</span>
                  <span className="text-[#14281c]">
                    {m.val}
                    <small className="font-semibold text-[#6b7b70] text-[12px]"> / {m.goal} g</small>
                  </span>
                </div>
                <div className="h-[6px] rounded-full bg-[#eef2ea] mt-1.5 overflow-hidden">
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
      ),
    },
    {
      id: 'tiles',
      content: (
        <div className="grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onOpenScanner('meal')}
            className="fresh-card !rounded-[22px] py-3.5 px-1 flex flex-col items-center gap-2 text-[11.5px] font-bold text-[#14281c] active:scale-95 transition-transform"
          >
            <div className="w-[38px] h-[38px] rounded-[13px] bg-[#d3eba5] text-[#2f6b2a] flex items-center justify-center">
              <Camera className="w-5 h-5" strokeWidth={1.9} />
            </div>
            Obrok
          </button>
          <button
            type="button"
            onClick={() => onOpenScanner('barcode')}
            className="fresh-card !rounded-[22px] py-3.5 px-1 flex flex-col items-center gap-2 text-[11.5px] font-bold text-[#14281c] active:scale-95 transition-transform"
          >
            <div className="w-[38px] h-[38px] rounded-[13px] bg-[#f0eee4] text-[#14281c] flex items-center justify-center">
              <Barcode className="w-5 h-5" strokeWidth={1.9} />
            </div>
            Barkod
          </button>
          <button
            type="button"
            onClick={() => onOpenScanner('label')}
            className="fresh-card !rounded-[22px] py-3.5 px-1 flex flex-col items-center gap-2 text-[11.5px] font-bold text-[#14281c] active:scale-95 transition-transform"
          >
            <div className="w-[38px] h-[38px] rounded-[13px] bg-[#f0eee4] text-[#14281c] flex items-center justify-center">
              <FileText className="w-5 h-5" strokeWidth={1.9} />
            </div>
            Deklar.
          </button>
          <button
            type="button"
            onClick={() => openSearchFor('rucak')}
            className="fresh-card !rounded-[22px] py-3.5 px-1 flex flex-col items-center gap-2 text-[11.5px] font-bold text-[#14281c] active:scale-95 transition-transform"
          >
            <div className="w-[38px] h-[38px] rounded-[13px] bg-[#f0eee4] text-[#14281c] flex items-center justify-center">
              <Search className="w-5 h-5" strokeWidth={1.9} />
            </div>
            Traži
          </button>
        </div>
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
      id: 'vitamins',
      content: (
        <div className="fresh-card p-[18px]">
          <button
            type="button"
            onClick={() => setShowVitamins(!showVitamins)}
            className="w-full flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="w-[40px] h-[40px] rounded-[14px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="text-left">
                <h3 className="text-[16px] font-extrabold text-[#14281c]">Vitamini i minerali</h3>
                <p className="text-[12px] font-semibold text-[#6b7b70]">
                  Iz obroka, popijenih tableta i oraha
                </p>
              </div>
            </div>
            {showVitamins ? (
              <ChevronUp className="w-5 h-5 text-[#6b7b70]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#6b7b70]" />
            )}
          </button>

          {showVitamins && (
            <div className="mt-4 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                {MICRONUTRIENT_DEFS.map((def) => {
                  const val = dailyMicros[def.key] || 0;
                  const pct = Math.min(100, Math.round((val / def.dailyGoal) * 100));
                  return (
                    <div
                      key={def.key}
                      className={`rounded-2xl p-2.5 ${
                        val > 0 ? 'bg-[#f4f7f0]' : 'bg-[#f8f9f7] opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#14281c] truncate">
                          {def.emoji} {def.label}
                        </span>
                        <span className="font-extrabold text-[#2f6b2a] ml-1">{pct}%</span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#6b7b70] mt-0.5">
                        {val} / {def.dailyGoal} {def.unit}
                      </div>
                      <div className="w-full h-1.5 bg-[#e5ebe0] rounded-full mt-1.5 overflow-hidden">
                        <div
                          className="h-full bg-[#3f8a2a] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {dailyMicros.extra && dailyMicros.extra.length > 0 && (
                <div className="pt-2 border-t border-[#14281c]/8">
                  <p className="text-xs font-bold text-[#6b7b70] mb-1.5">
                    Dodatni vitamini i minerali s deklaracija:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {dailyMicros.extra.map((ex, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-full bg-[#e4f2c3] text-xs font-bold text-[#2f6b2a]"
                      >
                        {ex.name}: {ex.amount}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'meals',
      content: (
        <div className="fresh-card p-[18px] space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
                {isToday ? 'Današnji obroci' : `Obroci · ${dayLabel}`}
              </h3>
              <span className="text-[12.5px] font-semibold text-[#6b7b70]">{fmtHr(totalKcal)} kcal</span>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-bold text-[#6b7b70]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#3f8a2a]" /> Proteini
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#e8a317]" /> Ugljikoh.
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#ef7b5b]" /> Masti
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {(['dorucak', 'rucak', 'vecera', 'meduobrok'] as MealType[]).map((mt) => {
              const sectionMeals = todayMeals
                .filter((m) => m.mealType === mt)
                .slice()
                .reverse();
              const sectionKcal = sectionMeals.reduce((acc, m) => acc + m.calories, 0);
              const info = MEAL_TYPE_LABELS[mt];

              return (
                <div
                  key={mt}
                  className="rounded-2xl bg-[#f7f9f4] border border-[#14281c]/6 p-3"
                >
                  {/* Section header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        {info.emoji}
                      </span>
                      <div className="min-w-0">
                        <b className="block text-[14.5px] font-extrabold text-[#14281c] leading-tight">
                          {info.label}
                        </b>
                        <small className="block text-[11.5px] font-semibold text-[#6b7b70]">
                          {sectionMeals.length > 0
                            ? `${fmtHr(sectionKcal)} kcal · ${sectionMeals.length} ${
                                sectionMeals.length === 1 ? 'stavka' : sectionMeals.length < 5 ? 'stavke' : 'stavki'
                              }`
                            : 'Nije uneseno'}
                        </small>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openSearchFor(mt)}
                      className="h-8 px-3 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-xs font-extrabold flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Dodaj
                    </button>
                  </div>

                  {/* Section meals */}
                  {sectionMeals.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-[#14281c]/8 divide-y divide-[#14281c]/8">
                      {sectionMeals.map((item) => {
                        const isExpanded = expandedMealId === item.id;
                        const itemMicros = MICRONUTRIENT_DEFS.filter(
                          (d) => (item.micros?.[d.key] || 0) > 0
                        );
                        const pctGoal = Math.round(
                          (item.calories / Math.max(1, settings.dailyCalorieGoal)) * 100
                        );
                        const split = computeMacroSplit(item.protein, item.carbs, item.fat);
                        const donutR = 18;
                        const donutC = 2 * Math.PI * donutR;
                        const pLen = (split.proteinPct / 100) * donutC;
                        const cLen = (split.carbsPct / 100) * donutC;
                        const fLen = (split.fatPct / 100) * donutC;

                        return (
                          <div key={item.id} className="py-2.5 first:pt-0.5 last:pb-0">
                            <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                              <button
                                type="button"
                                onClick={() => setExpandedMealId(isExpanded ? null : item.id)}
                                className="grid grid-cols-[44px_1fr] gap-2.5 items-center text-left min-w-0"
                              >
                                <div className="w-[44px] h-[44px] relative shrink-0 flex items-center justify-center">
                                  <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90" aria-hidden="true">
                                    <circle
                                      cx="24"
                                      cy="24"
                                      r={donutR}
                                      fill="none"
                                      stroke="#e7ece2"
                                      strokeWidth="7"
                                    />
                                    {split.hasMacros && (
                                      <>
                                        {split.proteinPct > 0 && (
                                          <circle
                                            cx="24"
                                            cy="24"
                                            r={donutR}
                                            fill="none"
                                            stroke="#3f8a2a"
                                            strokeWidth="7"
                                            strokeDasharray={`${pLen} ${donutC}`}
                                            strokeDashoffset={0}
                                          />
                                        )}
                                        {split.carbsPct > 0 && (
                                          <circle
                                            cx="24"
                                            cy="24"
                                            r={donutR}
                                            fill="none"
                                            stroke="#e8a317"
                                            strokeWidth="7"
                                            strokeDasharray={`${cLen} ${donutC}`}
                                            strokeDashoffset={-pLen}
                                          />
                                        )}
                                        {split.fatPct > 0 && (
                                          <circle
                                            cx="24"
                                            cy="24"
                                            r={donutR}
                                            fill="none"
                                            stroke="#ef7b5b"
                                            strokeWidth="7"
                                            strokeDasharray={`${fLen} ${donutC}`}
                                            strokeDashoffset={-(pLen + cLen)}
                                          />
                                        )}
                                      </>
                                    )}
                                  </svg>
                                  <span className="absolute text-[9px] font-extrabold text-[#14281c] leading-none">
                                    {split.hasMacros
                                      ? split.proteinPct >= split.carbsPct && split.proteinPct >= split.fatPct
                                        ? `P${split.proteinPct}%`
                                        : split.carbsPct >= split.fatPct
                                        ? `U${split.carbsPct}%`
                                        : `M${split.fatPct}%`
                                      : '—'}
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <b className="flex items-center gap-1 text-[14.5px] font-extrabold text-[#14281c]">
                                    <span className="truncate">{item.name}</span>
                                    {isExpanded ? (
                                      <ChevronUp className="w-4 h-4 text-[#6b7b70] shrink-0" />
                                    ) : (
                                      <ChevronDown className="w-4 h-4 text-[#6b7b70] shrink-0" />
                                    )}
                                  </b>
                                  <small className="block text-[11.5px] font-semibold text-[#6b7b70]">
                                    {item.grams} g · P {item.protein} · U {item.carbs} · M {item.fat} g
                                  </small>
                                </div>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setExpandedMealId(isExpanded ? null : item.id)}
                                  className="text-right"
                                >
                                  <div className="text-[17px] font-extrabold tracking-[-0.02em] leading-none text-[#14281c]">
                                    {fmtHr(item.calories)}
                                  </div>
                                  <small className="block text-[10.5px] font-semibold text-[#6b7b70] mt-0.5">
                                    {pctGoal}% cilja
                                  </small>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteMeal(item.id)}
                                  className="w-8 h-8 rounded-full text-[#6b7b70] hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                                  aria-label="Obriši obrok"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="mt-2.5 rounded-2xl bg-white p-3 space-y-3 border border-[#14281c]/6">
                                {editingMeal?.id === item.id ? (
                                  <div className="space-y-2.5">
                                    <div>
                                      <label className="text-[11px] font-bold text-[#6b7b70]">Naziv obroka</label>
                                      <input
                                        type="text"
                                        value={editingMeal.name}
                                        onChange={(e) => setEditingMeal({ ...editingMeal, name: e.target.value })}
                                        className="w-full mt-0.5 px-3 py-2 rounded-xl bg-[#f4f6f1] text-xs font-extrabold text-[#14281c] outline-none focus:ring-2 focus:ring-[#3f8a2a]"
                                      />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                      <div>
                                        <label className="text-[11px] font-bold text-[#2f6b2a]">Kalorije (kcal)</label>
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          value={editingMeal.calories}
                                          onFocus={(e) => e.currentTarget.select()}
                                          onChange={(e) =>
                                            setEditingMeal({
                                              ...editingMeal,
                                              calories: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                            })
                                          }
                                          className="w-full mt-0.5 px-3 py-2 rounded-xl bg-[#e4f2c3] text-sm font-extrabold text-[#14281c] outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[11px] font-bold text-[#6b7b70]">Količina (g / ml)</label>
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          value={editingMeal.grams}
                                          onFocus={(e) => e.currentTarget.select()}
                                          onChange={(e) =>
                                            setEditingMeal({
                                              ...editingMeal,
                                              grams: Math.max(1, Math.round(Number(e.target.value) || 0)),
                                            })
                                          }
                                          className="w-full mt-0.5 px-3 py-2 rounded-xl bg-[#f4f6f1] text-sm font-extrabold text-[#14281c] outline-none"
                                        />
                                      </div>
                                    </div>
                                    <div className="grid grid-cols-4 gap-1.5">
                                      <div>
                                        <label className="text-[10px] font-bold text-[#3f8a2a]">Proteini (g)</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          inputMode="decimal"
                                          value={editingMeal.protein}
                                          onFocus={(e) => e.currentTarget.select()}
                                          onChange={(e) =>
                                            setEditingMeal({
                                              ...editingMeal,
                                              protein: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-full mt-0.5 px-2 py-1.5 rounded-xl bg-[#f4f6f1] text-xs font-extrabold text-center outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-[#c27a00]">Ugljik. (g)</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          inputMode="decimal"
                                          value={editingMeal.carbs}
                                          onFocus={(e) => e.currentTarget.select()}
                                          onChange={(e) =>
                                            setEditingMeal({
                                              ...editingMeal,
                                              carbs: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-full mt-0.5 px-2 py-1.5 rounded-xl bg-[#f4f6f1] text-xs font-extrabold text-center outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-[#d95b3c]">Masti (g)</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          inputMode="decimal"
                                          value={editingMeal.fat}
                                          onFocus={(e) => e.currentTarget.select()}
                                          onChange={(e) =>
                                            setEditingMeal({
                                              ...editingMeal,
                                              fat: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-full mt-0.5 px-2 py-1.5 rounded-xl bg-[#f4f6f1] text-xs font-extrabold text-center outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-[#2eaa94]">Vlakna (g)</label>
                                        <input
                                          type="number"
                                          step="0.1"
                                          inputMode="decimal"
                                          value={editingMeal.fiber}
                                          onFocus={(e) => e.currentTarget.select()}
                                          onChange={(e) =>
                                            setEditingMeal({
                                              ...editingMeal,
                                              fiber: Math.max(0, Number(e.target.value) || 0),
                                            })
                                          }
                                          className="w-full mt-0.5 px-2 py-1.5 rounded-xl bg-[#f4f6f1] text-xs font-extrabold text-center outline-none"
                                        />
                                      </div>
                                    </div>
                                    <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onUpdateMeal({
                                            ...editingMeal,
                                            name: editingMeal.name.trim() || item.name,
                                          });
                                          setEditingMeal(null);
                                        }}
                                        className="py-2 px-4 rounded-full bg-[#14281c] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                                      >
                                        <Check className="w-3.5 h-3.5" /> Spremi promjene
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingMeal(null)}
                                        className="py-2 px-3.5 rounded-full bg-[#f4f6f1] text-[#6b7b70] text-xs font-bold"
                                      >
                                        Odustani
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    {/* Macros breakdown with exact % */}
                                    <div className="grid grid-cols-4 gap-1.5 text-center">
                                      <div className="bg-[#f4f7f0] rounded-xl py-2 px-1">
                                        <div className="text-sm font-extrabold text-[#3f8a2a]">{item.protein} g</div>
                                        <div className="text-[10px] font-semibold text-[#6b7b70]">
                                          Proteini{split.hasMacros ? ` · ${split.proteinPct}%` : ''}
                                        </div>
                                      </div>
                                      <div className="bg-[#f4f7f0] rounded-xl py-2 px-1">
                                        <div className="text-sm font-extrabold text-[#c27a00]">{item.carbs} g</div>
                                        <div className="text-[10px] font-semibold text-[#6b7b70]">
                                          Ugljik.{split.hasMacros ? ` · ${split.carbsPct}%` : ''}
                                        </div>
                                      </div>
                                      <div className="bg-[#f4f7f0] rounded-xl py-2 px-1">
                                        <div className="text-sm font-extrabold text-[#d95b3c]">{item.fat} g</div>
                                        <div className="text-[10px] font-semibold text-[#6b7b70]">
                                          Masti{split.hasMacros ? ` · ${split.fatPct}%` : ''}
                                        </div>
                                      </div>
                                      <div className="bg-[#f4f7f0] rounded-xl py-2 px-1">
                                        <div className="text-sm font-extrabold text-[#2eaa94]">{item.fiber} g</div>
                                        <div className="text-[10px] font-semibold text-[#6b7b70]">Vlakna</div>
                                      </div>
                                    </div>

                                    {/* Vitamins & Minerals */}
                                    <div>
                                      <p className="text-[11.5px] font-extrabold text-[#2f6b2a] mb-1.5">
                                        Vitamini i minerali u ovom obroku:
                                      </p>
                                      {itemMicros.length > 0 || (item.micros?.extra?.length || 0) > 0 ? (
                                        <div className="flex flex-wrap gap-1.5">
                                          {itemMicros.map((d) => {
                                            const val = item.micros?.[d.key] || 0;
                                            const microPct = Math.round((val / d.dailyGoal) * 100);
                                            return (
                                              <span
                                                key={d.key}
                                                className="px-2.5 py-1 rounded-full bg-[#f4f7f0] text-[11px] font-bold text-[#14281c]"
                                              >
                                                {d.emoji} {d.label}: {val} {d.unit}{' '}
                                                <span className="text-[#2f6b2a]">({microPct}%)</span>
                                              </span>
                                            );
                                          })}
                                          {item.micros?.extra?.map((ex, i) => (
                                            <span
                                              key={i}
                                              className="px-2.5 py-1 rounded-full bg-[#e4f2c3] text-[11px] font-bold text-[#2f6b2a]"
                                            >
                                              ✨ {ex.name}: {ex.amount}
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-[11.5px] font-medium text-[#6b7b70]">
                                          Nema zabilježenih vitamina i minerala za ovaj obrok.
                                        </p>
                                      )}
                                    </div>

                                    {item.ingredientsText && (
                                      <p className="text-[11.5px] text-[#6b7b70] pt-1 border-t border-[#14281c]/8">
                                        <strong>Sastojci:</strong> {item.ingredientsText}
                                      </p>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => setEditingMeal({ ...item })}
                                      className="w-full py-2 rounded-full bg-[#f4f7f0] text-[#14281c] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                                    >
                                      <Edit3 className="w-3.5 h-3.5 text-[#2f6b2a]" />
                                      Uredi kalorije i makroe
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3.5 pb-28 pt-3">
      {/* Fresh Header */}
      <div className="flex items-center justify-between gap-3 mb-1">
        <div className="flex-1 min-w-0">
          <div className="text-[12.5px] font-semibold text-[#6b7b70]">
            {formatCroatianHeaderDate(dateKey)}
          </div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.025em] leading-[1.15] text-[#14281c]">
            Prehrana
          </h1>
        </div>
      </div>

      {/* Clear Day Switcher (Yesterday / Today / Any Day) */}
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

      {/* Draggable Cards (Hold & Drag to reorder) */}
      <DraggableStack
        items={cards}
        order={settings.nutritionCardOrder || DEFAULT_NUTRITION_ORDER}
        onReorder={onReorderCards}
      />

      {/* === CROATIAN FOOD SEARCH MODAL === */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-[#14281c]/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div className="w-full max-w-[480px] max-h-[90vh] bg-[#f4f6f1] rounded-t-[34px] sm:rounded-[34px] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-white px-5 pt-4 pb-3 border-b border-[#14281c]/8 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#14281c]">
                  Dodaj u {MEAL_TYPE_LABELS[searchMealType].label}
                </h2>
                <p className="text-xs font-semibold text-[#6b7b70]">Hrvatska baza namirnica i jela</p>
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="w-10 h-10 rounded-full bg-[#f4f6f1] flex items-center justify-center text-[#14281c]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!selectedProduct && !aiEstimate ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {/* Quick Photo / Barcode / Label buttons right inside Doručak/Ručak/Večera/Međuobrok */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      onOpenScanner('meal', searchMealType);
                    }}
                    className="py-3 px-2 rounded-2xl bg-[#14281c] text-white font-extrabold text-xs flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <Camera className="w-4 h-4" />
                    Slikaj obrok
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      onOpenScanner('barcode', searchMealType);
                    }}
                    className="py-3 px-2 rounded-2xl bg-[#e4f2c3] text-[#2f6b2a] font-extrabold text-xs flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <Barcode className="w-4 h-4" />
                    Skeniraj barkod
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      onOpenScanner('label', searchMealType);
                    }}
                    className="py-3 px-2 rounded-2xl bg-white text-[#14281c] font-extrabold text-xs flex flex-col items-center gap-1.5 shadow-2xs active:scale-95 transition-transform"
                  >
                    <FileText className="w-4 h-4" />
                    Deklaracija
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#6b7b70] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (aiError) setAiError(null);
                    }}
                    placeholder="Traži npr. pileći batak, juha od bundeve, sarma..."
                    className="w-full pl-11 pr-4 py-3.5 rounded-full bg-white text-sm font-semibold outline-none shadow-xs focus:ring-2 focus:ring-[#3f8a2a]"
                    autoFocus
                  />
                </div>

                {query.trim().length >= 2 && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleAiEstimateQuery}
                      disabled={aiEstimating}
                      className="w-full py-3 px-4 rounded-full bg-[#14281c] text-white font-extrabold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60"
                    >
                      {aiEstimating ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-[#b9e36a]" />
                      )}
                      {aiEstimating
                        ? 'AI procjenjuje kalorije i vitamine...'
                        : `Procijeni s AI: "${query.trim()}"`}
                    </button>

                    {aiError && (
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-semibold text-amber-950 flex items-center justify-between gap-2">
                        <span>
                          {aiError === 'MISSING_API_KEY'
                            ? 'Za AI procjenu unesi besplatni Gemini ključ u Postavkama.'
                            : aiError}
                        </span>
                        {aiError === 'MISSING_API_KEY' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              onGoToSettings();
                            }}
                            className="underline font-extrabold shrink-0"
                          >
                            Postavke
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleAiEstimateQuery}
                            className="px-2.5 py-1 rounded-full bg-amber-200/70 text-amber-950 font-extrabold shrink-0"
                          >
                            Pokušaj ponovno
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSearchOnline}
                      disabled={searchingOnline}
                      className="w-full py-2.5 px-4 rounded-full bg-[#e4f2c3] text-[#2f6b2a] font-bold text-xs flex items-center justify-center gap-2"
                    >
                      {searchingOnline ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Search className="w-4 h-4" />
                      )}
                      Pretraži i online hrvatsku bazu (Open Food Facts) za "{query}"
                    </button>
                  </div>
                )}

                {onlineResults.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold text-[#2f6b2a] px-1">
                      Online hrvatski proizvodi ({onlineResults.length})
                    </p>
                    {onlineResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => selectProductForLog(p)}
                        className="w-full fresh-card !rounded-[20px] p-3.5 text-left flex items-center justify-between"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-bold text-sm text-[#14281c] truncate">{p.name}</p>
                          <p className="text-xs text-[#6b7b70]">
                            {p.brand ? `${p.brand} · ` : ''}{p.calories} kcal / 100 g
                          </p>
                        </div>
                        <Plus className="w-5 h-5 text-[#2f6b2a] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {query.trim().length === 0 && frequentMeals.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold text-[#2f6b2a] px-1">
                      ⭐ Moji česti obroci (dodaj jednim dodirom)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {frequentMeals.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => quickAddFrequentMeal(m)}
                          className="px-3 py-2 rounded-2xl bg-[#e4f2c3] text-[#14281c] text-xs font-extrabold flex items-center gap-1.5 active:scale-95 transition-transform"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#2f6b2a] shrink-0" />
                          <span className="truncate max-w-[180px]">{m.name}</span>
                          <span className="text-[#2f6b2a] shrink-0">· {m.calories} kcal</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#6b7b70] px-1">
                    Hrvatska baza i tvoji proizvodi ({filteredLocalFoods.length})
                  </p>
                  {filteredLocalFoods.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectProductForLog(p)}
                      className="w-full fresh-card !rounded-[20px] p-3.5 text-left flex items-center justify-between active:scale-[0.99] transition-transform"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-bold text-sm text-[#14281c] truncate">{p.name}</p>
                        <p className="text-xs text-[#6b7b70]">
                          {p.brand ? `${p.brand} · ` : ''}
                          {p.servingLabel} ≈ {Math.round((p.calories * p.servingSizeG) / 100)} kcal
                        </p>
                      </div>
                      <Plus className="w-5 h-5 text-[#2f6b2a] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ) : aiEstimate ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="fresh-card p-5 space-y-4">
                  <div>
                    <button
                      type="button"
                      onClick={() => setAiEstimate(null)}
                      className="text-xs font-bold text-[#2f6b2a] mb-1"
                    >
                      ← Natrag na pretragu
                    </button>
                    <span className="block text-[10.5px] font-extrabold uppercase tracking-wider text-[#2f6b2a]">
                      AI procjena obroka
                    </span>
                    <input
                      type="text"
                      value={aiEstimate.mealName}
                      onChange={(e) => setAiEstimate({ ...aiEstimate, mealName: e.target.value })}
                      className="w-full text-lg font-extrabold text-[#14281c] bg-transparent border-b border-[#14281c]/12 pb-1 mt-0.5 outline-none"
                    />
                    {aiEstimate.ingredientsSummary && (
                      <p className="text-xs text-[#6b7b70] mt-1">{aiEstimate.ingredientsSummary}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-[#f4f6f1] rounded-2xl p-3">
                    <span className="text-sm font-bold min-w-0 truncate">Količina (g / ml):</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setAiEstimateGrams(Math.max(10, aiEstimateGrams - 25))}
                        className="w-9 h-9 rounded-full bg-white font-bold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        value={aiEstimateGrams}
                        onChange={(e) => setAiEstimateGrams(Math.max(1, Number(e.target.value) || 0))}
                        className="w-16 text-center font-extrabold bg-white rounded-xl py-1.5 text-sm outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setAiEstimateGrams(aiEstimateGrams + 25)}
                        className="w-9 h-9 rounded-full bg-white font-bold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const f = aiEstimateGrams / (aiEstimate.grams || 250);
                    const scaled = scaleMicros(aiEstimate.micros, f);
                    const activeMicros = MICRONUTRIENT_DEFS.filter((d) => (scaled[d.key] || 0) > 0);
                    return (
                      <>
                        <div className="grid grid-cols-4 gap-2 text-center">
                          <div className="bg-[#e4f2c3] rounded-2xl p-2">
                            <input
                              type="number"
                              inputMode="numeric"
                              aria-label="Kalorije (kcal)"
                              value={Math.round(aiEstimate.calories * f)}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setAiEstimate({ ...aiEstimate, calories: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white/75 rounded-lg py-0.5 outline-none focus:ring-2 focus:ring-[#3f8a2a]"
                            />
                            <div className="text-[10.5px] font-semibold text-[#2f6b2a] mt-0.5">kcal ✎</div>
                          </div>
                          <div className="bg-[#f4f6f1] rounded-2xl p-2">
                            <input
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              aria-label="Proteini (g)"
                              value={Math.round(aiEstimate.protein * f * 10) / 10}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setAiEstimate({ ...aiEstimate, protein: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                            />
                            <div className="text-[10.5px] text-[#6b7b70] mt-0.5">Proteini (g)</div>
                          </div>
                          <div className="bg-[#f4f6f1] rounded-2xl p-2">
                            <input
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              aria-label="Ugljikohidrati (g)"
                              value={Math.round(aiEstimate.carbs * f * 10) / 10}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setAiEstimate({ ...aiEstimate, carbs: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                            />
                            <div className="text-[10.5px] text-[#6b7b70] mt-0.5">Ugljikoh. (g)</div>
                          </div>
                          <div className="bg-[#f4f6f1] rounded-2xl p-2">
                            <input
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              aria-label="Masti (g)"
                              value={Math.round(aiEstimate.fat * f * 10) / 10}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setAiEstimate({ ...aiEstimate, fat: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                            />
                            <div className="text-[10.5px] text-[#6b7b70] mt-0.5">Masti (g)</div>
                          </div>
                        </div>

                        {(activeMicros.length > 0 || (scaled.extra?.length || 0) > 0) && (
                          <div className="bg-[#f4f7f0] rounded-2xl p-3 space-y-1.5">
                            <p className="text-xs font-bold text-[#2f6b2a]">
                              Vitamini i minerali u ovoj porciji:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {activeMicros.map((d) => (
                                <span
                                  key={d.key}
                                  className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold"
                                >
                                  {d.emoji} {d.label}: {scaled[d.key]} {d.unit}
                                </span>
                              ))}
                              {scaled.extra?.map((ex, i) => (
                                <span
                                  key={i}
                                  className="px-2.5 py-1 rounded-full bg-[#e4f2c3] text-xs font-semibold text-[#2f6b2a]"
                                >
                                  ✨ {ex.name}: {ex.amount}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={confirmAddAiEstimate}
                    className="fresh-btn-primary w-full h-[52px] font-extrabold text-[15px] flex items-center justify-center gap-2"
                  >
                    <Check className="w-5 h-5" />
                    Potvrdi i dodaj u {MEAL_TYPE_LABELS[searchMealType].label}
                  </button>
                </div>
              </div>
            ) : selectedProduct ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="fresh-card p-5 space-y-4">
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(null)}
                      className="text-xs font-bold text-[#2f6b2a] mb-1"
                    >
                      ← Natrag na pretragu
                    </button>
                    <h3 className="text-lg font-extrabold text-[#14281c]">{selectedProduct.name}</h3>
                    {selectedProduct.brand && (
                      <p className="text-xs text-[#6b7b70]">{selectedProduct.brand}</p>
                    )}
                  </div>

                  {(() => {
                    const unit = parseServingUnit(
                      selectedProduct.servingLabel,
                      selectedProduct.servingSizeG
                    );
                    const applyPieces = (count: number) => {
                      const clean = Math.max(0.25, Math.round(count * 4) / 4);
                      setSelectedPieces(clean);
                      setSelectedGrams(Math.max(1, Math.round(clean * unit.gramsPerUnit)));
                    };
                    const piecePresets = [0.5, 1, 2, 3, 4];

                    return (
                      <div className="space-y-3">
                        {/* Switcher: Komada/Porcija vs Grami */}
                        <div className="grid grid-cols-2 bg-[#e9eee4] rounded-full p-1">
                          <button
                            type="button"
                            onClick={() => setPortionMode('pieces')}
                            className={`py-2 px-2 rounded-full text-xs font-extrabold transition-all truncate ${
                              portionMode === 'pieces'
                                ? 'bg-white text-[#14281c] shadow-2xs'
                                : 'text-[#6b7b70]'
                            }`}
                          >
                            Koliko ({unit.unitLabel})
                          </button>
                          <button
                            type="button"
                            onClick={() => setPortionMode('grams')}
                            className={`py-2 px-2 rounded-full text-xs font-extrabold transition-all ${
                              portionMode === 'grams'
                                ? 'bg-white text-[#14281c] shadow-2xs'
                                : 'text-[#6b7b70]'
                            }`}
                          >
                            Grami (g)
                          </button>
                        </div>

                        {portionMode === 'pieces' ? (
                          <div className="space-y-2.5">
                            {/* Quick count chips: ½, 1, 2, 3, 4 */}
                            <div className="grid grid-cols-5 gap-1.5">
                              {piecePresets.map((cnt) => {
                                const active = Math.abs(selectedPieces - cnt) < 0.01;
                                return (
                                  <button
                                    key={cnt}
                                    type="button"
                                    onClick={() => applyPieces(cnt)}
                                    className={`py-2 rounded-full text-xs font-extrabold transition-colors ${
                                      active
                                        ? 'bg-[#14281c] text-white'
                                        : 'bg-[#f4f6f1] text-[#14281c]'
                                    }`}
                                  >
                                    {cnt === 0.5 ? '½' : cnt}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Piece stepper */}
                            <div className="flex items-center justify-between gap-2 bg-[#f4f6f1] rounded-2xl p-3">
                              <div className="min-w-0">
                                <span className="block text-sm font-bold text-[#14281c] truncate">
                                  Broj ({unit.unitLabel}):
                                </span>
                                <span className="block text-[11px] font-semibold text-[#6b7b70]">
                                  1 = {unit.gramsPerUnit} g · ukupno {selectedGrams} g
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyPieces(
                                      selectedPieces <= 1
                                        ? Math.max(0.5, selectedPieces - 0.5)
                                        : selectedPieces - 0.5
                                    )
                                  }
                                  className="w-9 h-9 rounded-full bg-white font-bold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  step="0.5"
                                  inputMode="decimal"
                                  value={selectedPieces}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) => {
                                    const v = parseFloat(e.target.value.replace(',', '.'));
                                    if (!Number.isNaN(v) && v > 0) applyPieces(v);
                                  }}
                                  className="w-14 text-center font-extrabold bg-white rounded-xl py-1.5 text-sm outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => applyPieces(selectedPieces + 0.5)}
                                  className="w-9 h-9 rounded-full bg-white font-bold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedGrams(selectedProduct.servingSizeG)}
                                className="px-3.5 py-1.5 rounded-full bg-[#e4f2c3] text-xs font-bold text-[#2f6b2a]"
                              >
                                {selectedProduct.servingLabel}
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedGrams(100)}
                                className="px-3.5 py-1.5 rounded-full bg-[#f4f6f1] text-xs font-bold"
                              >
                                100 g
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedGrams(selectedProduct.servingSizeG * 2)}
                                className="px-3.5 py-1.5 rounded-full bg-[#f4f6f1] text-xs font-bold"
                              >
                                2x porcija
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2 bg-[#f4f6f1] rounded-2xl p-3">
                              <span className="text-sm font-bold min-w-0 truncate">Količina (g):</span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setSelectedGrams(Math.max(5, selectedGrams - 15))}
                                  className="w-9 h-9 rounded-full bg-white font-bold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  value={selectedGrams}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) =>
                                    setSelectedGrams(Math.max(1, Number(e.target.value) || 0))
                                  }
                                  className="w-16 text-center font-extrabold bg-white rounded-xl py-1.5 text-sm outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => setSelectedGrams(selectedGrams + 15)}
                                  className="w-9 h-9 rounded-full bg-white font-bold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {(() => {
                    const f = selectedGrams / 100;
                    const scaled = scaleMicros(selectedProduct.micros, f);
                    const activeMicros = MICRONUTRIENT_DEFS.filter((d) => (scaled[d.key] || 0) > 0);
                    return (
                      <>
                        <div className="grid grid-cols-4 gap-2 text-center">
                          <div className="bg-[#e4f2c3] rounded-2xl p-2">
                            <input
                              type="number"
                              inputMode="numeric"
                              aria-label="Kalorije (kcal)"
                              value={Math.round(selectedProduct.calories * f)}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setSelectedProduct({ ...selectedProduct, calories: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white/75 rounded-lg py-0.5 outline-none focus:ring-2 focus:ring-[#3f8a2a]"
                            />
                            <div className="text-[10.5px] font-semibold text-[#2f6b2a] mt-0.5">kcal ✎</div>
                          </div>
                          <div className="bg-[#f4f6f1] rounded-2xl p-2">
                            <input
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              aria-label="Proteini (g)"
                              value={Math.round(selectedProduct.protein * f * 10) / 10}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setSelectedProduct({ ...selectedProduct, protein: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                            />
                            <div className="text-[10.5px] text-[#6b7b70] mt-0.5">Proteini (g)</div>
                          </div>
                          <div className="bg-[#f4f6f1] rounded-2xl p-2">
                            <input
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              aria-label="Ugljikohidrati (g)"
                              value={Math.round(selectedProduct.carbs * f * 10) / 10}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setSelectedProduct({ ...selectedProduct, carbs: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                            />
                            <div className="text-[10.5px] text-[#6b7b70] mt-0.5">Ugljikoh. (g)</div>
                          </div>
                          <div className="bg-[#f4f6f1] rounded-2xl p-2">
                            <input
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              aria-label="Masti (g)"
                              value={Math.round(selectedProduct.fat * f * 10) / 10}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value) || 0);
                                setSelectedProduct({ ...selectedProduct, fat: f > 0 ? v / f : v });
                              }}
                              className="w-full text-center text-base font-extrabold text-[#14281c] bg-white rounded-lg py-0.5 outline-none"
                            />
                            <div className="text-[10.5px] text-[#6b7b70] mt-0.5">Masti (g)</div>
                          </div>
                        </div>

                        {activeMicros.length > 0 && (
                          <div className="bg-[#f4f7f0] rounded-2xl p-3 space-y-1.5">
                            <p className="text-xs font-bold text-[#2f6b2a]">
                              Vitamini i minerali u ovoj porciji:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {activeMicros.map((d) => (
                                <span
                                  key={d.key}
                                  className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold"
                                >
                                  {d.emoji} {d.label}: {scaled[d.key]} {d.unit}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={confirmAddSelectedProduct}
                    className="fresh-btn-primary w-full h-[52px] font-extrabold text-[15px] flex items-center justify-center gap-2"
                  >
                    <Check className="w-5 h-5" />
                    Dodaj u {MEAL_TYPE_LABELS[searchMealType].label}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
