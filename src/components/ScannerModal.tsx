import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Camera,
  Image as ImageIcon,
  Barcode,
  FileText,
  Pill as PillIcon,
  Flower2,
  Check,
  Utensils,
  AlertCircle,
  Search,
} from 'lucide-react';
import {
  FoodProduct,
  MealEntry,
  MealType,
  MEAL_TYPE_LABELS,
  MICRONUTRIENT_DEFS,
  PillForm,
  PillItem,
  PillTimeSlot,
  PILL_TIME_LABELS,
  ScannerMode,
  SkincareCategory,
  SkincareItem,
  SkincareRoutineSlot,
  SKINCARE_CATEGORY_ORDER,
} from '../types';
import {
  analyzeFoodLabelPhoto,
  analyzeMealPhoto,
  analyzePillPhoto,
  analyzeSkincarePhoto,
  compressImageFile,
  LabelAnalysisResult,
  MealAnalysisResult,
  PillAnalysisResult,
  SkincareAnalysisResult,
} from '../services/gemini';
import { lookupBarcodeFood } from '../services/openFoodFacts';
import { inferPillMicros, scaleMicros } from '../services/storage';
import { CROATIAN_FOODS } from '../data/croatianFoods';

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<{ rawValue: string }[]>;
    };
  }
}

interface ScannerModalProps {
  isOpen: boolean;
  initialMode: ScannerMode;
  initialMealType?: MealType;
  dateKey: string;
  apiKey: string;
  customProducts: FoodProduct[];
  onClose: () => void;
  onGoToSettings: () => void;
  onAddMeal: (meal: Omit<MealEntry, 'id' | 'createdAt'>, saveProduct?: FoodProduct) => void;
  onAddPill: (pill: Omit<PillItem, 'id' | 'createdAt'>) => void;
  onAddSkincare: (item: Omit<SkincareItem, 'id' | 'createdAt'>) => void;
}

const MODE_TABS: { id: ScannerMode; label: string; icon: React.ReactNode; hint: string }[] = [
  {
    id: 'meal',
    label: 'Obrok',
    icon: <Utensils className="w-4 h-4" />,
    hint: 'Uslikaj tanjur — AI će procijeniti kalorije, makroe i vitamine.',
  },
  {
    id: 'barcode',
    label: 'Barkod',
    icon: <Barcode className="w-4 h-4" />,
    hint: 'Skeniraj barkod s ambalaže hrvatskog proizvoda.',
  },
  {
    id: 'label',
    label: 'Deklaracija',
    icon: <FileText className="w-4 h-4" />,
    hint: 'Uslikaj tablicu hranjivih vrijednosti i sastojke — AI čita sve vitamine!',
  },
  {
    id: 'pill',
    label: 'Tableta',
    icon: <PillIcon className="w-4 h-4" />,
    hint: 'Uslikaj kutiju tableta — AI prepoznaje naziv, dozu i broj komada.',
  },
  {
    id: 'skincare',
    label: 'Njega',
    icon: <Flower2 className="w-4 h-4" />,
    hint: 'Uslikaj kremu ili serum — AI ga dodaje na tvoju policu za njegu.',
  },
];

export const ScannerModal: React.FC<ScannerModalProps> = ({
  isOpen,
  initialMode,
  initialMealType,
  dateKey,
  apiKey,
  customProducts,
  onClose,
  onGoToSettings,
  onAddMeal,
  onAddPill,
  onAddSkincare,
}) => {
  const [mode, setMode] = useState<ScannerMode>(initialMode);
  const [loading, setLoading] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [missingKey, setMissingKey] = useState(false);
  const [capturedPhotos, setCapturedPhotos] = useState<{ base64: string; dataUrl: string }[]>([]);
  const [photoNote, setPhotoNote] = useState('');
  const previewUrl = capturedPhotos[0]?.dataUrl || null;

  // Barcode state (native BarcodeDetector — 0 KB!)
  const [manualBarcode, setManualBarcode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanRafRef = useRef<number | null>(null);

  // Results state
  const [mealResult, setMealResult] = useState<MealAnalysisResult | null>(null);
  const [mealGrams, setMealGrams] = useState(250);
  const [mealType, setMealType] = useState<MealType>('rucak');

  const [foodProduct, setFoodProduct] = useState<FoodProduct | null>(null);
  const [productGrams, setProductGrams] = useState(100);

  const [pillDraft, setPillDraft] = useState<{
    name: string;
    brand: string;
    dosage: string;
    form: PillForm;
    boxSize: number;
    remainingCount: number;
    pillsPerDose: number;
    times: PillTimeSlot[];
    lowStockThreshold: number;
    note: string;
    micros?: PillItem['micros'];
  } | null>(null);

  const [skinDraft, setSkinDraft] = useState<{
    name: string;
    brand: string;
    category: SkincareCategory;
    routine: SkincareRoutineSlot[];
    keyIngredients: string[];
    ingredientSummaryHr: string;
    paoMonths: number;
    note: string;
  } | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      resetState();
      if (initialMealType) {
        setMealType(initialMealType);
      } else {
        const h = new Date().getHours();
        if (h < 11) setMealType('dorucak');
        else if (h < 16) setMealType('rucak');
        else if (h < 21) setMealType('vecera');
        else setMealType('meduobrok');
      }
    } else {
      stopBarcodeCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode, initialMealType]);

  useEffect(() => {
    if (!loading) {
      setAnalysisStep(0);
      return;
    }
    setAnalysisStep(1);
    const t1 = setTimeout(() => setAnalysisStep(2), 700);
    const t2 = setTimeout(() => setAnalysisStep(3), 1400);
    const t3 = setTimeout(() => setAnalysisStep(4), 2100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [loading]);

  useEffect(() => {
    return () => {
      stopBarcodeCamera();
    };
  }, []);

  function resetState() {
    setError(null);
    setMissingKey(false);
    setCapturedPhotos([]);
    setPhotoNote('');
    setMealResult(null);
    setFoodProduct(null);
    setPillDraft(null);
    setSkinDraft(null);
    setManualBarcode('');
    stopBarcodeCamera();
  }

  function handleModeChange(newMode: ScannerMode) {
    setMode(newMode);
    resetState();
  }

  async function stopBarcodeCamera() {
    if (scanRafRef.current !== null) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }

  async function startBarcodeCamera() {
    setError(null);
    if (!window.BarcodeDetector) {
      setError(
        'Ovaj preglednik nema ugrađeni čitač barkoda (radi na Chromeu za Android). Upiši broj barkoda ručno ispod ili uslikaj deklaraciju!'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      await new Promise((r) => setTimeout(r, 100));
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      const detector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
      });

      const tick = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            await stopBarcodeCamera();
            await handleBarcodeLookup(codes[0].rawValue);
            return;
          }
        } catch {
          // frame not ready yet
        }
        scanRafRef.current = requestAnimationFrame(tick);
      };
      scanRafRef.current = requestAnimationFrame(tick);
    } catch {
      await stopBarcodeCamera();
      setError('Nije moguće pokrenuti kameru. Provjerite dozvolu za kameru ili upišite barkod ručno.');
    }
  }

  async function handleBarcodeLookup(code: string) {
    const clean = code.replace(/\D/g, '');
    if (!clean) {
      setError('Unesite ispravan broj barkoda.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // 1. Check custom saved products & built-in Croatian DB first
      const localMatch = [...customProducts, ...CROATIAN_FOODS].find((p) => p.barcode === clean);
      if (localMatch) {
        setFoodProduct(localMatch);
        setProductGrams(localMatch.servingSizeG || 100);
        setLoading(false);
        return;
      }

      // 2. Check Open Food Facts
      const found = await lookupBarcodeFood(clean);
      if (found) {
        setFoodProduct(found);
        setProductGrams(found.servingSizeG || 100);
      } else {
        setError(
          `Proizvod s barkodom ${clean} nije pronađen u bazi. Prebacite na karticu "Deklaracija" i uslikajte tablicu na pakiranju — AI će ga spremiti!`
        );
      }
    } catch {
      setError('Greška pri traženju barkoda. Provjerite internetsku vezu.');
    } finally {
      setLoading(false);
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setError(null);
    setMissingKey(false);

    try {
      const remaining = Math.max(0, 4 - capturedPhotos.length);
      const toProcess = files.slice(0, remaining);
      const compressed = await Promise.all(toProcess.map((f) => compressImageFile(f)));
      setCapturedPhotos((prev) => [...prev, ...compressed].slice(0, 4));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Greška pri učitavanju fotografije.';
      setError(msg);
    }
  }

  function removeCapturedPhoto(idx: number) {
    setCapturedPhotos((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleAnalyzeCapturedPhotos() {
    if (capturedPhotos.length === 0) return;
    const base64List = capturedPhotos.map((p) => p.base64);

    setLoading(true);
    setError(null);
    setMissingKey(false);

    try {
      if (mode === 'meal') {
        const res = await analyzeMealPhoto(base64List, apiKey, photoNote);
        setMealResult(res);
        setMealGrams(res.grams || 250);
      } else if (mode === 'label') {
        const res: LabelAnalysisResult = await analyzeFoodLabelPhoto(base64List, apiKey, photoNote);
        const product: FoodProduct = {
          id: `ai-prod-${Date.now()}`,
          name: res.name || 'Skenirani proizvod',
          brand: res.brand || undefined,
          category: 'Moji skenirani proizvodi',
          calories: Math.round(res.caloriesPer100g || 0),
          protein: Math.round((res.proteinPer100g || 0) * 10) / 10,
          carbs: Math.round((res.carbsPer100g || 0) * 10) / 10,
          fat: Math.round((res.fatPer100g || 0) * 10) / 10,
          fiber: Math.round((res.fiberPer100g || 0) * 10) / 10,
          servingSizeG: res.servingSizeG || 100,
          servingLabel: res.servingLabel || `${res.servingSizeG || 100} g`,
          micros: res.microsPer100g,
          ingredientsText: res.ingredientsText,
          source: 'ai_scan',
        };
        setFoodProduct(product);
        setProductGrams(product.servingSizeG || 100);
      } else if (mode === 'pill') {
        const res: PillAnalysisResult = await analyzePillPhoto(base64List, apiKey);
        const box = Math.max(1, Math.round(res.boxSize || 30));
        setPillDraft({
          name: res.name || 'Tableta',
          brand: res.brand || '',
          dosage: res.dosage || '',
          form: res.form || 'tableta',
          boxSize: box,
          remainingCount: box,
          pillsPerDose: res.pillsPerDose || 1,
          times: res.suggestedTimes?.length ? res.suggestedTimes : ['jutro'],
          lowStockThreshold: 7,
          note: res.note || '',
          micros: res.micros || inferPillMicros(res.name || '', res.dosage || ''),
        });
      } else if (mode === 'skincare') {
        const res: SkincareAnalysisResult = await analyzeSkincarePhoto(base64List, apiKey);
        setSkinDraft({
          name: res.name || 'Proizvod za njegu',
          brand: res.brand || '',
          category: res.category || 'krema',
          routine: res.routine?.length ? res.routine : ['jutro', 'vecer'],
          keyIngredients: res.keyIngredients || [],
          ingredientSummaryHr: res.ingredientSummaryHr || '',
          paoMonths: res.paoMonths || 12,
          note: res.note || '',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nepoznata greška pri AI analizi.';
      if (msg === 'MISSING_API_KEY') {
        setMissingKey(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSaveMealFromAI() {
    if (!mealResult) return;
    const baseG = mealResult.grams || 250;
    const factor = mealGrams / baseG;
    onAddMeal({
      date: dateKey,
      mealType,
      name: mealResult.mealName,
      grams: mealGrams,
      calories: Math.round(mealResult.calories * factor),
      protein: Math.round(mealResult.protein * factor * 10) / 10,
      carbs: Math.round(mealResult.carbs * factor * 10) / 10,
      fat: Math.round(mealResult.fat * factor * 10) / 10,
      fiber: Math.round(mealResult.fiber * factor * 10) / 10,
      micros: scaleMicros(mealResult.micros, factor),
      ingredientsText: mealResult.ingredientsSummary,
    });
    onClose();
  }

  function handleSaveFoodProduct() {
    if (!foodProduct) return;
    const factor = productGrams / 100;
    onAddMeal(
      {
        date: dateKey,
        mealType,
        name: foodProduct.name,
        brand: foodProduct.brand,
        grams: productGrams,
        calories: Math.round(foodProduct.calories * factor),
        protein: Math.round(foodProduct.protein * factor * 10) / 10,
        carbs: Math.round(foodProduct.carbs * factor * 10) / 10,
        fat: Math.round(foodProduct.fat * factor * 10) / 10,
        fiber: Math.round(foodProduct.fiber * factor * 10) / 10,
        micros: scaleMicros(foodProduct.micros, factor),
        ingredientsText: foodProduct.ingredientsText,
      },
      foodProduct
    );
    onClose();
  }

  function handleSavePill() {
    if (!pillDraft || !pillDraft.name.trim()) return;
    onAddPill({
      name: pillDraft.name.trim(),
      brand: pillDraft.brand.trim() || undefined,
      dosage: pillDraft.dosage.trim() || '1 kom',
      form: pillDraft.form,
      times: pillDraft.times.length ? pillDraft.times : ['jutro'],
      pillsPerDose: Math.max(1, pillDraft.pillsPerDose),
      boxSize: Math.max(1, pillDraft.boxSize),
      remainingCount: Math.max(0, pillDraft.remainingCount),
      lowStockThreshold: Math.max(1, pillDraft.lowStockThreshold),
      note: pillDraft.note.trim() || undefined,
      micros:
        pillDraft.micros && Object.keys(pillDraft.micros).length > 0
          ? pillDraft.micros
          : inferPillMicros(pillDraft.name, pillDraft.dosage),
      active: true,
    });
    onClose();
  }

  function handleSaveSkincare() {
    if (!skinDraft || !skinDraft.name.trim()) return;
    onAddSkincare({
      name: skinDraft.name.trim(),
      brand: skinDraft.brand.trim() || undefined,
      category: skinDraft.category,
      routine: skinDraft.routine.length ? skinDraft.routine : ['jutro'],
      daysOfWeek: [],
      keyIngredients: skinDraft.keyIngredients,
      ingredientSummaryHr: skinDraft.ingredientSummaryHr.trim() || undefined,
      paoMonths: skinDraft.paoMonths || 12,
      openedDate: dateKey,
      note: skinDraft.note.trim() || undefined,
      active: true,
    });
    onClose();
  }

  if (!isOpen) return null;

  const activeTabInfo = MODE_TABS.find((t) => t.id === mode)!;
  const hasResult = Boolean(mealResult || foodProduct || pillDraft || skinDraft);

  return (
    <div className="fixed inset-0 z-50 bg-[#14281c]/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
      <div className="w-full max-w-[480px] max-h-[94vh] bg-[#f4f6f1] rounded-t-[34px] sm:rounded-[34px] flex flex-col overflow-hidden shadow-2xl">
        {/* Fresh Header */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="fresh-icon-btn text-[#14281c]"
            aria-label="Zatvori"
          >
            <X className="w-5 h-5" />
          </button>
          <b className="text-[16px] font-extrabold text-[#14281c]">Pametni skener</b>
          <div className="w-[46px]" aria-hidden="true" />
        </div>

        {/* Mode selector pills */}
        <div className="px-4 pb-3 flex gap-2 overflow-x-auto">
          {MODE_TABS.map((t) => {
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleModeChange(t.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#14281c] text-white shadow-sm'
                    : 'bg-white text-[#6b7b70]'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Hidden file inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileSelected}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleFileSelected}
          />

          {/* Missing Gemini API Key notice */}
          {missingKey && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-amber-950">Potreban je Google Gemini API ključ</p>
                  <p className="text-xs text-amber-900/80 mt-1">
                    Za AI prepoznavanje fotografija potrebno je unijeti besplatni Gemini API ključ u Postavkama (jednokratno postavljanje).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToSettings();
                }}
                className="w-full py-3 rounded-xl bg-[#030303] text-white font-bold text-sm"
              >
                Otvori Postavke i unesi ključ
              </button>
            </div>
          )}

          {/* Friendly Error banner with retry */}
          {error && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-sm text-amber-950 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                <span className="text-xs font-semibold leading-relaxed">{error}</span>
              </div>
              {capturedPhotos.length > 0 && mode !== 'barcode' && !loading && (
                <button
                  type="button"
                  onClick={handleAnalyzeCapturedPhotos}
                  className="w-full py-2.5 rounded-xl bg-[#14281c] text-white font-extrabold text-xs"
                >
                  Pokušaj ponovno
                </button>
              )}
            </div>
          )}

          {/* Fresh Animated Loading View */}
          {loading && (
            <div className="space-y-3.5">
              <div
                className="h-[210px] rounded-[28px] relative overflow-hidden flex items-center justify-center"
                style={{ background: 'radial-gradient(circle at 50% 45%, #6a5a46 0%, #2a2218 75%)' }}
              >
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Analiza"
                    className="absolute inset-0 w-full h-full object-cover opacity-55"
                  />
                )}
                <div className="scanner-pulse absolute w-[170px] h-[170px] rounded-full border-[3px] border-white/85" />
                <div className="scanner-pulse-delay absolute w-[170px] h-[170px] rounded-full border-[3px] border-white/85" />
                {!previewUrl && (
                  <div
                    className="w-[130px] h-[130px] rounded-full relative z-10"
                    style={{
                      background:
                        'radial-gradient(circle at 36% 34%,#f2a46d 0 20%,transparent 21%),radial-gradient(circle at 66% 40%,#6fae5a 0 22%,transparent 23%),radial-gradient(circle at 50% 70%,#efe0a8 0 22%,transparent 23%),radial-gradient(circle at 30% 66%,#c8483a 0 12%,transparent 13%),#d9d5c8',
                      boxShadow: '0 0 0 10px #efece0',
                    }}
                  />
                )}
              </div>

              <div className="fresh-card p-[18px]">
                <h3 className="text-[17px] font-extrabold text-[#14281c]">AI analizira…</h3>
                <ul className="mt-2.5 space-y-2.5">
                  {[
                    'Prepoznajem sastojke',
                    'Procjenjujem kalorije i makroe',
                    'Provjeravam vitamine i minerale',
                    'Pripremam sažetak',
                  ].map((label, idx) => {
                    const done = analysisStep >= idx + 1;
                    return (
                      <li
                        key={label}
                        className={`flex items-center gap-2.5 text-[14.5px] font-bold transition-colors ${
                          done ? 'text-[#14281c]' : 'text-[#6b7b70]'
                        }`}
                      >
                        <span
                          className={`w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center transition-colors ${
                            done
                              ? 'bg-[#8cca47] border-[#8cca47] text-[#14281c]'
                              : 'border-[#d5ddd2] text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                        {label}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}

          {/* Initial Capture UI (supports 1 to 4 photos, e.g. front + back of a box) */}
          {!loading && !hasResult && mode !== 'barcode' && (
            <div className="bg-white rounded-3xl p-5 space-y-4 text-center shadow-sm">
              {capturedPhotos.length === 0 ? (
                <>
                  <div className="w-20 h-20 mx-auto rounded-full bg-[#DDEFB5] flex items-center justify-center text-[#4A8B2C]">
                    <Camera className="w-10 h-10" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-[#030303]">
                      {mode === 'meal' && 'Uslikaj svoj obrok'}
                      {mode === 'label' && 'Uslikaj deklaraciju i sastojke'}
                      {mode === 'pill' && 'Uslikaj kutiju tableta (prednja i stražnja strana)'}
                      {mode === 'skincare' && 'Uslikaj proizvod za njegu kože'}
                    </h3>
                    <p className="text-xs text-[#5E645C] mt-1">
                      {activeTabInfo.hint} Možeš dodati do 4 fotografije (npr. prednja i stražnja strana).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="w-full py-4 rounded-2xl bg-[#030303] text-white font-bold text-base flex items-center justify-center gap-2.5 active:scale-[0.98] transition-transform"
                    >
                      <Camera className="w-5 h-5" />
                      Otvori kameru i uslikaj
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className="w-full py-3.5 rounded-2xl bg-[#F3F3F5] text-[#030303] font-bold text-sm flex items-center justify-center gap-2"
                    >
                      <ImageIcon className="w-4 h-4" />
                      Odaberi slike iz galerije
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-4 text-left">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-extrabold text-base text-[#14281c]">
                        Snimljene fotografije ({capturedPhotos.length}/4)
                      </h3>
                      <p className="text-xs text-[#6b7b70]">
                        {capturedPhotos.length === 1
                          ? 'Možeš dodati i poleđinu / drugu sliku ili odmah pokrenuti analizu.'
                          : 'AI će spojiti podatke sa svih fotografija zajedno.'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {capturedPhotos.map((photo, idx) => (
                      <div key={idx} className="relative rounded-2xl overflow-hidden bg-[#f4f6f1] aspect-[4/3]">
                        <img
                          src={photo.dataUrl}
                          alt={`Fotografija ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#14281c]/75 text-white text-[10.5px] font-bold">
                          {idx === 0 && mode !== 'meal'
                            ? '1. Prednja'
                            : idx === 1 && mode !== 'meal'
                            ? '2. Poleđina'
                            : `${idx + 1}. Slika`}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeCapturedPhoto(idx)}
                          aria-label="Ukloni sliku"
                          className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {capturedPhotos.length < 4 && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="py-3 px-3 rounded-2xl bg-[#e4f2c3] text-[#2f6b2a] font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <Camera className="w-4 h-4" />
                        + Slikaj još ({capturedPhotos.length === 1 && mode !== 'meal' ? 'poleđina' : 'slika'})
                      </button>
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="py-3 px-3 rounded-2xl bg-[#f4f6f1] text-[#14281c] font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <ImageIcon className="w-4 h-4" />
                        + Iz galerije
                      </button>
                    </div>
                  )}

                  {(mode === 'meal' || mode === 'label') && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-extrabold text-[#14281c] block">
                        Dodatne informacije za točniju procjenu (neobavezno)
                      </label>
                      <textarea
                        rows={2}
                        value={photoNote}
                        onChange={(e) => setPhotoNote(e.target.value)}
                        placeholder={
                          mode === 'meal'
                            ? 'Npr. prženo na maslinovom ulju, bez šećera, 2 žlice umaka, pola porcije...'
                            : 'Npr. pojedena polovica pakiranja, pripremljeno s mlijekom...'
                        }
                        className="w-full rounded-2xl bg-[#f4f6f1] px-3 py-2 text-xs font-medium text-[#14281c] placeholder:text-[#6b7b70]/75 outline-none focus:ring-2 focus:ring-[#3f8a2a] resize-none select-text"
                      />
                      {mode === 'meal' && (
                        <div className="flex flex-wrap gap-1.5">
                          {['+ malo maslinovog ulja', 'Bez šećera', 'Pola porcije', 'Domaće'].map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() =>
                                setPhotoNote((prev) =>
                                  prev.toLowerCase().includes(chip.toLowerCase())
                                    ? prev
                                    : prev.trim()
                                    ? `${prev.trim()}, ${chip}`
                                    : chip
                                )
                              }
                              className="px-2.5 py-1 rounded-full bg-[#f4f7f0] text-[11px] font-bold text-[#2f6b2a] active:scale-95 transition-transform"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAnalyzeCapturedPhotos}
                    className="w-full py-4 rounded-2xl bg-[#14281c] text-white font-extrabold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-md"
                  >
                    <Check className="w-5 h-5" />
                    Analiziraj ({capturedPhotos.length} {capturedPhotos.length === 1 ? 'fotografija' : 'fotografije'})
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Barcode Capture UI */}
          {!loading && !hasResult && mode === 'barcode' && (
            <div className="bg-white rounded-3xl p-5 space-y-4 shadow-sm">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startBarcodeCamera}
                  className="w-full py-4 rounded-2xl bg-[#5A9A2F] text-white font-bold text-base flex items-center justify-center gap-2.5"
                >
                  <Barcode className="w-5 h-5" />
                  Pokreni kameru za barkod
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="relative rounded-2xl overflow-hidden bg-black h-[220px]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-24 border-2 border-[#8cca47] rounded-2xl pointer-events-none" />
                  </div>
                  <button
                    type="button"
                    onClick={stopBarcodeCamera}
                    className="w-full py-2.5 rounded-full bg-[#f4f6f1] text-sm font-bold"
                  >
                    Zaustavi kameru
                  </button>
                </div>
              )}

              <div className="border-t border-black/5 pt-4 space-y-2">
                <label className="text-xs font-bold text-[#5E645C] block">
                  Ili upiši broj barkoda (npr. 385...):
                </label>
                <div className="flex gap-2 min-w-0">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={manualBarcode}
                    onChange={(e) => setManualBarcode(e.target.value)}
                    placeholder="3850108011014"
                    className="flex-1 min-w-0 w-full px-4 py-3 rounded-xl bg-[#F3F3F5] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#5A9A2F]"
                  />
                  <button
                    type="button"
                    onClick={() => handleBarcodeLookup(manualBarcode)}
                    className="px-4 py-3 rounded-xl bg-[#030303] text-white font-bold text-sm flex items-center gap-1.5 shrink-0"
                  >
                    <Search className="w-4 h-4" />
                    Traži
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* === MEAL AI RESULT === */}
          {mealResult && (
            <div className="bg-white rounded-3xl p-5 space-y-4 shadow-sm">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Obrok"
                  className="w-full h-44 object-cover rounded-2xl"
                />
              )}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A9A2F]">
                  AI procjena obroka
                </span>
                <input
                  type="text"
                  value={mealResult.mealName}
                  onChange={(e) => setMealResult({ ...mealResult, mealName: e.target.value })}
                  className="w-full text-lg font-extrabold text-[#030303] bg-transparent border-b border-black/10 pb-1 mt-0.5 outline-none"
                />
                {mealResult.ingredientsSummary && (
                  <p className="text-xs text-[#5E645C] mt-1.5">{mealResult.ingredientsSummary}</p>
                )}
              </div>

              {/* Meal type selector */}
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(MEAL_TYPE_LABELS) as MealType[]).map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => setMealType(mt)}
                    className={`py-2 rounded-xl text-xs font-bold ${
                      mealType === mt ? 'bg-[#DDEFB5] text-[#030303]' : 'bg-[#F3F3F5] text-[#5E645C]'
                    }`}
                  >
                    {MEAL_TYPE_LABELS[mt].label}
                  </button>
                ))}
              </div>

              {/* Portion adjuster */}
              <div className="flex items-center justify-between gap-2 bg-[#F3F3F5] rounded-2xl p-3">
                <span className="text-sm font-bold min-w-0 truncate">Količina (g):</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMealGrams(Math.max(20, mealGrams - 25))}
                    className="w-9 h-9 rounded-xl bg-white font-bold text-lg shadow-xs shrink-0"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    value={mealGrams}
                    onChange={(e) => setMealGrams(Math.max(1, Number(e.target.value) || 0))}
                    className="w-16 text-center font-extrabold bg-white rounded-xl py-1.5 text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setMealGrams(mealGrams + 25)}
                    className="w-9 h-9 rounded-xl bg-white font-bold text-lg shadow-xs shrink-0"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Macro summary */}
              {(() => {
                const f = mealGrams / (mealResult.grams || 250);
                const scaledMicros = scaleMicros(mealResult.micros, f);
                const activeMicros = MICRONUTRIENT_DEFS.filter(
                  (d) => (scaledMicros[d.key] || 0) > 0
                );
                return (
                  <>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="bg-[#DDEFB5] rounded-2xl p-2">
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label="Kalorije (kcal)"
                          value={Math.round(mealResult.calories * f)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setMealResult({ ...mealResult, calories: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold text-[#14281c] bg-white/80 rounded-lg py-0.5 outline-none focus:ring-2 focus:ring-[#3f8a2a]"
                        />
                        <div className="text-[10.5px] font-semibold text-[#3C5B20] mt-0.5">kcal ✎</div>
                      </div>
                      <div className="bg-[#F3F3F5] rounded-2xl p-2">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          aria-label="Proteini (g)"
                          value={Math.round(mealResult.protein * f * 10) / 10}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setMealResult({ ...mealResult, protein: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold bg-white rounded-lg py-0.5 outline-none"
                        />
                        <div className="text-[10.5px] text-[#5E645C] mt-0.5">Proteini</div>
                      </div>
                      <div className="bg-[#F3F3F5] rounded-2xl p-2">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          aria-label="Ugljikohidrati (g)"
                          value={Math.round(mealResult.carbs * f * 10) / 10}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setMealResult({ ...mealResult, carbs: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold bg-white rounded-lg py-0.5 outline-none"
                        />
                        <div className="text-[10.5px] text-[#5E645C] mt-0.5">Ugljikoh.</div>
                      </div>
                      <div className="bg-[#F3F3F5] rounded-2xl p-2">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          aria-label="Masti (g)"
                          value={Math.round(mealResult.fat * f * 10) / 10}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setMealResult({ ...mealResult, fat: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold bg-white rounded-lg py-0.5 outline-none"
                        />
                        <div className="text-[10.5px] text-[#5E645C] mt-0.5">Masti</div>
                      </div>
                    </div>

                    {(activeMicros.length > 0 || (scaledMicros.extra?.length || 0) > 0) && (
                      <div className="bg-[#F8FAF4] rounded-2xl p-3 space-y-2 border border-[#DDEFB5]">
                        <p className="text-xs font-bold text-[#3C5B20]">Prepoznati vitamini i minerali:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {activeMicros.map((d) => (
                            <span
                              key={d.key}
                              className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold text-[#030303] border border-black/5"
                            >
                              {d.emoji} {d.label}: {scaledMicros[d.key]} {d.unit}
                            </span>
                          ))}
                          {scaledMicros.extra?.map((ex, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold text-[#030303] border border-black/5"
                            >
                              ✨ {ex.name}: {ex.amount}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

              <button
                type="button"
                onClick={handleSaveMealFromAI}
                className="w-full py-4 rounded-2xl bg-[#030303] text-white font-bold text-base flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Dodaj obrok
              </button>
            </div>
          )}

          {/* === BARCODE / LABEL FOOD PRODUCT RESULT === */}
          {foodProduct && (
            <div className="bg-white rounded-3xl p-5 space-y-4 shadow-sm">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A9A2F]">
                  {foodProduct.brand || 'Pronađen proizvod'}
                </span>
                <h3 className="text-lg font-extrabold text-[#030303] mt-0.5">{foodProduct.name}</h3>
                {foodProduct.ingredientsText && (
                  <p className="text-xs text-[#5E645C] mt-1 line-clamp-3">
                    <strong>Sastojci:</strong> {foodProduct.ingredientsText}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(MEAL_TYPE_LABELS) as MealType[]).map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => setMealType(mt)}
                    className={`py-2 rounded-xl text-xs font-bold ${
                      mealType === mt ? 'bg-[#DDEFB5] text-[#030303]' : 'bg-[#F3F3F5] text-[#5E645C]'
                    }`}
                  >
                    {MEAL_TYPE_LABELS[mt].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#F3F3F5] rounded-2xl p-3">
                <span className="text-sm font-bold min-w-0 truncate">Količina (g):</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setProductGrams(Math.max(10, productGrams - 20))}
                    className="w-9 h-9 rounded-xl bg-white font-bold text-lg shrink-0"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    value={productGrams}
                    onChange={(e) => setProductGrams(Math.max(1, Number(e.target.value) || 0))}
                    className="w-16 text-center font-extrabold bg-white rounded-xl py-1.5 text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setProductGrams(productGrams + 20)}
                    className="w-9 h-9 rounded-xl bg-white font-bold text-lg shrink-0"
                  >
                    +
                  </button>
                </div>
              </div>

              {(() => {
                const f = productGrams / 100;
                const scaled = scaleMicros(foodProduct.micros, f);
                const activeMicros = MICRONUTRIENT_DEFS.filter((d) => (scaled[d.key] || 0) > 0);
                return (
                  <>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="bg-[#DDEFB5] rounded-2xl p-2">
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label="Kalorije (kcal)"
                          value={Math.round(foodProduct.calories * f)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setFoodProduct({ ...foodProduct, calories: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold text-[#14281c] bg-white/80 rounded-lg py-0.5 outline-none focus:ring-2 focus:ring-[#3f8a2a]"
                        />
                        <div className="text-[10.5px] font-semibold text-[#3C5B20] mt-0.5">kcal ✎</div>
                      </div>
                      <div className="bg-[#F3F3F5] rounded-2xl p-2">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          aria-label="Proteini (g)"
                          value={Math.round(foodProduct.protein * f * 10) / 10}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setFoodProduct({ ...foodProduct, protein: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold bg-white rounded-lg py-0.5 outline-none"
                        />
                        <div className="text-[10.5px] text-[#5E645C] mt-0.5">Proteini</div>
                      </div>
                      <div className="bg-[#F3F3F5] rounded-2xl p-2">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          aria-label="Ugljikohidrati (g)"
                          value={Math.round(foodProduct.carbs * f * 10) / 10}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setFoodProduct({ ...foodProduct, carbs: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold bg-white rounded-lg py-0.5 outline-none"
                        />
                        <div className="text-[10.5px] text-[#5E645C] mt-0.5">Ugljikoh.</div>
                      </div>
                      <div className="bg-[#F3F3F5] rounded-2xl p-2">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          aria-label="Masti (g)"
                          value={Math.round(foodProduct.fat * f * 10) / 10}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setFoodProduct({ ...foodProduct, fat: f > 0 ? v / f : v });
                          }}
                          className="w-full text-center text-base font-extrabold bg-white rounded-lg py-0.5 outline-none"
                        />
                        <div className="text-[10.5px] text-[#5E645C] mt-0.5">Masti</div>
                      </div>
                    </div>

                    {(activeMicros.length > 0 || (scaled.extra?.length || 0) > 0) && (
                      <div className="bg-[#F8FAF4] rounded-2xl p-3 space-y-2 border border-[#DDEFB5]">
                        <p className="text-xs font-bold text-[#3C5B20]">Vitamini i minerali u proizvodu:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {activeMicros.map((d) => (
                            <span
                              key={d.key}
                              className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold text-[#030303] border border-black/5"
                            >
                              {d.emoji} {d.label}: {scaled[d.key]} {d.unit}
                            </span>
                          ))}
                          {scaled.extra?.map((ex, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold text-[#030303] border border-black/5"
                            >
                              ✨ {ex.name}: {ex.amount}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

              <button
                type="button"
                onClick={handleSaveFoodProduct}
                className="w-full py-4 rounded-2xl bg-[#030303] text-white font-bold text-base flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Dodaj u dnevnik i spremi proizvod
              </button>
            </div>
          )}

          {/* === PILL AI RESULT === */}
          {pillDraft && (
            <div className="bg-white rounded-3xl p-5 space-y-4 shadow-sm">
              {previewUrl && (
                <img src={previewUrl} alt="Tableta" className="w-full h-36 object-cover rounded-2xl" />
              )}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#5E645C]">Naziv tablete / suplementa</label>
                  <input
                    type="text"
                    value={pillDraft.name}
                    onChange={(e) => setPillDraft({ ...pillDraft, name: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#F3F3F5] font-bold text-sm outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-bold text-[#5E645C]">Doza (npr. 375 mg)</label>
                    <input
                      type="text"
                      value={pillDraft.dosage}
                      onChange={(e) => setPillDraft({ ...pillDraft, dosage: e.target.value })}
                      className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#F3F3F5] font-semibold text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#5E645C]">U novoj kutiji</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="30"
                      value={pillDraft.boxSize === 0 ? '' : String(pillDraft.boxSize)}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                        setPillDraft({ ...pillDraft, boxSize: clean === '' ? 0 : parseInt(clean, 10) });
                      }}
                      className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#F3F3F5] font-semibold text-sm outline-none"
                    />
                  </div>
                </div>

                {/* Highlighted exact remaining count editor */}
                <div className="bg-[#DDEFB5]/70 rounded-2xl p-3.5 space-y-2 border border-[#5A9A2F]/20 overflow-hidden">
                  <label className="text-xs font-extrabold text-[#2B4616] block">
                    Koliko komada TRENUTNO imaš u kutiji? (možeš promijeniti)
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPillDraft({ ...pillDraft, remainingCount: Math.max(0, pillDraft.remainingCount - 1) })
                      }
                      className="w-11 h-11 rounded-xl bg-white font-extrabold text-xl shadow-xs shrink-0 flex items-center justify-center"
                    >
                      −
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={pillDraft.remainingCount === 0 ? '' : String(pillDraft.remainingCount)}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                        setPillDraft({
                          ...pillDraft,
                          remainingCount: clean === '' ? 0 : parseInt(clean, 10),
                        });
                      }}
                      className="flex-1 min-w-0 w-full text-center py-2.5 rounded-xl bg-white font-extrabold text-lg outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPillDraft({ ...pillDraft, remainingCount: pillDraft.remainingCount + 1 })
                      }
                      className="w-11 h-11 rounded-xl bg-white font-extrabold text-xl shadow-xs shrink-0 flex items-center justify-center"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Time slots */}
                <div>
                  <label className="text-xs font-bold text-[#5E645C] block mb-1.5">Kada uzimaš?</label>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(PILL_TIME_LABELS) as PillTimeSlot[]).map((slot) => {
                      const selected = pillDraft.times.includes(slot);
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            const next = selected
                              ? pillDraft.times.filter((t) => t !== slot)
                              : [...pillDraft.times, slot];
                            setPillDraft({ ...pillDraft, times: next.length ? next : [slot] });
                          }}
                          className={`px-3 py-2 rounded-xl text-xs font-bold ${
                            selected ? 'bg-[#030303] text-white' : 'bg-[#F3F3F5] text-[#5E645C]'
                          }`}
                        >
                          {PILL_TIME_LABELS[slot].emoji} {PILL_TIME_LABELS[slot].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#5E645C]">Napomena</label>
                  <input
                    type="text"
                    value={pillDraft.note}
                    onChange={(e) => setPillDraft({ ...pillDraft, note: e.target.value })}
                    placeholder="npr. Uz doručak"
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#F3F3F5] text-sm outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSavePill}
                className="w-full py-4 rounded-2xl bg-[#030303] text-white font-bold text-base flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Spremi u moje tablete
              </button>
            </div>
          )}

          {/* === SKINCARE AI RESULT === */}
          {skinDraft && (
            <div className="bg-white rounded-3xl p-5 space-y-4 shadow-sm">
              {previewUrl && (
                <img src={previewUrl} alt="Njega kože" className="w-full h-36 object-cover rounded-2xl" />
              )}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#5E645C]">Naziv proizvoda</label>
                  <input
                    type="text"
                    value={skinDraft.name}
                    onChange={(e) => setSkinDraft({ ...skinDraft, name: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#F3F3F5] font-bold text-sm outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-bold text-[#5E645C]">Kategorija</label>
                    <select
                      value={skinDraft.category}
                      onChange={(e) =>
                        setSkinDraft({ ...skinDraft, category: e.target.value as SkincareCategory })
                      }
                      className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#F3F3F5] font-semibold text-sm outline-none"
                    >
                      {(Object.keys(SKINCARE_CATEGORY_ORDER) as SkincareCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {SKINCARE_CATEGORY_ORDER[cat].emoji} {SKINCARE_CATEGORY_ORDER[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#5E645C]">Rok nakon otvaranja</label>
                    <select
                      value={skinDraft.paoMonths}
                      onChange={(e) => setSkinDraft({ ...skinDraft, paoMonths: Number(e.target.value) })}
                      className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#F3F3F5] font-semibold text-sm outline-none"
                    >
                      <option value={6}>6 mjeseci (6M)</option>
                      <option value={12}>12 mjeseci (12M)</option>
                      <option value={24}>24 mjeseca (24M)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#5E645C] block mb-1.5">Kada koristiš?</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['jutro', 'vecer'] as SkincareRoutineSlot[]).map((slot) => {
                      const active = skinDraft.routine.includes(slot);
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? skinDraft.routine.filter((r) => r !== slot)
                              : [...skinDraft.routine, slot];
                            setSkinDraft({ ...skinDraft, routine: next.length ? next : [slot] });
                          }}
                          className={`py-2.5 rounded-xl text-sm font-bold ${
                            active ? 'bg-[#030303] text-white' : 'bg-[#F3F3F5] text-[#5E645C]'
                          }`}
                        >
                          {slot === 'jutro' ? '☀️ Ujutro' : '🌙 Navečer'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {skinDraft.keyIngredients.length > 0 && (
                  <div className="bg-[#F8FAF4] rounded-2xl p-3 border border-[#DDEFB5]">
                    <p className="text-xs font-bold text-[#3C5B20] mb-1.5">Ključni sastojci:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {skinDraft.keyIngredients.map((ing, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold border border-black/5"
                        >
                          {ing}
                        </span>
                      ))}
                    </div>
                    {skinDraft.ingredientSummaryHr && (
                      <p className="text-xs text-[#4B5248] mt-2">{skinDraft.ingredientSummaryHr}</p>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleSaveSkincare}
                className="w-full py-4 rounded-2xl bg-[#030303] text-white font-bold text-base flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Dodaj na moju policu
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
