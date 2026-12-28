import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeMicros } from '../src/services/gemini';
import { inferPillMicros, scaleMicros, sumMicros, getTakenPillMicros, createInitialData } from '../src/services/storage';
import { parseOffMicros } from '../src/services/openFoodFacts';
import {
  computeMacroSplit,
  classifyBloodPressure,
  classifyBloodSugar,
  parseServingUnit,
  computeNutritionAverages,
} from '../src/utils/nutritionMath';
import { suggestTeaTiming } from '../src/data/teas';
import { CROATIAN_FOODS } from '../src/data/croatianFoods';

test('sanitizeMicros: prevents coffee omega-3 mg-as-g bug', () => {
  // If AI mistakenly returns 15 (thinking 15 mg) for a meal/drink, it converts to 0.02 g, NOT 15 g (100%)
  const res = sanitizeMicros({ omega3: 15, calcium: 48, potassium: 85 });
  assert.equal(res.omega3, 0.02);
  assert.equal(res.calcium, 48);
  assert.equal(res.potassium, 85);

  // Zero stays omitted/undefined
  const coffeeZero = sanitizeMicros({ omega3: 0, vitaminD: 0, calcium: 45 });
  assert.equal(coffeeZero.omega3, undefined);
  assert.equal(coffeeZero.vitaminD, undefined);
  assert.equal(coffeeZero.calcium, 45);
});

test('sanitizeMicros: handles string units, IU, snake_case, and salmon', () => {
  const res = sanitizeMicros({
    vitamin_d: '2000 IU',
    omega_3: '2.3 g',
    vitamin_c: '80 mg',
    selenium: '55 µg',
    extra: [
      { name: 'Vitamin B6', amount: '0.5 mg' },
      { name: 'Empty', amount: '0 mg' },
    ],
  });
  assert.equal(res.vitaminD, 50);
  assert.equal(res.omega3, 2.3);
  assert.equal(res.vitaminC, 80);
  assert.equal(res.selenium, 55);
  assert.deepEqual(res.extra, [{ name: 'Vitamin B6', amount: '0.5 mg' }]);

  // Per-100g chia seeds (17.8 g omega3) should NOT be divided by 1000
  const chia = sanitizeMicros({ omega3: 17.8 }, { isPer100g: true });
  assert.equal(chia.omega3, 17.8);

  // Supplement capsule returning 1000 (mg) should be converted to 1 g
  const supp = sanitizeMicros({ omega3: 1000 }, { isSupplement: true });
  assert.equal(supp.omega3, 1);
});

test('inferPillMicros: accurate parsing and no false magnesium on "mg" dosage in name', () => {
  const vitC = inferPillMicros('Vitamin C 1000 mg', '1000 mg');
  assert.equal(vitC.vitaminC, 1000);
  assert.equal(vitC.magnesium, undefined, 'Vitamin C 1000 mg must NOT add Magnesium!');

  const mag = inferPillMicros('Magnezij Direkt', '375 mg');
  assert.equal(mag.magnesium, 375);

  const vitD = inferPillMicros('Vitamin D3', '2000 IU');
  assert.equal(vitD.vitaminD, 50);

  const omega = inferPillMicros('Omega-3 kapsule', '1000 mg');
  assert.equal(omega.omega3, 1);
});

test('scaleMicros & sumMicros: accurate scaling, summing, and no Brazil nut double counting', () => {
  const scaled = scaleMicros({ omega3: 0.4, vitaminC: 25, calcium: 120 }, 1.5);
  assert.equal(scaled.omega3, 0.6);
  assert.equal(scaled.vitaminC, 37.5);
  assert.equal(scaled.calcium, 180);

  const summed = sumMicros(
    [
      { vitaminC: 20, omega3: 0.25, extra: [{ name: 'Vitamin B6', amount: '0.5 mg' }] },
      { vitaminC: 30, omega3: 0.35, extra: [{ name: 'Vitamin B6', amount: '0.4 mg' }] },
    ],
    false
  );
  assert.equal(summed.vitaminC, 50);
  assert.equal(summed.omega3, 0.6);
  assert.deepEqual(summed.extra, [{ name: 'Vitamin B6', amount: '0.9 mg' }]);

  // Brazil nut meal present -> brazilNutDone passed as false to sumMicros -> no double count
  const withNutMeal = sumMicros([{ selenium: 95.9, magnesium: 18.8 }], false);
  assert.equal(withNutMeal.selenium, 95.9);
});

test('getTakenPillMicros: only counts pills marked taken on that date', () => {
  const data = createInitialData();
  data.pills.push({
    id: 'p1',
    name: 'Vitamin D3',
    dosage: '1000 IU',
    form: 'kapsula',
    times: ['jutro'],
    pillsPerDose: 1,
    boxSize: 30,
    remainingCount: 29,
    lowStockThreshold: 7,
    micros: { vitaminD: 25 },
    active: true,
    createdAt: 1,
  });
  assert.equal(getTakenPillMicros(data, '2026-12-27').length, 0);
  data.pillLogs['2026-12-27'] = { p1__jutro: 'taken' };
  const taken = getTakenPillMicros(data, '2026-12-27');
  assert.equal(taken.length, 1);
  assert.equal(taken[0].vitaminD, 25);
});

test('parseOffMicros: converts Open Food Facts grams to mg and µg accurately', () => {
  const micros = parseOffMicros({
    calcium_100g: 0.12,
    calcium_unit: 'mg',
    'vitamin-c_100g': 0.04,
    'vitamin-c_unit': 'mg',
    'vitamin-d_100g': 0.000005,
    'vitamin-d_unit': 'µg',
    'omega-3-fat_100g': 1.2,
    'omega-3-fat_unit': 'g',
  });
  assert.equal(micros.calcium, 120);
  assert.equal(micros.vitaminC, 40);
  assert.equal(micros.vitaminD, 5);
  assert.equal(micros.omega3, 1.2);
});

test('computeMacroSplit: dynamic calorie-weighted macro percentages always sum to 100%', () => {
  // Grilled chicken: 31g protein (124 kcal), 0g carbs, 3.6g fat (32.4 kcal) -> ~79% P, 0% C, 21% F
  const chicken = computeMacroSplit(31, 0, 3.6);
  assert.equal(chicken.hasMacros, true);
  assert.equal(chicken.proteinPct + chicken.carbsPct + chicken.fatPct, 100);
  assert.ok(chicken.proteinPct >= 78 && chicken.proteinPct <= 80);

  // Olive oil: 0P, 0C, 10F -> 100% fat
  const oil = computeMacroSplit(0, 0, 10);
  assert.deepEqual(oil, { proteinPct: 0, carbsPct: 0, fatPct: 100, hasMacros: true });

  // Black tea / water: 0 macros
  const water = computeMacroSplit(0, 0, 0);
  assert.equal(water.hasMacros, false);
});

test('classifyBloodPressure: ESC/ESH categories are accurate', () => {
  assert.equal(classifyBloodPressure(85, 55).label, 'Nizak tlak');
  assert.equal(classifyBloodPressure(115, 75).label, 'Optimalan');
  assert.equal(classifyBloodPressure(124, 82).label, 'Normalan');
  assert.equal(classifyBloodPressure(135, 86).label, 'Visoko normalan');
  assert.equal(classifyBloodPressure(145, 92).label, 'Povišen tlak');
});

test('classifyBloodSugar: Croatian mmol/L fasting & post-meal ranges are accurate', () => {
  assert.equal(classifyBloodSugar(3.5, 'nataste').label, 'Nizak šećer');
  assert.equal(classifyBloodSugar(5.2, 'nataste').label, 'Normalan');
  assert.equal(classifyBloodSugar(6.2, 'nataste').label, 'Povišen');
  assert.equal(classifyBloodSugar(7.5, 'nataste').label, 'Visok šećer');
  assert.equal(classifyBloodSugar(7.2, 'nakon_obroka').label, 'Normalan');
  assert.equal(classifyBloodSugar(9.4, 'nakon_obroka').label, 'Povišen');
  assert.equal(classifyBloodSugar(12.1, 'nakon_obroka').label, 'Visok šećer');
});

test('suggestTeaTiming: gives smart Croatian timing recommendations', () => {
  assert.equal(suggestTeaTiming('Zeleni čaj').suggestedTime, 'jutro');
  assert.equal(suggestTeaTiming('Kamilica').suggestedTime, 'vecer');
  assert.equal(suggestTeaTiming('Menta').suggestedTime, 'nakon_obroka');
  assert.equal(suggestTeaTiming('Kopriva').suggestedTime, 'jutro');
  assert.equal(suggestTeaTiming('Šipak').suggestedTime, 'bilo_kada');
});

test('parseServingUnit: extracts natural piece counts and grams per unit', () => {
  assert.deepEqual(parseServingUnit('1 kivi (75 g)', 75), {
    unitLabel: 'kivi',
    gramsPerUnit: 75,
    defaultCount: 1,
  });
  assert.deepEqual(parseServingUnit('1 srednja jabuka (180 g)', 180), {
    unitLabel: 'jabuka',
    gramsPerUnit: 180,
    defaultCount: 1,
  });
  assert.deepEqual(parseServingUnit('2 sarme (250 g)', 250), {
    unitLabel: 'sarme',
    gramsPerUnit: 125,
    defaultCount: 2,
  });
  assert.deepEqual(parseServingUnit('pola avokada (75 g)', 75), {
    unitLabel: 'avokada',
    gramsPerUnit: 150,
    defaultCount: 0.5,
  });
});

test('computeNutritionAverages: accurately averages 7d, 30d, and all-time active days', () => {
  const data = createInitialData();
  data.meals.push(
    {
      id: 'm1',
      date: '2026-12-28',
      mealType: 'dorucak',
      name: 'Jaja',
      grams: 120,
      calories: 1600,
      protein: 80,
      carbs: 180,
      fat: 50,
      fiber: 20,
      micros: { vitaminC: 80, omega3: 1.0 },
      createdAt: 1,
    },
    {
      id: 'm2',
      date: '2026-12-26',
      mealType: 'rucak',
      name: 'Piletina',
      grams: 300,
      calories: 2000,
      protein: 100,
      carbs: 220,
      fat: 70,
      fiber: 30,
      micros: { vitaminC: 40, omega3: 0.4 },
      createdAt: 2,
    },
    {
      id: 'm3',
      date: '2026-11-01', // older than 30 days
      mealType: 'vecera',
      name: 'Juha',
      grams: 300,
      calories: 1200,
      protein: 60,
      carbs: 140,
      fat: 30,
      fiber: 10,
      micros: { vitaminC: 0, omega3: 0.1 },
      createdAt: 3,
    }
  );

  const avg7 = computeNutritionAverages(data, '7d', '2026-12-28');
  assert.equal(avg7.activeDays, 2);
  assert.equal(avg7.avgCalories, 1800);
  assert.equal(avg7.avgProtein, 90);
  assert.equal(avg7.avgMicros.vitaminC, 60);
  assert.equal(avg7.avgMicros.omega3, 0.7);

  const avgAll = computeNutritionAverages(data, 'all', '2026-12-28');
  assert.equal(avgAll.activeDays, 3);
  assert.equal(avgAll.avgCalories, 1600);
  assert.equal(avgAll.avgProtein, 80);
  assert.equal(avgAll.avgMicros.vitaminC, 40);
  assert.equal(avgAll.avgMicros.omega3, 0.5);
});

test('CROATIAN_FOODS: all entries valid, unique, realistic calories & micros', () => {
  const ids = new Set<string>();
  assert.ok(CROATIAN_FOODS.length >= 120, 'Database should have 120+ foods');
  for (const f of CROATIAN_FOODS) {
    assert.ok(!ids.has(f.id), `Duplicate ID: ${f.id}`);
    ids.add(f.id);
    assert.ok(f.servingSizeG > 0, `Invalid servingSizeG on ${f.id}`);
    const est = f.protein * 4 + f.carbs * 4 + f.fat * 9;
    assert.ok(
      Math.abs(est - f.calories) <= Math.max(45, f.calories * 0.35),
      `Calorie mismatch on ${f.id}: ${f.calories} vs ${Math.round(est)}`
    );
    if (f.micros?.omega3) {
      assert.ok(f.micros.omega3 <= 20, `Unrealistic omega3 on ${f.id}: ${f.micros.omega3}`);
    }
  }
});
