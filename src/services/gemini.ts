import { MicroNutrients, PillForm, PillTimeSlot, SkincareCategory, SkincareRoutineSlot } from '../types';

const PREFERRED_MODELS = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.0-flash'];
let cachedWorkingModel: string | null = null;

export function compressImageFile(file: File, maxDim = 1024, quality = 0.8): Promise<{ base64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Neuspjela obrada slike.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1];
        resolve({ base64, dataUrl });
      };
      img.onerror = () => reject(new Error('Nije moguće učitati odabranu sliku.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Greška pri čitanju datoteke.'));
    reader.readAsDataURL(file);
  });
}

function resolveApiKey(apiKey: string): string {
  const key = apiKey.trim() || (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || '';
  if (!key) throw new Error('MISSING_API_KEY');
  return key;
}

async function discoverAvailableModels(key: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const models = (data.models || []) as { name?: string; supportedGenerationMethods?: string[] }[];
    const valid = models
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && m.name)
      .map((m) => String(m.name).replace(/^models\//, ''));

    // Prefer flash / lightweight models first
    return valid.sort((a, b) => {
      const score = (s: string) =>
        s.includes('flash') && !s.includes('thinking') && !s.includes('8b') ? 0 : s.includes('flash') ? 1 : 2;
      return score(a) - score(b);
    });
  } catch {
    return [];
  }
}

function parseJsonResponse<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    const cleaned = text.replace(/```json|```/g, '').trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    return JSON.parse(match ? match[0] : cleaned) as T;
  }
}

async function callGemini<T>(
  parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }>,
  apiKey: string
): Promise<T> {
  const key = resolveApiKey(apiKey);
  const tried = new Set<string>();
  const queue = cachedWorkingModel
    ? [cachedWorkingModel, ...PREFERRED_MODELS.filter((m) => m !== cachedWorkingModel)]
    : [...PREFERRED_MODELS];

  let discovered = false;
  let lastStatus = 0;
  let lastMessage = '';

  while (queue.length > 0) {
    const model = queue.shift()!;
    if (tried.has(model)) continue;
    tried.add(model);

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
      });
    } catch {
      throw new Error('Nema internetske veze. Provjeri Wi-Fi ili mobilne podatke pa pokušaj ponovno.');
    }

    if (res.ok) {
      cachedWorkingModel = model;
      const json = await res.json();
      const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) {
        throw new Error('Nisam uspjela jasno prepoznati. Pokušaj ponovno s jasnijom slikom ili opisom.');
      }
      return parseJsonResponse<T>(text);
    }

    lastStatus = res.status;
    const errBody = await res.json().catch(() => null);
    lastMessage = String(errBody?.error?.message || '');

    // Auth / invalid key -> fail immediately
    if (res.status === 401 || res.status === 403 || /api key/i.test(lastMessage)) {
      throw new Error('AI ključ nije ispravan. Otvori Postavke i provjeri Gemini ključ.');
    }

    // Model not found or rate-limited -> discover active models on this key and try next
    if ((res.status === 404 || res.status === 429) && !discovered) {
      discovered = true;
      const liveModels = await discoverAvailableModels(key);
      for (const lm of liveModels) {
        if (!tried.has(lm)) queue.push(lm);
      }
    }
  }

  if (lastStatus === 429) {
    throw new Error('AI se trenutno malo odmara. Pričekaj pola minute i pokušaj ponovno.');
  }
  if (lastStatus >= 500) {
    throw new Error('AI servis je privremeno zauzet. Pokušaj ponovno za trenutak.');
  }
  throw new Error('Nije uspjelo povezivanje s AI servisom. Provjeri internet i pokušaj ponovno.');
}

export async function testGeminiApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  try {
    const key = resolveApiKey(apiKey);
    const models = await discoverAvailableModels(key);
    if (models.length === 0) {
      return { ok: false, message: 'Ključ nije valjan ili nema pristup Gemini modelima.' };
    }
    const res = await callGemini<{ ok?: boolean }>([{ text: 'Vrati samo JSON: {"ok": true}' }], key);
    return {
      ok: Boolean(res),
      message: `Ključ radi! Aktivni model: ${cachedWorkingModel || models[0]} ✓`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Greška pri provjeri ključa.';
    return { ok: false, message: msg === 'MISSING_API_KEY' ? 'Unesi API ključ.' : msg };
  }
}

async function callGeminiVision<T>(
  base64Images: string | string[],
  prompt: string,
  apiKey: string
): Promise<T> {
  const images = Array.isArray(base64Images) ? base64Images : [base64Images];
  const parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }> = [
    { text: prompt },
    ...images.map((data) => ({ inline_data: { mime_type: 'image/jpeg', data } })),
  ];
  return callGemini<T>(parts, apiKey);
}

const MICROS_UNIT_RULES = `STROGA PRAVILA ZA JEDINICE U "micros" (svi brojevi moraju biti čisti brojevi, bez teksta):
- vitaminA: u µg (mikrogrami RAE)
- vitaminC: u mg
- vitaminD: u µg (1000 IU = 25 µg)
- vitaminE: u mg
- vitaminB12: u µg
- folate: u µg
- iron: u mg
- calcium: u mg
- magnesium: u mg
- potassium: u mg
- zinc: u mg
- selenium: u µg
- omega3: ISKLJUČIVO u GRAMIMA (g), NIKAD u miligramima! Primjer: 100 mg = 0.1, 20 mg = 0.02. Kava, čaj, voda, kruh, riža, voće i većina mliječnih proizvoda imaju 0 g Omega-3! Samo masna riba (losos, srdele, skuša), orasi, chia/lanene sjemenke i omega-3 dodaci imaju značajan Omega-3.
VAŽNO: Za svaki vitamin ili mineral kojeg u namirnici NEMA ili ga ima samo u zanemarivim tragovima, OBAVEZNO stavi 0. Nemoj izmišljati ni napuhavati vrijednosti.`;

function parseMicroNumber(
  val: unknown,
  targetUnit: 'g' | 'mg' | 'ug',
  key: keyof Omit<MicroNutrients, 'extra'>
): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase().replace(',', '.');
    const m = s.match(/(\d+(?:\.\d+)?)/);
    if (!m) return 0;
    const n = parseFloat(m[1]);
    if (!Number.isFinite(n) || n <= 0) return 0;
    if (/\biu\b|i\.j\.|\bij\b/.test(s)) {
      if (key === 'vitaminD') return n * 0.025;
      if (key === 'vitaminA') return n * 0.3;
      if (key === 'vitaminE') return n * 0.67;
    }
    if (/µg|ug|mcg/.test(s)) {
      if (targetUnit === 'ug') return n;
      if (targetUnit === 'mg') return n / 1000;
      return n / 1_000_000;
    }
    if (/mg/.test(s)) {
      if (targetUnit === 'mg') return n;
      if (targetUnit === 'g') return n / 1000;
      return n * 1000;
    }
    if (/\bg\b/.test(s)) {
      if (targetUnit === 'g') return n;
      if (targetUnit === 'mg') return n * 1000;
      return n * 1_000_000;
    }
    return n;
  }
  return 0;
}

export function sanitizeMicros(
  raw: unknown,
  opts?: { isSupplement?: boolean; isPer100g?: boolean }
): MicroNutrients {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  // Normalize snake_case / hyphenated keys if AI returns e.g. vitamin_c or omega_3
  const norm: Record<string, unknown> = { ...obj };
  for (const [k, v] of Object.entries(obj)) {
    const camel = k.replace(/[-_]([a-z0-9])/gi, (_, c: string) => c.toUpperCase());
    if (!(camel in norm)) norm[camel] = v;
  }
  const out: MicroNutrients = {};

  const units: Record<keyof Omit<MicroNutrients, 'extra'>, 'g' | 'mg' | 'ug'> = {
    vitaminA: 'ug',
    vitaminC: 'mg',
    vitaminD: 'ug',
    vitaminE: 'mg',
    vitaminB12: 'ug',
    folate: 'ug',
    iron: 'mg',
    calcium: 'mg',
    magnesium: 'mg',
    potassium: 'mg',
    zinc: 'mg',
    selenium: 'ug',
    omega3: 'g',
  };

  for (const key of Object.keys(units) as (keyof Omit<MicroNutrients, 'extra'>)[]) {
    let v = parseMicroNumber(norm[key], units[key], key);
    if (v <= 0) continue;
    // Guard against Gemini accidentally returning omega3 in mg instead of g
    const omega3Threshold = opts?.isPer100g ? 25 : 10;
    if (key === 'omega3' && v > omega3Threshold) {
      v = v / 1000;
    }
    // Guard against Gemini returning vitamin D in IU instead of µg for meals
    if (key === 'vitaminD' && !opts?.isSupplement && v > 200) {
      v = v * 0.025;
    }
    const precision = key === 'omega3' ? 100 : 10;
    const rounded = Math.round(v * precision) / precision;
    if (rounded > 0) {
      out[key] = rounded;
    }
  }

  if (Array.isArray(obj.extra)) {
    const cleanExtra = obj.extra
      .filter((x): x is { name?: unknown; amount?: unknown } => Boolean(x && typeof x === 'object'))
      .map((x) => ({
        name: String(x.name || '').trim(),
        amount: String(x.amount || '').trim(),
      }))
      .filter((x) => x.name && x.amount && !/^0(\s*[a-zµ]+)?$/i.test(x.amount));
    if (cleanExtra.length > 0) {
      out.extra = cleanExtra;
    }
  }

  return out;
}

function safeNonNeg(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export interface MealAnalysisResult {
  mealName: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  micros: MicroNutrients;
  ingredientsSummary: string;
}

export async function analyzeMealPhoto(
  base64Images: string | string[],
  apiKey: string,
  extraNote?: string
): Promise<MealAnalysisResult> {
  const noteBlock = extraNote?.trim()
    ? `\nVAŽNA DODATNA NAPOMENA KORISNICE (obavezno uzmi u obzir za točniju procjenu kalorija, porcije i sastojaka): "${extraNote.trim()}"`
    : '';
  const prompt = `Ti si stručni nutricionist za hrvatsku aplikaciju Mamavita. Analiziraj fotografiju (ili više fotografija iz različitih kutova) obroka ili napitka i vrati ISKLJUČIVO valjani JSON objekt bez dodatnog teksta.
Sve nazive napiši prirodnim hrvatskim jezikom.
Ako su priložene 2 ili više fotografija, kombiniraj sve informacije s njih (npr. glavno jelo + prilog/salata ili više kutova istog obroka — nemoj dvostruko brojati isti tanjur ako je samo drugi kut).${noteBlock}
Procijeni ukupnu težinu porcije u gramima/ml, kalorije, makronutrijente i realne vitamine i minerale koje ovaj obrok/napitak sadrži.
${MICROS_UNIT_RULES}
JSON shema:
{
  "mealName": "Kratak jasan naziv obroka na hrvatskom (npr. Piletina na žaru s rižom i salatom)",
  "grams": 320,
  "calories": 480,
  "protein": 38,
  "carbs": 46,
  "fat": 14,
  "fiber": 5,
  "ingredientsSummary": "Kratki popis prepoznatih sastojaka na hrvatskom",
  "micros": {
    "vitaminA": 120,
    "vitaminC": 18,
    "vitaminD": 0,
    "vitaminE": 2.1,
    "vitaminB12": 0.4,
    "folate": 45,
    "iron": 2.2,
    "calcium": 65,
    "magnesium": 52,
    "potassium": 520,
    "zinc": 2.4,
    "selenium": 28,
    "omega3": 0,
    "extra": [{"name": "Vitamin B6", "amount": "0.5 mg"}]
  }
}
Koristi realne brojeve za prikazanu porciju (ne po 100g, nego za cijeli prikazani obrok).`;

  const res = await callGeminiVision<MealAnalysisResult>(base64Images, prompt, apiKey);
  return {
    mealName: String(res.mealName || 'Obrok').trim(),
    grams: Math.max(1, Math.round(safeNonNeg(res.grams, 200))),
    calories: Math.round(safeNonNeg(res.calories)),
    protein: Math.round(safeNonNeg(res.protein) * 10) / 10,
    carbs: Math.round(safeNonNeg(res.carbs) * 10) / 10,
    fat: Math.round(safeNonNeg(res.fat) * 10) / 10,
    fiber: Math.round(safeNonNeg(res.fiber) * 10) / 10,
    ingredientsSummary: String(res.ingredientsSummary || '').trim(),
    micros: sanitizeMicros(res.micros),
  };
}

export interface LabelAnalysisResult {
  name: string;
  brand?: string;
  servingSizeG: number;
  servingLabel: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  ingredientsText: string;
  microsPer100g: MicroNutrients;
}

export async function analyzeFoodLabelPhoto(
  base64Images: string | string[],
  apiKey: string,
  extraNote?: string
): Promise<LabelAnalysisResult> {
  const noteBlock = extraNote?.trim()
    ? `\nDODATNA NAPOMENA KORISNICE: "${extraNote.trim()}"`
    : '';
  const prompt = `Ti si stručni asistent za čitanje deklaracija i popisa sastojaka hrane za hrvatsku aplikaciju Mamavita.
Pročitaj fotografiju (ili više fotografija — npr. prednja strana ambalaže + poleđina s tablicom hranjivih vrijednosti i sastojcima) proizvoda.${noteBlock}
VAŽNO: Spoji informacije sa SVIH priloženih fotografija i pažljivo izvuci SVE vitamine i minerale koji pišu na deklaraciji ili u sastojcima (npr. Vitamin C, Vitamin D, B12, B6, Niacin, Folna kiselina, Kalcij, Željezo, Magnezij, Kalij, Cink, Selen, Omega-3, Jod, Biotin itd.) preračunate na 100 g / 100 ml proizvoda.
${MICROS_UNIT_RULES}
Vrati ISKLJUČIVO valjani JSON bez dodatnog teksta:
{
  "name": "Naziv proizvoda na hrvatskom",
  "brand": "Brend ako je vidljiv ili prazan string",
  "servingSizeG": 100,
  "servingLabel": "1 porcija (100 g)",
  "caloriesPer100g": 240,
  "proteinPer100g": 8.5,
  "carbsPer100g": 32.0,
  "fatPer100g": 7.5,
  "fiberPer100g": 3.2,
  "ingredientsText": "Prepisani ili sažeti sastojci na hrvatskom",
  "microsPer100g": {
    "vitaminA": 0,
    "vitaminC": 0,
    "vitaminD": 0,
    "vitaminE": 0,
    "vitaminB12": 0,
    "folate": 0,
    "iron": 0,
    "calcium": 0,
    "magnesium": 0,
    "potassium": 0,
    "zinc": 0,
    "selenium": 0,
    "omega3": 0,
    "extra": [{"name": "Naziv dodatnog vitamina/minerala", "amount": "količina s jedinicom"}]
  }
}
Ako je na slici samo popis sastojaka bez tablice kalorija, procijeni realne vrijednosti na 100 g na temelju sastojaka.`;

  const res = await callGeminiVision<LabelAnalysisResult>(base64Images, prompt, apiKey);
  return {
    ...res,
    name: String(res.name || 'Skenirani proizvod').trim(),
    brand: res.brand ? String(res.brand).trim() : undefined,
    servingSizeG: Math.max(1, Math.round(safeNonNeg(res.servingSizeG, 100))),
    servingLabel: String(res.servingLabel || `${res.servingSizeG || 100} g`).trim(),
    caloriesPer100g: Math.round(safeNonNeg(res.caloriesPer100g)),
    proteinPer100g: Math.round(safeNonNeg(res.proteinPer100g) * 10) / 10,
    carbsPer100g: Math.round(safeNonNeg(res.carbsPer100g) * 10) / 10,
    fatPer100g: Math.round(safeNonNeg(res.fatPer100g) * 10) / 10,
    fiberPer100g: Math.round(safeNonNeg(res.fiberPer100g) * 10) / 10,
    ingredientsText: String(res.ingredientsText || '').trim(),
    microsPer100g: sanitizeMicros(res.microsPer100g, { isPer100g: true }),
  };
}

async function callGeminiText<T>(prompt: string, apiKey: string): Promise<T> {
  return callGemini<T>([{ text: prompt }], apiKey);
}

export async function analyzeMealText(description: string, apiKey: string): Promise<MealAnalysisResult> {
  const prompt = `Ti si stručni nutricionist za hrvatsku aplikaciju Mamavita.
Korisnica je opisala što je pojela ili popila: "${description}"
Ako je navela više stvari u jednoj rečenici (npr. "kava s mlijekom i dva kuhana jaja"), zbroji ih sve zajedno u jednu jasnu procjenu i sve ih kratko navedi u mealName.
Procijeni realnu ukupnu težinu porcije (u gramima ili ml), kalorije, makronutrijente i realne vitamine i minerale ZA CIJELU OPISANU PORCIJU (ne po 100g).
${MICROS_UNIT_RULES}
Vrati ISKLJUČIVO valjani JSON:
{
  "mealName": "Kratak jasan naziv obroka ili napitka na hrvatskom",
  "grams": 250,
  "calories": 380,
  "protein": 22,
  "carbs": 35,
  "fat": 14,
  "fiber": 4,
  "ingredientsSummary": "Sažetak namirnica na hrvatskom",
  "micros": {
    "vitaminA": 0, "vitaminC": 0, "vitaminD": 0, "vitaminE": 0, "vitaminB12": 0,
    "folate": 0, "iron": 0, "calcium": 0, "magnesium": 0, "potassium": 0,
    "zinc": 0, "selenium": 0, "omega3": 0,
    "extra": []
  }
}`;
  const res = await callGeminiText<MealAnalysisResult>(prompt, apiKey);
  return {
    mealName: String(res.mealName || description.slice(0, 40)).trim(),
    grams: Math.max(1, Math.round(safeNonNeg(res.grams, 200))),
    calories: Math.round(safeNonNeg(res.calories)),
    protein: Math.round(safeNonNeg(res.protein) * 10) / 10,
    carbs: Math.round(safeNonNeg(res.carbs) * 10) / 10,
    fat: Math.round(safeNonNeg(res.fat) * 10) / 10,
    fiber: Math.round(safeNonNeg(res.fiber) * 10) / 10,
    ingredientsSummary: String(res.ingredientsSummary || '').trim(),
    micros: sanitizeMicros(res.micros),
  };
}

export interface PillAnalysisResult {
  name: string;
  brand?: string;
  dosage: string;
  form: PillForm;
  boxSize: number;
  pillsPerDose: number;
  suggestedTimes: PillTimeSlot[];
  note: string;
  micros?: MicroNutrients;
}

export async function analyzePillPhoto(
  base64Images: string | string[],
  apiKey: string
): Promise<PillAnalysisResult> {
  const prompt = `Analiziraj fotografiju (ili više fotografija — npr. prednja strana kutije i poleđina s tablicom sastojaka/vitamina) lijeka, vitamina ili dodatka prehrani za hrvatsku aplikaciju Mamavita.
VAŽNO: Kombiniraj informacije sa SVIH priloženih fotografija! S prednje strane pročitaj naziv, brend i broj komada (boxSize), a s poleđine pažljivo pročitaj točnu dozu, upute i SVE vitamine i minerale po jednoj dozi (micros).
${MICROS_UNIT_RULES}
Vrati ISKLJUČIVO valjani JSON:
{
  "name": "Naziv lijeka ili suplementa na hrvatskom",
  "brand": "Proizvođač / brend",
  "dosage": "Jačina / doza (npr. 375 mg ili 2000 IU)",
  "form": "tableta" | "kapsula" | "kapi" | "prah" | "drugo",
  "boxSize": 30,
  "pillsPerDose": 1,
  "suggestedTimes": ["jutro"],
  "note": "Kratka korisna napomena na hrvatskom (npr. Uzeti uz obrok)",
  "micros": {
    "vitaminD": 0, "vitaminC": 0, "vitaminB12": 0, "vitaminA": 0, "vitaminE": 0,
    "folate": 0, "iron": 0, "calcium": 0, "magnesium": 0, "potassium": 0,
    "zinc": 0, "selenium": 0, "omega3": 0,
    "extra": []
  }
}
Dopuštene vrijednosti za suggestedTimes: "jutro", "podne", "vecer", "spavanje", "po_potrebi".`;

  const res = await callGeminiVision<PillAnalysisResult>(base64Images, prompt, apiKey);
  return {
    ...res,
    micros: sanitizeMicros(res.micros, { isSupplement: true }),
  };
}

export interface SkincareAnalysisResult {
  name: string;
  brand?: string;
  category: SkincareCategory;
  routine: SkincareRoutineSlot[];
  keyIngredients: string[];
  ingredientSummaryHr: string;
  paoMonths: number;
  note: string;
}

export async function analyzeSkincarePhoto(
  base64Images: string | string[],
  apiKey: string
): Promise<SkincareAnalysisResult> {
  const prompt = `Analiziraj fotografiju (ili više fotografija — npr. prednja strana i poleđina sa sastojcima) proizvoda za njegu kože (krema, serum, čistač, SPF, tonik, maska...) za hrvatsku aplikaciju Mamavita.
Kombiniraj naziv i brend s prednje strane te ključne sastojke i PAO rok (npr. 12M) s poleđine.
Vrati ISKLJUČIVO valjani JSON na jednostavnom, razumljivom hrvatskom jeziku:
{
  "name": "Naziv proizvoda",
  "brand": "Brend",
  "category": "cistac" | "piling" | "tonik" | "serum" | "oci" | "krema" | "spf" | "maska",
  "routine": ["jutro", "vecer"],
  "keyIngredients": ["Hijaluronska kiselina", "Niacinamid"],
  "ingredientSummaryHr": "Jedna jednostavna rečenica na hrvatskom za što je proizvod dobar",
  "paoMonths": 12,
  "note": "Kratak savjet za nanošenje na hrvatskom"
}`;

  return callGeminiVision<SkincareAnalysisResult>(base64Images, prompt, apiKey);
}
