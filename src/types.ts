export interface ExtraNutrient {
  name: string;
  amount: string;
}

export interface MicroNutrients {
  vitaminA?: number; // µg
  vitaminC?: number; // mg
  vitaminD?: number; // µg
  vitaminE?: number; // mg
  vitaminB12?: number; // µg
  folate?: number; // µg
  iron?: number; // mg
  calcium?: number; // mg
  magnesium?: number; // mg
  potassium?: number; // mg
  zinc?: number; // mg
  selenium?: number; // µg
  omega3?: number; // g
  extra?: ExtraNutrient[];
}

export interface MicroNutrientDef {
  key: keyof Omit<MicroNutrients, 'extra'>;
  label: string;
  unit: string;
  dailyGoal: number;
  emoji: string;
}

export const MICRONUTRIENT_DEFS: MicroNutrientDef[] = [
  { key: 'vitaminC', label: 'Vitamin C', unit: 'mg', dailyGoal: 80, emoji: '🍊' },
  { key: 'vitaminD', label: 'Vitamin D', unit: 'µg', dailyGoal: 15, emoji: '☀️' },
  { key: 'vitaminB12', label: 'Vitamin B12', unit: 'µg', dailyGoal: 2.5, emoji: '⚡' },
  { key: 'vitaminA', label: 'Vitamin A', unit: 'µg', dailyGoal: 700, emoji: '🥕' },
  { key: 'vitaminE', label: 'Vitamin E', unit: 'mg', dailyGoal: 12, emoji: '🌻' },
  { key: 'folate', label: 'Folna kiselina', unit: 'µg', dailyGoal: 400, emoji: '🥬' },
  { key: 'calcium', label: 'Kalcij', unit: 'mg', dailyGoal: 1000, emoji: '🥛' },
  { key: 'iron', label: 'Željezo', unit: 'mg', dailyGoal: 14, emoji: '🩸' },
  { key: 'magnesium', label: 'Magnezij', unit: 'mg', dailyGoal: 320, emoji: '🌿' },
  { key: 'potassium', label: 'Kalij', unit: 'mg', dailyGoal: 3000, emoji: '🍌' },
  { key: 'zinc', label: 'Cink', unit: 'mg', dailyGoal: 8, emoji: '🛡️' },
  { key: 'selenium', label: 'Selen', unit: 'µg', dailyGoal: 55, emoji: '🌰' },
  { key: 'omega3', label: 'Omega-3', unit: 'g', dailyGoal: 1.1, emoji: '🐟' },
];

export type MealType = 'dorucak' | 'rucak' | 'vecera' | 'meduobrok';

export const MEAL_TYPE_LABELS: Record<MealType, { label: string; emoji: string }> = {
  dorucak: { label: 'Doručak', emoji: '🌅' },
  rucak: { label: 'Ručak', emoji: '🍽️' },
  vecera: { label: 'Večera', emoji: '🌙' },
  meduobrok: { label: 'Međuobrok', emoji: '🍎' },
};

export interface FoodProduct {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  category: string;
  calories: number; // per 100g
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  servingSizeG: number;
  servingLabel: string;
  micros?: MicroNutrients;
  ingredientsText?: string;
  source: 'croatian_db' | 'openfoodfacts' | 'ai_scan' | 'custom';
}

export interface MealEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  name: string;
  brand?: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  micros?: MicroNutrients;
  ingredientsText?: string;
  photoUrl?: string;
  createdAt: number;
}

export interface DailyNutritionMeta {
  waterGlasses: number;
  brazilNutDone: boolean;
  brazilNutCount: number;
  journalText?: string;
  mood?: 'odlicno' | 'dobro' | 'umorno' | 'lose';
  steps?: number;
}

export interface ExerciseEntry {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  minutes: number;
  caloriesBurned: number;
  createdAt: number;
}

export interface BodyMeasurement {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg?: number;
  waistCm?: number;
  hipsCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  note?: string;
  createdAt: number;
}

export interface BloodPressureEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  systolic: number; // gornji (mmHg)
  diastolic: number; // donji (mmHg)
  pulse?: number; // otkucaji/min
  note?: string;
  createdAt: number;
}

export type BloodSugarContext = 'nataste' | 'prije_obroka' | 'nakon_obroka' | 'navecer';

export const BLOOD_SUGAR_CONTEXT_LABELS: Record<BloodSugarContext, string> = {
  nataste: 'Natašte',
  prije_obroka: 'Prije obroka',
  nakon_obroka: '2h nakon obroka',
  navecer: 'Navečer',
};

export interface BloodSugarEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  mmolL: number; // mmol/L (npr. 5.4)
  context: BloodSugarContext;
  note?: string;
  createdAt: number;
}

export type PillTimeSlot = 'jutro' | 'podne' | 'vecer' | 'spavanje' | 'po_potrebi';

export const PILL_TIME_LABELS: Record<PillTimeSlot, { label: string; emoji: string; defaultTime: string }> = {
  jutro: { label: 'Jutro', emoji: '🌅', defaultTime: '08:00' },
  podne: { label: 'Podne / Ručak', emoji: '☀️', defaultTime: '13:00' },
  vecer: { label: 'Večer', emoji: '🌆', defaultTime: '20:00' },
  spavanje: { label: 'Prije spavanja', emoji: '🌙', defaultTime: '22:00' },
  po_potrebi: { label: 'Po potrebi', emoji: '✨', defaultTime: '' },
};

export type PillForm = 'tableta' | 'kapsula' | 'kapi' | 'prah' | 'drugo';

export interface PillItem {
  id: string;
  name: string;
  brand?: string;
  dosage: string;
  form: PillForm;
  times: PillTimeSlot[];
  pillsPerDose: number;
  boxSize: number;
  remainingCount: number;
  lowStockThreshold: number;
  note?: string;
  micros?: MicroNutrients;
  active: boolean;
  createdAt: number;
}

export type PillLogStatus = 'taken' | 'skipped';

export type SkincareCategory =
  | 'cistac'
  | 'piling'
  | 'tonik'
  | 'serum'
  | 'oci'
  | 'krema'
  | 'spf'
  | 'maska';

export const SKINCARE_CATEGORY_ORDER: Record<
  SkincareCategory,
  { label: string; order: number; emoji: string }
> = {
  cistac: { label: 'Čistač', order: 1, emoji: '🫧' },
  piling: { label: 'Piling', order: 2, emoji: '✨' },
  tonik: { label: 'Tonik / Esencija', order: 3, emoji: '💧' },
  serum: { label: 'Serum', order: 4, emoji: '🧪' },
  oci: { label: 'Krema za oči', order: 5, emoji: '👁️' },
  krema: { label: 'Krema', order: 6, emoji: '🧴' },
  maska: { label: 'Maska', order: 7, emoji: '🧖‍♀️' },
  spf: { label: 'Zaštita (SPF)', order: 8, emoji: '☀️' },
};

export type SkincareRoutineSlot = 'jutro' | 'vecer';

export interface SkincareItem {
  id: string;
  name: string;
  brand?: string;
  category: SkincareCategory;
  routine: SkincareRoutineSlot[];
  daysOfWeek: number[]; // 0=Ned, 1=Pon, ..., 6=Sub (empty = every day)
  keyIngredients: string[];
  ingredientSummaryHr?: string;
  paoMonths?: number;
  openedDate?: string; // YYYY-MM-DD
  note?: string;
  photoUrl?: string;
  active: boolean;
  createdAt: number;
}

export interface AppSettings {
  momName: string;
  dailyCalorieGoal: number;
  dailyProteinGoal: number;
  dailyCarbsGoal: number;
  dailyFatGoal: number;
  dailyWaterGoal: number;
  dailyStepGoal?: number;
  largeText: boolean;
  geminiApiKey: string;
  notificationsEnabled: boolean;
  lowStockNotify: boolean;
  reminderTimes: {
    jutro: string;
    podne: string;
    vecer: string;
    spavanje: string;
  };
  homeCardOrder?: string[];
  nutritionCardOrder?: string[];
}

export type TeaTimeSlot = 'jutro' | 'nakon_obroka' | 'poslijepodne' | 'vecer' | 'bilo_kada';

export const TEA_TIME_LABELS: Record<TeaTimeSlot, { label: string; emoji: string }> = {
  jutro: { label: 'Ujutro', emoji: '🌅' },
  nakon_obroka: { label: 'Nakon obroka', emoji: '🍽️' },
  poslijepodne: { label: 'Poslijepodne', emoji: '☀️' },
  vecer: { label: 'Navečer', emoji: '🌙' },
  bilo_kada: { label: 'Bilo kada', emoji: '✨' },
};

export interface TeaItem {
  id: string;
  name: string;
  suggestedTime: TeaTimeSlot;
  suggestionReason: string;
  micros?: MicroNutrients;
  createdAt: number;
}

export interface MamavitaData {
  settings: AppSettings;
  customProducts: FoodProduct[];
  meals: MealEntry[];
  dailyMeta: Record<string, DailyNutritionMeta>; // YYYY-MM-DD
  pills: PillItem[];
  pillLogs: Record<string, Record<string, PillLogStatus>>; // date -> `${pillId}__${slot}` -> status
  skincare: SkincareItem[];
  skincareLogs: Record<string, Record<string, boolean>>; // date -> `${itemId}__${slot}` -> done
  exercises: ExerciseEntry[];
  measurements: BodyMeasurement[];
  bloodPressure: BloodPressureEntry[];
  bloodSugar: BloodSugarEntry[];
  teas: TeaItem[];
}

export type ActiveTab = 'danas' | 'prehrana' | 'tablete' | 'njega' | 'pregled' | 'postavke';

export type ScannerMode = 'meal' | 'barcode' | 'label' | 'pill' | 'skincare';
