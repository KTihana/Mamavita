import {
  BloodSugarContext,
  MamavitaData,
  MicroNutrients,
  MICRONUTRIENT_DEFS,
} from '../types';
import {
  getDailyMeta,
  getTakenPillMicros,
  getTodayKey,
  shiftDateKey,
  sumMicros,
} from '../services/storage';

export interface MacroSplit {
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  hasMacros: boolean;
}

/**
 * Computes calorie-weighted macro percentages (P: 4 kcal/g, C: 4 kcal/g, F: 9 kcal/g)
 * that always sum cleanly to 100% when any macro is present.
 */
export function computeMacroSplit(protein: number, carbs: number, fat: number): MacroSplit {
  const pKcal = Math.max(0, Number(protein) || 0) * 4;
  const cKcal = Math.max(0, Number(carbs) || 0) * 4;
  const fKcal = Math.max(0, Number(fat) || 0) * 9;
  const total = pKcal + cKcal + fKcal;

  if (total <= 0) {
    return { proteinPct: 0, carbsPct: 0, fatPct: 0, hasMacros: false };
  }

  const rawP = (pKcal / total) * 100;
  const rawC = (cKcal / total) * 100;
  const rawF = (fKcal / total) * 100;

  let proteinPct = Math.round(rawP);
  let carbsPct = Math.round(rawC);
  let fatPct = Math.round(rawF);

  // Ensure percentages sum to exactly 100%
  const diff = 100 - (proteinPct + carbsPct + fatPct);
  if (diff !== 0) {
    const largest = [
      { key: 'p', val: rawP },
      { key: 'c', val: rawC },
      { key: 'f', val: rawF },
    ].sort((a, b) => b.val - a.val)[0].key;
    if (largest === 'p') proteinPct += diff;
    else if (largest === 'c') carbsPct += diff;
    else fatPct += diff;
  }

  return { proteinPct, carbsPct, fatPct, hasMacros: true };
}

export interface BloodPressureStatus {
  label: string;
  bg: string;
  text: string;
}

/**
 * Classifies adult blood pressure (mmHg) according to ESC/ESH guidelines.
 */
export function classifyBloodPressure(systolic: number, diastolic: number): BloodPressureStatus {
  if (systolic < 90 || diastolic < 60) {
    return { label: 'Nizak tlak', bg: '#e5f3ff', text: '#1d6fb8' };
  }
  if (systolic >= 140 || diastolic >= 90) {
    return { label: 'Povišen tlak', bg: '#fde8e8', text: '#b91c1c' };
  }
  if (systolic >= 130 || diastolic >= 85) {
    return { label: 'Visoko normalan', bg: '#fff3d6', text: '#a15c00' };
  }
  if (systolic >= 120 || diastolic >= 80) {
    return { label: 'Normalan', bg: '#e4f2c3', text: '#2f6b2a' };
  }
  return { label: 'Optimalan', bg: '#e4f2c3', text: '#2f6b2a' };
}

/**
 * Classifies adult blood glucose (mmol/L) according to standard European/Croatian clinical ranges.
 */
export function classifyBloodSugar(
  mmolL: number,
  context: BloodSugarContext
): BloodPressureStatus {
  if (mmolL < 3.9) {
    return { label: 'Nizak šećer', bg: '#e5f3ff', text: '#1d6fb8' };
  }
  const isFasting = context === 'nataste' || context === 'prije_obroka';
  if (isFasting) {
    if (mmolL <= 5.5) return { label: 'Normalan', bg: '#e4f2c3', text: '#2f6b2a' };
    if (mmolL <= 6.9) return { label: 'Povišen', bg: '#fff3d6', text: '#a15c00' };
    return { label: 'Visok šećer', bg: '#fde8e8', text: '#b91c1c' };
  }
  if (mmolL <= 7.8) return { label: 'Normalan', bg: '#e4f2c3', text: '#2f6b2a' };
  if (mmolL <= 11.0) return { label: 'Povišen', bg: '#fff3d6', text: '#a15c00' };
  return { label: 'Visok šećer', bg: '#fde8e8', text: '#b91c1c' };
}

export interface ServingUnitInfo {
  unitLabel: string; // e.g. "kivi", "jaje", "šnita", "kom", "šalica", "tanjur", "porcija"
  gramsPerUnit: number; // grams for 1 unit
  defaultCount: number; // e.g. 1 for "1 kivi (75 g)", 2 for "2 sarme (250 g)", 0.5 for "pola avokada (75 g)"
}

/**
 * Extracts a countable unit and per-unit gram weight from a Croatian servingLabel
 * (e.g. "1 kivi (75 g)" -> { unitLabel: "kivi", gramsPerUnit: 75, defaultCount: 1 }).
 */
export function parseServingUnit(servingLabel: string, servingSizeG: number): ServingUnitInfo {
  const safeG = Math.max(1, servingSizeG || 100);
  const raw = (servingLabel || '').trim();
  // Remove parenthetical weight e.g. "(75 g)" or "(200 ml)"
  const withoutParens = raw.replace(/\([^)]*\)/g, '').trim();

  // "pola avokada" -> 0.5 of whole unit (2 * safeG per whole)
  const halfMatch = withoutParens.match(/^pola\s+(.+)$/i);
  if (halfMatch) {
    return {
      unitLabel: halfMatch[1].trim(),
      gramsPerUnit: Math.round(safeG * 2),
      defaultCount: 0.5,
    };
  }

  // Leading count like "1 kivi", "1 srednja jabuka", "2 sarme", "5 komada", "2 šnite"
  const numMatch = withoutParens.match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/);
  if (numMatch) {
    const count = parseFloat(numMatch[1].replace(',', '.'));
    if (Number.isFinite(count) && count > 0) {
      let label = numMatch[2].trim();
      // Drop filler adjectives like "srednja ", "mala ", "velika "
      label = label.replace(/^(srednj[aeio]|mal[aeio]|velik[aeio])\s+/i, '').trim();
      // Simplify "komada" -> "kom", "paprike s umakom" -> "paprike"
      if (/^komad/i.test(label)) label = 'kom';
      const gramsPerUnit = Math.max(1, Math.round((safeG / count) * 10) / 10);
      return {
        unitLabel: label || 'kom',
        gramsPerUnit,
        defaultCount: count,
      };
    }
  }

  // Fallback for "porcija", "šaka", "zdjelica", etc.
  if (withoutParens && !/^\d+\s*(g|ml)$/i.test(withoutParens)) {
    return {
      unitLabel: withoutParens,
      gramsPerUnit: safeG,
      defaultCount: 1,
    };
  }

  return {
    unitLabel: 'porcija',
    gramsPerUnit: safeG,
    defaultCount: 1,
  };
}

export type OverviewPeriod = '7d' | '30d' | 'all';

export interface NutritionAverages {
  activeDays: number;
  avgCalories: number;
  avgProtein: number;
  avgCarbs: number;
  avgFat: number;
  avgFiber: number;
  avgMicros: MicroNutrients;
  dailyCalories: { dateKey: string; calories: number }[];
}

/**
 * Computes average daily calories, macros, and micronutrients across active (logged) days
 * within the last 7 days, last 30 days, or all recorded days.
 */
export function computeNutritionAverages(
  data: MamavitaData,
  period: OverviewPeriod,
  todayKey: string = getTodayKey()
): NutritionAverages {
  const cutoffKey =
    period === '7d'
      ? shiftDateKey(todayKey, -6)
      : period === '30d'
      ? shiftDateKey(todayKey, -29)
      : null;

  const mealsByDate = new Map<string, typeof data.meals>();
  for (const m of data.meals) {
    if (cutoffKey && m.date < cutoffKey) continue;
    if (m.date > todayKey) continue;
    const arr = mealsByDate.get(m.date);
    if (arr) arr.push(m);
    else mealsByDate.set(m.date, [m]);
  }

  const activeDateKeys = Array.from(mealsByDate.keys()).sort();
  const activeDays = activeDateKeys.length;

  let sumKcal = 0;
  let sumP = 0;
  let sumC = 0;
  let sumF = 0;
  let sumFiber = 0;
  const microTotals: Record<string, number> = {};

  for (const dk of activeDateKeys) {
    const dayMeals = mealsByDate.get(dk) || [];
    for (const m of dayMeals) {
      sumKcal += m.calories;
      sumP += m.protein;
      sumC += m.carbs;
      sumF += m.fat;
      sumFiber += m.fiber;
    }

    const meta = getDailyMeta(data, dk);
    const hasNutMeal = dayMeals.some((m) => m.id === `brazil-nut-${dk}`);
    const dayMicros = sumMicros(
      [...dayMeals.map((m) => m.micros), ...getTakenPillMicros(data, dk)],
      meta.brazilNutDone && !hasNutMeal,
      1
    );

    for (const def of MICRONUTRIENT_DEFS) {
      const v = dayMicros[def.key];
      if (typeof v === 'number' && !Number.isNaN(v) && v > 0) {
        microTotals[def.key] = (microTotals[def.key] || 0) + v;
      }
    }
  }

  const avgMicros: MicroNutrients = {};
  if (activeDays > 0) {
    for (const def of MICRONUTRIENT_DEFS) {
      const total = microTotals[def.key] || 0;
      if (total > 0) {
        const precision = def.key === 'omega3' ? 100 : 10;
        avgMicros[def.key] = Math.round((total / activeDays) * precision) / precision;
      }
    }
  }

  // Build daily calories series for the chart
  const dailyCalories: { dateKey: string; calories: number }[] = [];
  if (period === '7d' || period === '30d') {
    const count = period === '7d' ? 7 : 30;
    for (let i = count - 1; i >= 0; i--) {
      const dk = shiftDateKey(todayKey, -i);
      const dayMeals = mealsByDate.get(dk) || [];
      dailyCalories.push({
        dateKey: dk,
        calories: Math.round(dayMeals.reduce((acc, m) => acc + m.calories, 0)),
      });
    }
  } else {
    // All-time: show every active logged day (up to last 30 active days for crisp bar display)
    const keysToShow = activeDateKeys.slice(-30);
    for (const dk of keysToShow) {
      const dayMeals = mealsByDate.get(dk) || [];
      dailyCalories.push({
        dateKey: dk,
        calories: Math.round(dayMeals.reduce((acc, m) => acc + m.calories, 0)),
      });
    }
  }

  return {
    activeDays,
    avgCalories: activeDays > 0 ? Math.round(sumKcal / activeDays) : 0,
    avgProtein: activeDays > 0 ? Math.round((sumP / activeDays) * 10) / 10 : 0,
    avgCarbs: activeDays > 0 ? Math.round((sumC / activeDays) * 10) / 10 : 0,
    avgFat: activeDays > 0 ? Math.round((sumF / activeDays) * 10) / 10 : 0,
    avgFiber: activeDays > 0 ? Math.round((sumFiber / activeDays) * 10) / 10 : 0,
    avgMicros,
    dailyCalories,
  };
}
