import { FoodProduct, MicroNutrients } from '../types';

function num(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
}

// Open Food Facts stores some micronutrients in grams per 100g; convert cleanly to mg / µg
function parseOffMicros(n: Record<string, unknown>): MicroNutrients {
  const micros: MicroNutrients = {};

  const toMg = (key: string) => {
    const val = Number(n[`${key}_100g`]);
    if (!Number.isFinite(val) || val <= 0) return undefined;
    const unit = String(n[`${key}_unit`] || 'g').toLowerCase();
    if (unit === 'mg') return Math.round(val * 10) / 10;
    if (unit === 'µg' || unit === 'ug' || unit === 'mcg') return Math.round((val / 1000) * 10) / 10;
    return Math.round(val * 1000 * 10) / 10; // grams -> mg
  };

  const toUg = (key: string) => {
    const val = Number(n[`${key}_100g`]);
    if (!Number.isFinite(val) || val <= 0) return undefined;
    const unit = String(n[`${key}_unit`] || 'g').toLowerCase();
    if (unit === 'µg' || unit === 'ug' || unit === 'mcg') return Math.round(val * 10) / 10;
    if (unit === 'mg') return Math.round(val * 1000 * 10) / 10;
    return Math.round(val * 1_000_000 * 10) / 10; // grams -> µg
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

  const omega3 = Number(n['omega-3-fat_100g']);
  if (Number.isFinite(omega3) && omega3 > 0) {
    micros.omega3 = Math.round(omega3 * 10) / 10;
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
