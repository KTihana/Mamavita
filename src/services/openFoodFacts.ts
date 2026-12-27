import { FoodProduct, MicroNutrients } from '../types';

function num(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
}

// Open Food Facts API v2 stores *_100g mass micronutrients in grams (SI base unit),
// while *_unit is only the display unit from the label (e.g. "mg" or "µg").
export function parseOffMicros(n: Record<string, unknown>): MicroNutrients {
  const micros: MicroNutrients = {};

  const toMg = (key: string) => {
    const val = Number(n[`${key}_100g`]);
    if (!Number.isFinite(val) || val <= 0) return undefined;
    // In OFF, *_100g is in grams (e.g. 0.12 = 120 mg). If val > 10, treat as already in mg.
    const mg = val <= 10 ? val * 1000 : val;
    return Math.round(mg * 10) / 10;
  };

  const toUg = (key: string) => {
    const val = Number(n[`${key}_100g`]);
    if (!Number.isFinite(val) || val <= 0) return undefined;
    // In OFF, *_100g is in grams (e.g. 0.000005 = 5 µg). If val > 0.05, treat as already in µg.
    const ug = val <= 0.05 ? val * 1_000_000 : val;
    return Math.round(ug * 10) / 10;
  };

  micros.vitaminC = toMg('vitamin-c');
  micros.vitaminE = toMg('vitamin-e');
  micros.iron = toMg('iron');
  micros.calcium = toMg('calcium');
  micros.magnesium = toMg('magnesium');
  micros.potassium = toMg('potassium');
  micros.zinc = toMg('zinc');

  micros.vitaminA = toUg('vitamin-a');
  micros.vitaminD = toUg('vitamin-d');
  micros.vitaminB12 = toUg('vitamin-b12');
  micros.folate = toUg('folates') ?? toUg('vitamin-b9');
  micros.selenium = toUg('selenium');

  const omega3Raw = Number(n['omega-3-fat_100g']);
  if (Number.isFinite(omega3Raw) && omega3Raw > 0) {
    const o3Unit = String(n['omega-3-fat_unit'] || 'g').toLowerCase();
    const o3g = o3Unit === 'mg' && omega3Raw > 30 ? omega3Raw / 1000 : omega3Raw;
    micros.omega3 = Math.round(o3g * 100) / 100;
  }

  const extra: { name: string; amount: string }[] = [];
  const extrasMap: [string, string, 'mg' | 'ug'][] = [
    ['vitamin-b1', 'Vitamin B1 (Tiamin)', 'mg'],
    ['vitamin-b2', 'Vitamin B2 (Riboflavin)', 'mg'],
    ['vitamin-pp', 'Vitamin B3 (Niacin)', 'mg'],
    ['vitamin-b6', 'Vitamin B6', 'mg'],
    ['biotin', 'Biotin (B7)', 'ug'],
    ['vitamin-k', 'Vitamin K', 'ug'],
    ['iodine', 'Jod', 'ug'],
    ['phosphorus', 'Fosfor', 'mg'],
  ];

  for (const [k, label, unit] of extrasMap) {
    const val = unit === 'mg' ? toMg(k) : toUg(k);
    if (val && val > 0) {
      extra.push({ name: label, amount: `${val} ${unit === 'ug' ? 'µg' : 'mg'}` });
    }
  }
  if (extra.length > 0) micros.extra = extra;

  return micros;
}

function mapOffProduct(p: Record<string, unknown>, barcode?: string): FoodProduct | null {
  const name =
    (p.product_name_hr as string) ||
    (p.product_name as string) ||
    (p.generic_name_hr as string) ||
    (p.generic_name as string);
  if (!name) return null;

  const n = (p.nutriments as Record<string, unknown>) || {};
  const kcal =
    num(n['energy-kcal_100g']) ||
    (num(n['energy_100g']) ? Math.round(num(n['energy_100g']) / 4.184) : 0);

  const servingQty = num(p.serving_quantity) || 100;

  return {
    id: `off-${barcode || p.code || Date.now()}`,
    name: name.trim(),
    brand: ((p.brands as string) || '').split(',')[0].trim() || undefined,
    barcode: barcode || (p.code as string) || undefined,
    category: 'Skenirani proizvod',
    calories: Math.round(kcal),
    protein: num(n['proteins_100g']),
    carbs: num(n['carbohydrates_100g']),
    fat: num(n['fat_100g']),
    fiber: num(n['fiber_100g']),
    servingSizeG: servingQty > 0 && servingQty <= 500 ? servingQty : 100,
    servingLabel: (p.serving_size as string) || `${servingQty} g`,
    micros: parseOffMicros(n),
    ingredientsText:
      (p.ingredients_text_hr as string) || (p.ingredients_text as string) || undefined,
    source: 'openfoodfacts',
  };
}

export async function lookupBarcodeFood(barcode: string): Promise<FoodProduct | null> {
  const clean = barcode.replace(/\D/g, '');
  if (!clean) return null;

  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${clean}.json`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json.status !== 1 || !json.product) return null;
    return mapOffProduct(json.product, clean);
  } catch {
    return null;
  }
}

export async function searchOpenFoodFactsHr(query: string): Promise<FoodProduct[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const url = `https://hr.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      q
    )}&search_simple=1&action=process&json=1&page_size=12&fields=code,product_name,product_name_hr,brands,nutriments,serving_size,serving_quantity,ingredients_text,ingredients_text_hr`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    const products = (json.products || []) as Record<string, unknown>[];
    return products
      .map((p) => mapOffProduct(p))
      .filter((x): x is FoodProduct => x !== null && x.calories >= 0);
  } catch {
    return [];
  }
}

export interface BeautyProductLookup {
  name: string;
  brand?: string;
  ingredients?: string;
}

export async function lookupBarcodeSkincare(barcode: string): Promise<BeautyProductLookup | null> {
  const clean = barcode.replace(/\D/g, '');
  if (!clean) return null;
  try {
    const res = await fetch(`https://world.openbeautyfacts.org/api/v2/product/${clean}.json`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json.status !== 1 || !json.product) return null;
    const p = json.product;
    const name = p.product_name_hr || p.product_name;
    if (!name) return null;
    return {
      name: String(name).trim(),
      brand: p.brands ? String(p.brands).split(',')[0].trim() : undefined,
      ingredients: p.ingredients_text_hr || p.ingredients_text || undefined,
    };
  } catch {
    return null;
  }
}
