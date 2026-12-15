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
      throw new Error('Nema internetske veze ili je AI servis nedostupan.');
    }

    if (res.ok) {
      cachedWorkingModel = model;
      const json = await res.json();
      const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) {
        throw new Error('AI nije vratio odgovor. Pokušajte s jasnijom fotografijom.');
      }
      return parseJsonResponse<T>(text);
    }

    lastStatus = res.status;
    const errBody = await res.json().catch(() => null);
    lastMessage = String(errBody?.error?.message || '');

    // Auth / invalid key -> fail immediately
    if (res.status === 401 || res.status === 403 || /api key/i.test(lastMessage)) {
      throw new Error('Neispravan Gemini API ključ. Provjerite ključ u Postavkama.');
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
    throw new Error('Prekoračeno besplatno ograničenje (429). Pričekajte minutu i pokušajte ponovno.');
  }
  throw new Error(`Greška AI servisa (${lastStatus || '?'}): ${lastMessage.slice(0, 140) || 'Nepoznata greška'}`);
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

async function callGeminiVision<T>(base64Image: string, prompt: string, apiKey: string): Promise<T> {
  return callGemini<T>(
    [
      { text: prompt },
      { inline_data: { mime_type: 'image/jpeg', data: base64Image } },
    ],
    apiKey
  );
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

export async function analyzeMealPhoto(base64Image: string, apiKey: string): Promise<MealAnalysisResult> {
  const prompt = `Ti si stručni nutricionist za hrvatsku aplikaciju Mamavita. Analiziraj fotografiju obroka i vrati ISKLJUČIVO valjani JSON objekt bez dodatnog teksta.
Sve nazive napiši prirodnim hrvatskim jezikom.
Procijeni ukupnu težinu porcije na tanjuru u gramima, kalorije, makronutrijente i sve bitne vitamine i minerale koje ovaj obrok sadrži.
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
    "omega3": 0.2,
    "extra": [{"name": "Vitamin B6", "amount": "0.5 mg"}]
  }
}
Koristi realne brojeve za prikazanu porciju (ne po 100g, nego za cijeli prikazani obrok). Izostavi ili stavi 0 za nutrijente kojih nema.`;

  return callGeminiVision<MealAnalysisResult>(base64Image, prompt, apiKey);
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

export async function analyzeFoodLabelPhoto(base64Image: string, apiKey: string): Promise<LabelAnalysisResult> {
  const prompt = `Ti si stručni asistent za čitanje deklaracija i popisa sastojaka hrane za hrvatsku aplikaciju Mamavita.
Pročitaj fotografiju deklaracije / hranjivih vrijednosti i/ili popisa sastojaka proizvoda.
VAŽNO: Pažljivo izvuci SVE vitamine i minerale koji pišu na deklaraciji ili u sastojcima (npr. Vitamin C, Vitamin D, B12, B6, Niacin, Folna kiselina, Kalcij, Željezo, Magnezij, Kalij, Cink, Selen, Omega-3, Jod, Biotin itd.).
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

  return callGeminiVision<LabelAnalysisResult>(base64Image, prompt, apiKey);
}

async function callGeminiText<T>(prompt: string, apiKey: string): Promise<T> {
  return callGemini<T>([{ text: prompt }], apiKey);
}

export async function analyzeMealText(description: string, apiKey: string): Promise<MealAnalysisResult> {
  const prompt = `Ti si stručni nutricionist za hrvatsku aplikaciju Mamavita.
Korisnica je opisala što je pojela: "${description}"
Procijeni realnu težinu porcije, kalorije, makronutrijente i vitamine/minerale. Vrati ISKLJUČIVO valjani JSON:
{
  "mealName": "Kratak jasan naziv obroka na hrvatskom",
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
    "zinc": 0, "selenium": 0, "omega3": 0
  }
}`;
  return callGeminiText<MealAnalysisResult>(prompt, apiKey);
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

export async function analyzePillPhoto(base64Image: string, apiKey: string): Promise<PillAnalysisResult> {
  const prompt = `Analiziraj fotografiju kutije ili bočice lijeka, vitamina ili dodatka prehrani za hrvatsku aplikaciju Mamavita.
Pažljivo pročitaj naziv, brend, dozu, oblik, KOLIKO KOMADA ima u pakiranju (boxSize — npr. 30, 60, 20) i SVE vitamine i minerale po jednoj dozi (micros).
Napomena za jedinice u micros: vitaminD u µg (npr. 2000 IU = 50 µg), vitaminC u mg, vitaminB12 u µg, vitaminA u µg, vitaminE u mg, folate u µg, iron u mg, calcium u mg, magnesium u mg, potassium u mg, zinc u mg, selenium u µg, omega3 u g.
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
    "zinc": 0, "selenium": 0, "omega3": 0
  }
}
Dopuštene vrijednosti za suggestedTimes: "jutro", "podne", "vecer", "spavanje", "po_potrebi".`;

  return callGeminiVision<PillAnalysisResult>(base64Image, prompt, apiKey);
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

export async function analyzeSkincarePhoto(base64Image: string, apiKey: string): Promise<SkincareAnalysisResult> {
  const prompt = `Analiziraj fotografiju proizvoda za njegu kože (krema, serum, čistač, SPF, tonik, maska...) za hrvatsku aplikaciju Mamavita.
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

  return callGeminiVision<SkincareAnalysisResult>(base64Image, prompt, apiKey);
}
