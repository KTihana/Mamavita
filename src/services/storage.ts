import { registerPlugin } from '@capacitor/core';
import {
  AppSettings,
  DailyNutritionMeta,
  MamavitaData,
  MicroNutrients,
  MICRONUTRIENT_DEFS,
} from '../types';
import { isCapacitorNative } from './updates';

interface BackupPluginInterface {
  saveJson(opts: { filename: string; content: string }): Promise<{ saved: boolean; cancelled?: boolean }>;
}

const BackupPlugin = registerPlugin<BackupPluginInterface>('Backup');

const STORAGE_KEY = 'mamavita_data_v1';

export function getTodayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCroatianDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const today = getTodayKey();
  const yesterday = getTodayKey(new Date(Date.now() - 86400000));
  const months = [
    'sij', 'velj', 'ožu', 'tra', 'svi', 'lip',
    'srp', 'kol', 'ruj', 'lis', 'stu', 'pro',
  ];
  const base = `${d}. ${months[m - 1]}`;
  if (dateKey === today) return `Danas, ${base}`;
  if (dateKey === yesterday) return `Jučer, ${base}`;
  const days = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
  return `${days[dt.getDay()]}, ${base}`;
}

export function formatCroatianHeaderDate(dateKey: string = getTodayKey()): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const days = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
  const monthsFull = [
    'siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja',
    'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca',
  ];
  return `${days[dt.getDay()]}, ${d}. ${monthsFull[m - 1]}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getTodayKey(dt);
}

export function getGreetingHr(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Dobro jutro';
  if (h < 18) return 'Dobar dan';
  return 'Dobra večer';
}

export const DEFAULT_SETTINGS: AppSettings = {
  momName: 'Mama',
  dailyCalorieGoal: 1850,
  dailyProteinGoal: 85,
  dailyCarbsGoal: 200,
  dailyFatGoal: 60,
  dailyWaterGoal: 8,
  dailyStepGoal: 6000,
  largeText: false,
  geminiApiKey: '',
  notificationsEnabled: false,
  lowStockNotify: true,
  reminderTimes: {
    jutro: '08:00',
    podne: '13:00',
    vecer: '20:00',
    spavanje: '22:00',
  },
};

export function createInitialData(): MamavitaData {
  const today = getTodayKey();
  return {
    settings: { ...DEFAULT_SETTINGS },
    customProducts: [],
    meals: [],
    dailyMeta: {
      [today]: { waterGlasses: 0, brazilNutDone: false, brazilNutCount: 1 },
    },
    pills: [],
    pillLogs: {},
    skincare: [],
    skincareLogs: {},
    exercises: [],
    measurements: [],
    bloodPressure: [],
    bloodSugar: [],
    teas: [],
  };
}

export function loadData(): MamavitaData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialData();
    const parsed = JSON.parse(raw) as Partial<MamavitaData>;
    const initial = createInitialData();
    // remove any old example items that earlier versions pre-filled
    const notSample = (x: { id: string }) => !x.id.startsWith('sample-');
    return {
      ...initial,
      ...parsed,
      pills: (parsed.pills || []).filter(notSample),
      skincare: (parsed.skincare || []).filter(notSample),
      exercises: Array.isArray(parsed.exercises) ? parsed.exercises : [],
      measurements: Array.isArray(parsed.measurements) ? parsed.measurements : [],
      bloodPressure: Array.isArray(parsed.bloodPressure) ? parsed.bloodPressure : [],
      bloodSugar: Array.isArray(parsed.bloodSugar) ? parsed.bloodSugar : [],
      teas: Array.isArray(parsed.teas) ? parsed.teas : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        reminderTimes: {
          ...DEFAULT_SETTINGS.reminderTimes,
          ...(parsed.settings?.reminderTimes || {}),
        },
      },
    };
  } catch {
    return createInitialData();
  }
}

export function saveData(data: MamavitaData): void {
  try {
    // Strip heavy base64 images so localStorage stays ultra-lightweight
    const lean: MamavitaData = {
      ...data,
      meals: data.meals.map(({ photoUrl: _p, ...m }) => m),
      skincare: data.skincare.map(({ photoUrl: _p, ...s }) => s),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lean));
  } catch (err) {
    console.error('Greška pri spremanju podataka:', err);
  }
}

export function inferPillMicros(name: string, dosage: string): MicroNutrients {
  const n = name.toLowerCase();
  const d = dosage.toLowerCase().replace(',', '.');
  const numMatch = d.match(/(\d+(?:\.\d+)?)/);
  const rawVal = numMatch ? parseFloat(numMatch[1]) : 0;
  const isIU = /\biu\b|i\.j\.|ij/.test(d);
  const isUg = /µg|ug|mcg/.test(d);
  const isG = /\d\s*g\b/.test(d) && !/mg|µg|ug|mcg/.test(d);

  const micros: MicroNutrients = {};

  if (/vitamin\s*d|d3|kolekalciferol/.test(n)) {
    const ug = isIU ? rawVal * 0.025 : isUg ? rawVal : rawVal > 100 ? rawVal * 0.025 : rawVal || 25;
    micros.vitaminD = Math.round(ug * 10) / 10;
  }
  if (/vitamin\s*c|askorb/.test(n)) {
    micros.vitaminC = Math.round((isG ? rawVal * 1000 : rawVal || 500) * 10) / 10;
  }
  if (/b12|kobalamin/.test(n)) {
    micros.vitaminB12 = Math.round((rawVal || 100) * 10) / 10;
  }
  if (/vitamin\s*a|retinol|beta[\s-]*karoten/.test(n)) {
    micros.vitaminA = Math.round((isIU ? rawVal * 0.3 : rawVal || 800) * 10) / 10;
  }
  if (/vitamin\s*e|tokoferol/.test(n)) {
    micros.vitaminE = Math.round((isIU ? rawVal * 0.67 : rawVal || 12) * 10) / 10;
  }
  if (/foln|folat|b9/.test(n)) {
    micros.folate = Math.round((rawVal || 400) * 10) / 10;
  }
  if (/magnezij|magnesium/.test(n) || (!/\d\s*mg\b/.test(n) && /\bmg\b/.test(n))) {
    micros.magnesium = Math.round((rawVal || 300) * 10) / 10;
  }
  if (/kalcij/.test(n)) {
    micros.calcium = Math.round((rawVal || 500) * 10) / 10;
  }
  if (/željezo|zeljezo|iron|fero/.test(n)) {
    micros.iron = Math.round((rawVal || 14) * 10) / 10;
  }
  if (/kalij/.test(n)) {
    micros.potassium = Math.round((rawVal || 300) * 10) / 10;
  }
  if (/cink|zinc/.test(n)) {
    micros.zinc = Math.round((rawVal || 10) * 10) / 10;
  }
  if (/selen/.test(n)) {
    micros.selenium = Math.round((rawVal || 55) * 10) / 10;
  }
  if (/omega[\s-]*3|riblj/.test(n)) {
    const g = isG ? rawVal : rawVal > 10 ? rawVal / 1000 : rawVal || 1;
    micros.omega3 = Math.round(g * 10) / 10;
  }

  return micros;
}

export function getTakenPillMicros(data: MamavitaData, dateKey: string): MicroNutrients[] {
  const logs = data.pillLogs[dateKey] || {};
  const list: MicroNutrients[] = [];
  for (const pill of data.pills) {
    if (!pill.active) continue;
    const baseMicros =
      pill.micros && Object.keys(pill.micros).length > 0
        ? pill.micros
        : inferPillMicros(pill.name, pill.dosage);
    if (Object.keys(baseMicros).length === 0) continue;

    for (const slot of pill.times) {
      if (logs[`${pill.id}__${slot}`] === 'taken') {
        list.push(scaleMicros(baseMicros, Math.max(1, pill.pillsPerDose)));
      }
    }
  }
  return list;
}

export function getDailyMeta(data: MamavitaData, dateKey: string): DailyNutritionMeta {
  return (
    data.dailyMeta[dateKey] || {
      waterGlasses: 0,
      brazilNutDone: false,
      brazilNutCount: 1,
    }
  );
}

export function scaleMicros(micros: MicroNutrients | undefined, factor: number): MicroNutrients {
  if (!micros) return {};
  const result: MicroNutrients = {};
  for (const def of MICRONUTRIENT_DEFS) {
    const val = micros[def.key];
    if (typeof val === 'number' && !Number.isNaN(val) && val > 0) {
      const precision = def.key === 'omega3' ? 100 : 10;
      const scaled = Math.round(val * factor * precision) / precision;
      if (scaled > 0) result[def.key] = scaled;
    }
  }
  if (micros.extra && micros.extra.length > 0) {
    result.extra = micros.extra;
  }
  return result;
}

export function sumMicros(
  list: (MicroNutrients | undefined)[],
  brazilNutDone: boolean = false,
  brazilNutCount: number = 1
): MicroNutrients {
  const total: MicroNutrients = {};
  const extraMap = new Map<string, string>();

  for (const m of list) {
    if (!m) continue;
    for (const def of MICRONUTRIENT_DEFS) {
      const v = m[def.key];
      if (typeof v === 'number' && !Number.isNaN(v) && v > 0) {
        const precision = def.key === 'omega3' ? 100 : 10;
        total[def.key] = Math.round(((total[def.key] || 0) + v) * precision) / precision;
      }
    }
    if (m.extra) {
      for (const ex of m.extra) {
        if (!ex.name || !ex.amount) continue;
        const prev = extraMap.get(ex.name);
        if (!prev) {
          extraMap.set(ex.name, ex.amount);
        } else {
          // If both have matching numeric + unit (e.g. "0.5 mg" + "0.3 mg"), sum them
          const m1 = prev.trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
          const m2 = ex.amount.trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
          if (m1 && m2 && m1[2].toLowerCase() === m2[2].toLowerCase()) {
            const sum =
              Math.round(
                (parseFloat(m1[1].replace(',', '.')) + parseFloat(m2[1].replace(',', '.'))) * 10
              ) / 10;
            extraMap.set(ex.name, m1[2] ? `${sum} ${m1[2]}` : String(sum));
          } else {
            extraMap.set(ex.name, ex.amount);
          }
        }
      }
    }
  }

  // 1 Brazil nut (~5g) gives ~95 µg Selenium + ~18 mg Magnesium + ~0.3 mg Vitamin E
  if (brazilNutDone) {
    const count = 1; // always exactly one Brazil nut per day
    total.selenium = Math.round(((total.selenium || 0) + 95 * count) * 10) / 10;
    total.magnesium = Math.round(((total.magnesium || 0) + 18 * count) * 10) / 10;
    total.vitaminE = Math.round(((total.vitaminE || 0) + 0.3 * count) * 10) / 10;
  }

  if (extraMap.size > 0) {
    total.extra = Array.from(extraMap.entries()).map(([name, amount]) => ({ name, amount }));
  }
  return total;
}

export async function exportBackupJson(
  data: MamavitaData
): Promise<{ saved: boolean; cancelled?: boolean; error?: string }> {
  const filename = `mamavita-backup-${getTodayKey()}.json`;
  const content = JSON.stringify(data, null, 2);

  // 1. Native Android Capacitor plugin (opens Android's native Save dialog — no storage permission needed!)
  if (isCapacitorNative()) {
    try {
      const res = await BackupPlugin.saveJson({ filename, content });
      return { saved: Boolean(res.saved), cancelled: Boolean(res.cancelled) };
    } catch (err) {
      return {
        saved: false,
        error: err instanceof Error ? err.message : 'Greška pri spremanju sigurnosne kopije.',
      };
    }
  }

  // 2. Web browser download fallback
  try {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { saved: true };
  } catch {
    return { saved: false, error: 'Nije uspjelo preuzimanje sigurnosne kopije.' };
  }
}
