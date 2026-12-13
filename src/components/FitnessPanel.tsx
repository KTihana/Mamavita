import React, { useEffect, useRef, useState } from 'react';
import { Footprints, Play, Square, Plus, Trash2, Scale, Ruler, Flame } from 'lucide-react';
import { BodyMeasurement, ExerciseEntry, MamavitaData } from '../types';
import { formatCroatianDate, getDailyMeta } from '../services/storage';

interface FitnessPanelProps {
  section: 'aktivnost' | 'mjere';
  data: MamavitaData;
  dateKey: string;
  onUpdateSteps: (steps: number) => void;
  onAddExercise: (ex: Omit<ExerciseEntry, 'id' | 'createdAt'>) => void;
  onDeleteExercise: (id: string) => void;
  onAddMeasurement: (m: Omit<BodyMeasurement, 'id' | 'createdAt'>) => void;
  onDeleteMeasurement: (id: string) => void;
}

const EXERCISE_PRESETS: { name: string; emoji: string; kcalPerMin: number }[] = [
  { name: 'Hodanje', emoji: '🚶‍♀️', kcalPerMin: 4.2 },
  { name: 'Brzo hodanje', emoji: '🏃‍♀️', kcalPerMin: 6.0 },
  { name: 'Istezanje', emoji: '🧘‍♀️', kcalPerMin: 2.8 },
  { name: 'Joga / Pilates', emoji: '🌿', kcalPerMin: 3.8 },
  { name: 'Bicikl', emoji: '🚴‍♀️', kcalPerMin: 6.5 },
  { name: 'Plivanje', emoji: '🏊‍♀️', kcalPerMin: 7.0 },
  { name: 'Vježbe snage', emoji: '💪', kcalPerMin: 5.0 },
];

export const FitnessPanel: React.FC<FitnessPanelProps> = ({
  section,
  data,
  dateKey,
  onUpdateSteps,
  onAddExercise,
  onDeleteExercise,
  onAddMeasurement,
  onDeleteMeasurement,
}) => {
  const meta = getDailyMeta(data, dateKey);
  const steps = meta.steps || 0;
  const stepGoal = data.settings.dailyStepGoal || 6000;

  // Live phone accelerometer step counter
  const [tracking, setTracking] = useState(false);
  const [sensorMsg, setSensorMsg] = useState<string | null>(null);
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const lastPeakRef = useRef(0);

  // Exercise form
  const [exName, setExName] = useState('Hodanje');
  const [exMinutes, setExMinutes] = useState(30);
  const [exKcalPerMin, setExKcalPerMin] = useState(4.2);

  // Measurements form
  const [weightKg, setWeightKg] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [hipsCm, setHipsCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [armCm, setArmCm] = useState('');
  const [thighCm, setThighCm] = useState('');
  const [showMoreMeasures, setShowMoreMeasures] = useState(false);

  useEffect(() => {
    if (!tracking) return;

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc || acc.x == null || acc.y == null || acc.z == null) return;
      const mag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      const now = Date.now();
      // Detect step peak (~11.8 m/s² threshold, min 340ms between steps)
      if (mag > 11.8 && now - lastPeakRef.current > 340) {
        lastPeakRef.current = now;
        onUpdateSteps(stepsRef.current + 1);
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [tracking, onUpdateSteps]);

  async function toggleStepTracking() {
    setSensorMsg(null);
    if (tracking) {
      setTracking(false);
      return;
    }
    if (typeof DeviceMotionEvent === 'undefined') {
      setSensorMsg('Senzor pokreta nije dostupan na ovom uređaju. Korake možeš upisati ručno.');
      return;
    }
    const dme = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dme.requestPermission === 'function') {
      try {
        const perm = await dme.requestPermission();
        if (perm !== 'granted') {
          setSensorMsg('Dozvola za senzor pokreta nije odobrena.');
          return;
        }
      } catch {
        setSensorMsg('Nije moguće uključiti senzor pokreta.');
        return;
      }
    }
    setTracking(true);
  }

  const todayExercises = data.exercises.filter((e) => e.date === dateKey);
  const stepKcal = Math.round(steps * 0.04);
  const exKcal = todayExercises.reduce((a, b) => a + b.caloriesBurned, 0);
  const totalBurned = stepKcal + exKcal;

  function handleSaveExercise() {
    if (!exName.trim() || exMinutes <= 0) return;
    onAddExercise({
      date: dateKey,
      name: exName.trim(),
      minutes: exMinutes,
      caloriesBurned: Math.round(exMinutes * exKcalPerMin),
    });
  }

  function handleSaveMeasurement() {
    const w = parseFloat(weightKg.replace(',', '.'));
    const waist = parseFloat(waistCm.replace(',', '.'));
    const hips = parseFloat(hipsCm.replace(',', '.'));
    const chest = parseFloat(chestCm.replace(',', '.'));
    const arm = parseFloat(armCm.replace(',', '.'));
    const thigh = parseFloat(thighCm.replace(',', '.'));

    if (
      Number.isNaN(w) &&
      Number.isNaN(waist) &&
      Number.isNaN(hips) &&
      Number.isNaN(chest) &&
      Number.isNaN(arm) &&
      Number.isNaN(thigh)
    ) {
      return;
    }

    onAddMeasurement({
      date: dateKey,
      weightKg: Number.isNaN(w) ? undefined : w,
      waistCm: Number.isNaN(waist) ? undefined : waist,
      hipsCm: Number.isNaN(hips) ? undefined : hips,
      chestCm: Number.isNaN(chest) ? undefined : chest,
      armCm: Number.isNaN(arm) ? undefined : arm,
      thighCm: Number.isNaN(thigh) ? undefined : thigh,
    });
    setWeightKg('');
    setWaistCm('');
    setHipsCm('');
    setChestCm('');
    setArmCm('');
    setThighCm('');
  }

  if (section === 'aktivnost') {
    const pct = Math.min(100, Math.round((steps / Math.max(1, stepGoal)) * 100));
    return (
      <div className="space-y-3.5">
        {/* Step Counter Card */}
        <div className="fresh-card p-[18px] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-[42px] h-[42px] rounded-[15px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center shrink-0">
                <Footprints className="w-5 h-5" strokeWidth={2} />
              </div>
              <div>
                <h3 className="text-[17px] font-extrabold text-[#14281c]">Koraci i hodanje</h3>
                <p className="text-[12.5px] font-semibold text-[#6b7b70]">
                  Cilj: {stepGoal.toLocaleString('hr-HR')} koraka · ≈ {stepKcal} kcal
                </p>
              </div>
            </div>
            <span className="text-[13px] font-extrabold text-[#2f6b2a] bg-[#e4f2c3] px-2.5 py-1 rounded-full">
              {pct}%
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <div>
              <b className="text-[32px] font-extrabold tracking-[-0.03em] text-[#14281c]">
                {steps.toLocaleString('hr-HR')}
              </b>
              <span className="text-xs font-bold text-[#6b7b70] ml-1.5">koraka danas</span>
            </div>
            <span className="text-xs font-bold text-[#6b7b70]">
              ≈ {((steps * 0.72) / 1000).toFixed(2)} km
            </span>
          </div>

          <div className="h-2 rounded-full bg-[#eef2ea] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${pct}%`,
                background: 'linear-gradient(90deg, #8cca47, #2f7a2a)',
              }}
            />
          </div>

          <div className="grid grid-cols-[1.3fr_1fr] gap-2">
            <button
              type="button"
              onClick={toggleStepTracking}
              className={`h-11 rounded-full font-extrabold text-[13px] flex items-center justify-center gap-1.5 active:scale-95 transition-transform ${
                tracking
                  ? 'bg-red-500 text-white'
                  : 'bg-[#14281c] text-white shadow-[0_6px_14px_rgba(20,40,28,0.2)]'
              }`}
            >
              {tracking ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {tracking ? 'Brojim korake...' : 'Pokreni brojač'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSteps(steps + 500)}
              className="h-11 rounded-full bg-[#f4f7f0] text-[#14281c] font-extrabold text-[13px] active:scale-95 transition-transform"
            >
              + 500 koraka
            </button>
          </div>

          {sensorMsg && <p className="text-xs font-semibold text-[#b36a00]">{sensorMsg}</p>}
          <p className="text-[11px] text-[#6b7b70]">
            Savjet: Pokreni brojač kad kreneš u šetnju s mobitelom u džepu (web preglednik broji korake dok je ekran uključen), ili dodaj ručno.
          </p>
        </div>

        {/* Log Exercise Card */}
        <div className="fresh-card p-[18px] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] font-extrabold text-[#14281c]">Dodaj vježbu</h3>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2f6b2a]">
              <Flame className="w-3.5 h-3.5" /> Ukupno: {totalBurned} kcal
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EXERCISE_PRESETS.map((p) => {
              const active = exName === p.name;
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    setExName(p.name);
                    setExKcalPerMin(p.kcalPerMin);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    active ? 'bg-[#14281c] text-white' : 'bg-[#f4f7f0] text-[#14281c]'
                  }`}
                >
                  {p.emoji} {p.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between bg-[#f4f6f1] rounded-2xl p-3">
            <span className="text-sm font-bold text-[#14281c]">Trajanje (min):</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setExMinutes(Math.max(5, exMinutes - 5))}
                className="w-9 h-9 rounded-full bg-white font-extrabold text-lg shadow-2xs"
              >
                −
              </button>
              <span className="w-12 text-center font-extrabold text-base">{exMinutes}</span>
              <button
                type="button"
                onClick={() => setExMinutes(exMinutes + 5)}
                className="w-9 h-9 rounded-full bg-white font-extrabold text-lg shadow-2xs"
              >
                +
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveExercise}
            className="fresh-btn-primary w-full h-12 font-extrabold text-[14px] flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Dodaj ({Math.round(exMinutes * exKcalPerMin)} kcal)
          </button>

          {todayExercises.length > 0 && (
            <div className="pt-2 divide-y divide-[#14281c]/8">
              {todayExercises.map((ex) => (
                <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <b className="block text-sm font-extrabold text-[#14281c]">{ex.name}</b>
                    <small className="text-xs font-semibold text-[#6b7b70]">
                      {ex.minutes} min · {ex.caloriesBurned} kcal
                    </small>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteExercise(ex.id)}
                    className="w-8 h-8 rounded-full text-[#6b7b70] hover:text-red-600 flex items-center justify-center"
                    aria-label="Obriši vježbu"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // === BODY MEASUREMENTS SECTION ===
  const sortedMeasures = data.measurements.slice().sort((a, b) => b.createdAt - a.createdAt);
  const latestWithWeight = sortedMeasures.find((m) => typeof m.weightKg === 'number');
  const prevWithWeight = sortedMeasures.filter((m) => typeof m.weightKg === 'number')[1];
  const weightDiff =
    latestWithWeight?.weightKg != null && prevWithWeight?.weightKg != null
      ? Math.round((latestWithWeight.weightKg - prevWithWeight.weightKg) * 10) / 10
      : null;

  return (
    <div className="space-y-3.5">
      {/* Latest Weight Summary */}
      {latestWithWeight?.weightKg != null && (
        <div className="fresh-hero p-[18px] flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-[#2f6b2a]">Zadnja zabilježena težina</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <b className="text-[32px] font-extrabold text-[#14281c] leading-none">
                {latestWithWeight.weightKg}
              </b>
              <span className="text-sm font-bold text-[#2f6b2a]">kg</span>
            </div>
            <span className="text-xs font-semibold text-[#2f6b2a]">
              {formatCroatianDate(latestWithWeight.date)}
            </span>
          </div>
          {weightDiff !== null && (
            <span className="px-3 py-1.5 rounded-full bg-white/80 text-xs font-extrabold text-[#14281c]">
              {weightDiff > 0 ? `+${weightDiff} kg` : `${weightDiff} kg`}
            </span>
          )}
        </div>
      )}

      {/* Input Card */}
      <div className="fresh-card p-[18px] space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-[40px] h-[40px] rounded-[14px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[16px] font-extrabold text-[#14281c]">Unesi težinu i mjere</h3>
            <p className="text-[12px] font-semibold text-[#6b7b70]">
              Upiši samo ono što želiš pratiti
            </p>
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-[#6b7b70]">Težina (kg)</label>
          <input
            type="text"
            inputMode="decimal"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            placeholder="npr. 68,5"
            className="w-full mt-1 px-3.5 py-3 rounded-2xl bg-[#f4f6f1] font-extrabold text-base outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowMoreMeasures(!showMoreMeasures)}
          className="text-xs font-extrabold text-[#2f6b2a] flex items-center gap-1"
        >
          <Ruler className="w-3.5 h-3.5" />
          {showMoreMeasures ? 'Sakrij dodatno' : '+ Dodatno (struk, bokovi, prsa, ruka, bedro)'}
        </button>

        {showMoreMeasures && (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Struk (cm)</label>
              <input
                type="text"
                inputMode="decimal"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                placeholder="cm"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Bokovi (cm)</label>
              <input
                type="text"
                inputMode="decimal"
                value={hipsCm}
                onChange={(e) => setHipsCm(e.target.value)}
                placeholder="cm"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Prsa (cm)</label>
              <input
                type="text"
                inputMode="decimal"
                value={chestCm}
                onChange={(e) => setChestCm(e.target.value)}
                placeholder="cm"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Nadlaktica (cm)</label>
              <input
                type="text"
                inputMode="decimal"
                value={armCm}
                onChange={(e) => setArmCm(e.target.value)}
                placeholder="cm"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Bedro (cm)</label>
              <input
                type="text"
                inputMode="decimal"
                value={thighCm}
                onChange={(e) => setThighCm(e.target.value)}
                placeholder="cm"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleSaveMeasurement}
          className="fresh-btn-primary w-full h-12 font-extrabold text-[14.5px]"
        >
          Spremi mjerenje
        </button>
      </div>

      {/* History */}
      {sortedMeasures.length > 0 && (
        <div className="fresh-card p-[18px]">
          <h3 className="text-[16px] font-extrabold text-[#14281c] mb-2">Povijest mjerenja</h3>
          <div className="divide-y divide-[#14281c]/8">
            {sortedMeasures.slice(0, 15).map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <b className="block text-sm font-extrabold text-[#14281c]">
                    {formatCroatianDate(m.date)}
                    {m.weightKg != null ? ` · ${m.weightKg} kg` : ''}
                  </b>
                  <small className="text-xs font-semibold text-[#6b7b70]">
                    {[
                      m.waistCm != null && `Struk ${m.waistCm} cm`,
                      m.hipsCm != null && `Bokovi ${m.hipsCm} cm`,
                      m.chestCm != null && `Prsa ${m.chestCm} cm`,
                      m.armCm != null && `Ruka ${m.armCm} cm`,
                      m.thighCm != null && `Bedro ${m.thighCm} cm`,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Samo težina'}
                  </small>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMeasurement(m.id)}
                  className="w-8 h-8 rounded-full text-[#6b7b70] hover:text-red-600 flex items-center justify-center"
                  aria-label="Obriši mjerenje"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
