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
