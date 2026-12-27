import { MicroNutrients, TeaTimeSlot } from '../types';

export interface TeaSuggestion {
  suggestedTime: TeaTimeSlot;
  suggestionReason: string;
  micros: MicroNutrients;
}

interface TeaRule {
  pattern: RegExp;
  suggestedTime: TeaTimeSlot;
  suggestionReason: string;
  micros: MicroNutrients;
}

const TEA_RULES: TeaRule[] = [
  {
    pattern: /zelen|matcha|sencha|gunpowder/,
    suggestedTime: 'jutro',
    suggestionReason: 'Sadrži kofein i antioksidanse — najbolje ujutro ili do 15 h',
    micros: { potassium: 20, magnesium: 3, vitaminC: 1 },
  },
  {
    pattern: /crni|earl\s*grey|english\s*breakfast|mate|yerba|oolong/,
    suggestedTime: 'jutro',
    suggestionReason: 'Razbuđuje (sadrži kofein) — najbolje ujutro ili rano poslijepodne',
    micros: { potassium: 88, magnesium: 7, folate: 12 },
  },
  {
    pattern: /bijeli\s*čaj|bijeli\s*caj/,
    suggestedTime: 'poslijepodne',
    suggestionReason: 'Blagi kofein i puno antioksidansa — idealan prijepodne ili rano poslijepodne',
    micros: { potassium: 25, magnesium: 3 },
  },
  {
    pattern: /kamilic/,
    suggestedTime: 'vecer',
    suggestionReason: 'Smiruje želudac i opušta — idealno navečer prije spavanja',
    micros: { potassium: 21, calcium: 5, magnesium: 2, folate: 2 },
  },
  {
    pattern: /mati[čc]njak|melis|valerijan|lavand|lipa|pasiflor|san|spavanj/,
    suggestedTime: 'vecer',
    suggestionReason: 'Prirodno opušta i pomaže za bolji san — piti navečer',
    micros: { potassium: 24, magnesium: 3 },
  },
  {
    pattern: /ment|metvic|nana|komora[čc]|anis|kumin|probav/,
    suggestedTime: 'nakon_obroka',
    suggestionReason: 'Pomaže probavi i smanjuje nadutost — najbolje nakon ručka ili večere',
    micros: { potassium: 22, calcium: 6, magnesium: 4 },
  },
  {
    pattern: /[đd]umbir|kurkum|cimet|limun/,
    suggestedTime: 'nakon_obroka',
    suggestionReason: 'Grije, potiče probavu i imunitet — odlično ujutro ili nakon obroka',
    micros: { vitaminC: 6, potassium: 30, magnesium: 4 },
  },
  {
    pattern: /kopriv|masla[čc]ak|brez|brusnic|uva|preslic|detox|diuret/,
    suggestedTime: 'jutro',
    suggestionReason: 'Blagi prirodni diuretik — najbolje ujutro ili prijepodne (ne kasno navečer)',
    micros: { calcium: 35, potassium: 80, magnesium: 14, iron: 0.4, vitaminC: 4 },
  },
  {
    pattern: /[šs]ipak|hibiskus/,
    suggestedTime: 'bilo_kada',
    suggestionReason: 'Bez kofeina, osvježava i bogat vitaminom C — piti bilo kada tijekom dana',
    micros: { vitaminC: 18, potassium: 36, calcium: 12, magnesium: 6 },
  },
  {
    pattern: /kadulj|maj[čc]in|timijan|sljez|bazg|imunitet|grlo/,
    suggestedTime: 'poslijepodne',
    suggestionReason: 'Podržava grlo i imunitet — piti toplo tijekom dana',
    micros: { potassium: 25, calcium: 8, vitaminC: 3 },
  },
  {
    pattern: /rooibos|vo[ćc]ni|[šs]umsko|jabuk|jagod|breskv/,
    suggestedTime: 'bilo_kada',
    suggestionReason: 'Bez kofeina i nježan za želudac — može u bilo koje doba dana ili navečer',
    micros: { potassium: 18, magnesium: 3, calcium: 5 },
  },
];

export function suggestTeaTiming(teaName: string): TeaSuggestion {
  const n = teaName.trim().toLowerCase();
  for (const rule of TEA_RULES) {
    if (rule.pattern.test(n)) {
      return {
        suggestedTime: rule.suggestedTime,
        suggestionReason: rule.suggestionReason,
        micros: rule.micros,
      };
    }
  }
  return {
    suggestedTime: 'bilo_kada',
    suggestionReason: 'Biljni čaj bez kofeina — možeš ga piti bilo kada tijekom dana',
    micros: { potassium: 20, magnesium: 2 },
  };
}

export const POPULAR_TEAS = [
  'Kamilica',
  'Zeleni čaj',
  'Menta',
  'Kopriva',
  'Šipak',
  'Đumbir i limun',
  'Matičnjak',
  'Hibiskus',
  'Kadulja',
  'Brusnica',
  'Rooibos',
  'Crni čaj',
];
