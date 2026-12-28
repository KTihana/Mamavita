import React, { useCallback, useEffect, useState } from 'react';
import { Footprints, RefreshCw, Plus, Trash2, Scale, Ruler, Flame, Smartphone, Check, HeartPulse, Droplet } from 'lucide-react';
import {
  BloodPressureEntry,
  BloodSugarContext,
  BloodSugarEntry,
  BLOOD_SUGAR_CONTEXT_LABELS,
  BodyMeasurement,
  ExerciseEntry,
  MamavitaData,
} from '../types';
import { formatCroatianDate, getDailyMeta, getTodayKey } from '../services/storage';
import { isNativeStepSyncSupported, syncPhoneSteps } from '../services/steps';
import { classifyBloodPressure, classifyBloodSugar } from '../utils/nutritionMath';
import { WeightChart } from './WeightChart';

interface FitnessPanelProps {
  section: 'aktivnost' | 'mjere' | 'tlak';
  data: MamavitaData;
  dateKey: string;
  onUpdateSteps: (steps: number) => void;
  onAddExercise: (ex: Omit<ExerciseEntry, 'id' | 'createdAt'>) => void;
  onDeleteExercise: (id: string) => void;
  onAddMeasurement: (m: Omit<BodyMeasurement, 'id' | 'createdAt'>) => void;
  onDeleteMeasurement: (id: string) => void;
  onAddBloodPressure: (bp: Omit<BloodPressureEntry, 'id' | 'createdAt'>) => void;
  onDeleteBloodPressure: (id: string) => void;
  onAddBloodSugar: (bs: Omit<BloodSugarEntry, 'id' | 'createdAt'>) => void;
  onDeleteBloodSugar: (id: string) => void;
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
  onAddBloodPressure,
  onDeleteBloodPressure,
  onAddBloodSugar,
  onDeleteBloodSugar,
}) => {
  const meta = getDailyMeta(data, dateKey);
  const steps = meta.steps || 0;
  const stepGoal = data.settings.dailyStepGoal || 6000;
  const isToday = dateKey === getTodayKey();
  const nativeSupported = isNativeStepSyncSupported();

  // Phone step sync state
  const [syncing, setSyncing] = useState(false);
  const [syncState, setSyncState] = useState<'idle' | 'synced' | 'needs_permission' | 'unavailable'>('idle');
  const [editingSteps, setEditingSteps] = useState(false);
  const [stepsDraft, setStepsDraft] = useState('');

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

  // Blood pressure form
  const nowTimeStr = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const [bpSys, setBpSys] = useState('');
  const [bpDia, setBpDia] = useState('');
  const [bpPulse, setBpPulse] = useState('');
  const [bpTime, setBpTime] = useState(nowTimeStr);
  const [bpNote, setBpNote] = useState('');
  const [bpError, setBpError] = useState<string | null>(null);

  // Blood sugar form (sub-tab inside Tlak/Šećer)
  const [healthSubTab, setHealthSubTab] = useState<'tlak' | 'secer'>('tlak');
  const [bsVal, setBsVal] = useState('');
  const [bsContext, setBsContext] = useState<BloodSugarContext>('nataste');
  const [bsTime, setBsTime] = useState(nowTimeStr);
  const [bsNote, setBsNote] = useState('');
  const [bsError, setBsError] = useState<string | null>(null);

  const handleSyncSteps = useCallback(async () => {
    if (!nativeSupported || !isToday) {
      setSyncState('unavailable');
      return;
    }
    setSyncing(true);
    try {
      const res = await syncPhoneSteps();
      if (!res.available) {
        setSyncState('unavailable');
      } else if (!res.permissionGranted) {
        setSyncState('needs_permission');
      } else {
        setSyncState('synced');
        if (res.steps > 0) {
          onUpdateSteps(res.steps);
        }
      }
    } finally {
      setSyncing(false);
    }
  }, [nativeSupported, isToday, onUpdateSteps]);

  useEffect(() => {
    if (section === 'aktivnost' && isToday && nativeSupported) {
      handleSyncSteps();
    }
  }, [section, isToday, nativeSupported, handleSyncSteps]);

  function handleSaveManualSteps() {
    const parsed = parseInt(stepsDraft.replace(/\D/g, ''), 10);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onUpdateSteps(parsed);
    }
    setEditingSteps(false);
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

  function handleSaveBloodPressure() {
    setBpError(null);
    const sys = parseInt(bpSys.replace(/\D/g, ''), 10);
    const dia = parseInt(bpDia.replace(/\D/g, ''), 10);
    const pulse = parseInt(bpPulse.replace(/\D/g, ''), 10);

    if (Number.isNaN(sys) || Number.isNaN(dia) || sys < 50 || sys > 260 || dia < 30 || dia > 180) {
      setBpError('Unesi ispravan gornji (npr. 120) i donji tlak (npr. 80).');
      return;
    }
    if (sys <= dia) {
      setBpError('Gornji (sistolički) tlak mora biti veći od donjeg (dijastoličkog).');
      return;
    }

    onAddBloodPressure({
      date: dateKey,
      time: bpTime || nowTimeStr(),
      systolic: sys,
      diastolic: dia,
      pulse: !Number.isNaN(pulse) && pulse >= 30 && pulse <= 220 ? pulse : undefined,
      note: bpNote.trim() || undefined,
    });
    setBpSys('');
    setBpDia('');
    setBpPulse('');
    setBpNote('');
    setBpTime(nowTimeStr());
  }

  function handleSaveBloodSugar() {
    setBsError(null);
    const val = parseFloat(bsVal.replace(',', '.'));
    if (Number.isNaN(val) || val < 1.5 || val > 35) {
      setBsError('Unesi ispravnu vrijednost šećera u mmol/L (npr. 5,4).');
      return;
    }
    onAddBloodSugar({
      date: dateKey,
      time: bsTime || nowTimeStr(),
      mmolL: Math.round(val * 10) / 10,
      context: bsContext,
      note: bsNote.trim() || undefined,
    });
    setBsVal('');
    setBsNote('');
    setBsTime(nowTimeStr());
  }

  if (section === 'tlak') {
    const sortedBp = (data.bloodPressure || []).slice().sort((a, b) => b.createdAt - a.createdAt);
    const latest = sortedBp[0];
    const recent = sortedBp.slice(0, 7);
    const avgSys =
      recent.length >= 2
        ? Math.round(recent.reduce((acc, x) => acc + x.systolic, 0) / recent.length)
        : null;
    const avgDia =
      recent.length >= 2
        ? Math.round(recent.reduce((acc, x) => acc + x.diastolic, 0) / recent.length)
        : null;

    const sortedBs = (data.bloodSugar || []).slice().sort((a, b) => b.createdAt - a.createdAt);
    const latestBs = sortedBs[0];
    const recentBs = sortedBs.slice(0, 7);
    const avgBs =
      recentBs.length >= 2
        ? Math.round((recentBs.reduce((acc, x) => acc + x.mmolL, 0) / recentBs.length) * 10) / 10
        : null;

    return (
      <div className="space-y-3.5">
        {/* Sub-switcher: Krvni tlak | Šećer u krvi */}
        <div className="grid grid-cols-2 bg-white/75 rounded-full p-1 border border-[#14281c]/6">
          <button
            type="button"
            onClick={() => setHealthSubTab('tlak')}
            className={`py-2 px-3 rounded-full text-[12.5px] font-extrabold transition-all ${
              healthSubTab === 'tlak' ? 'bg-[#d3eba5] text-[#2f6b2a]' : 'text-[#6b7b70]'
            }`}
          >
            ❤️ Krvni tlak
          </button>
          <button
            type="button"
            onClick={() => setHealthSubTab('secer')}
            className={`py-2 px-3 rounded-full text-[12.5px] font-extrabold transition-all ${
              healthSubTab === 'secer' ? 'bg-[#d3eba5] text-[#2f6b2a]' : 'text-[#6b7b70]'
            }`}
          >
            🩸 Šećer u krvi
          </button>
        </div>

        {healthSubTab === 'secer' ? (
          <>
            {/* Latest Blood Sugar Summary */}
            {latestBs && (() => {
              const status = classifyBloodSugar(latestBs.mmolL, latestBs.context);
              return (
                <div className="fresh-hero p-[18px] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-[#2f6b2a]">Zadnje mjerenje šećera</span>
                      <div className="flex items-baseline gap-1.5 mt-0.5">
                        <b className="text-[32px] font-extrabold text-[#14281c] leading-none">
                          {latestBs.mmolL.toFixed(1).replace('.', ',')}
                        </b>
                        <span className="text-sm font-bold text-[#2f6b2a]">mmol/L</span>
                      </div>
                      <span className="text-xs font-semibold text-[#2f6b2a]">
                        {formatCroatianDate(latestBs.date)} · {latestBs.time} ·{' '}
                        {BLOOD_SUGAR_CONTEXT_LABELS[latestBs.context]}
                      </span>
                    </div>
                    <span
                      className="px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0"
                      style={{ backgroundColor: status.bg, color: status.text }}
                    >
                      {status.label}
                    </span>
                  </div>

                  {avgBs !== null && (
                    <div className="bg-white/70 rounded-2xl px-3 py-2 flex items-center justify-between text-xs font-bold text-[#14281c]">
                      <span className="text-[#6b7b70]">Prosjek zadnjih {recentBs.length} mjerenja</span>
                      <span>{avgBs.toFixed(1).replace('.', ',')} mmol/L</span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Blood Sugar Input Card */}
            <div className="fresh-card p-[18px] space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-[40px] h-[40px] rounded-[14px] bg-[#e5f3ff] text-[#1d6fb8] flex items-center justify-center shrink-0">
                  <Droplet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[16px] font-extrabold text-[#14281c]">Upiši šećer u krvi</h3>
                  <p className="text-[12px] font-semibold text-[#6b7b70]">
                    Vrijednost u mmol/L (npr. 5,4)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-[#6b7b70]">Šećer (mmol/L)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bsVal}
                    onChange={(e) => {
                      setBsVal(e.target.value);
                      if (bsError) setBsError(null);
                    }}
                    placeholder="npr. 5,4"
                    className="w-full mt-1 px-3.5 py-3 rounded-2xl bg-[#f4f6f1] font-extrabold text-base outline-none focus:ring-2 focus:ring-[#3f8a2a]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6b7b70]">Vrijeme</label>
                  <input
                    type="time"
                    value={bsTime}
                    onChange={(e) => setBsTime(e.target.value)}
                    className="w-full mt-1 px-3.5 py-3 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#6b7b70] block mb-1.5">Kada je mjereno?</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(BLOOD_SUGAR_CONTEXT_LABELS) as BloodSugarContext[]).map((ctx) => (
                    <button
                      key={ctx}
                      type="button"
                      onClick={() => setBsContext(ctx)}
                      className={`py-2 px-2.5 rounded-full text-xs font-extrabold transition-colors ${
                        bsContext === ctx
                          ? 'bg-[#14281c] text-white'
                          : 'bg-[#f4f6f1] text-[#6b7b70]'
                      }`}
                    >
                      {BLOOD_SUGAR_CONTEXT_LABELS[ctx]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#6b7b70]">Napomena (neobavezno)</label>
                <input
                  type="text"
                  value={bsNote}
                  onChange={(e) => setBsNote(e.target.value)}
                  placeholder="npr. Prije doručka, nakon ručka..."
                  className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-medium outline-none"
                />
              </div>

              {bsError && (
                <p className="text-xs font-bold text-red-600 bg-red-50 rounded-xl px-3 py-2">{bsError}</p>
              )}

              <button
                type="button"
                onClick={handleSaveBloodSugar}
                className="fresh-btn-primary w-full h-12 font-extrabold text-[14.5px]"
              >
                Spremi mjerenje šećera
              </button>
            </div>

            {/* Blood Sugar History */}
            {sortedBs.length > 0 && (
              <div className="fresh-card p-[18px]">
                <h3 className="text-[16px] font-extrabold text-[#14281c] mb-2">
                  Povijest mjerenja šećera ({sortedBs.length})
                </h3>
                <div className="divide-y divide-[#14281c]/8">
                  {sortedBs.slice(0, 30).map((b) => {
                    const status = classifyBloodSugar(b.mmolL, b.context);
                    return (
                      <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <b className="text-[15px] font-extrabold text-[#14281c]">
                              {b.mmolL.toFixed(1).replace('.', ',')} mmol/L
                            </b>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold"
                              style={{ backgroundColor: status.bg, color: status.text }}
                            >
                              {status.label}
                            </span>
                          </div>
                          <small className="block text-xs font-semibold text-[#6b7b70] mt-0.5">
                            {formatCroatianDate(b.date)} · {b.time} · {BLOOD_SUGAR_CONTEXT_LABELS[b.context]}
                            {b.note ? ` · ${b.note}` : ''}
                          </small>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteBloodSugar(b.id)}
                          className="w-8 h-8 rounded-full text-[#6b7b70] hover:text-red-600 flex items-center justify-center shrink-0"
                          aria-label="Obriši mjerenje šećera"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
        {/* Latest BP Summary */}
        {latest && (() => {
          const status = classifyBloodPressure(latest.systolic, latest.diastolic);
          return (
            <div className="fresh-hero p-[18px] space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-[#2f6b2a]">Zadnje mjerenje tlaka</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <b className="text-[32px] font-extrabold text-[#14281c] leading-none">
                      {latest.systolic}/{latest.diastolic}
                    </b>
                    <span className="text-sm font-bold text-[#2f6b2a]">mmHg</span>
                  </div>
                  <span className="text-xs font-semibold text-[#2f6b2a]">
                    {formatCroatianDate(latest.date)} · {latest.time}
                    {latest.pulse ? ` · ♥ ${latest.pulse}/min` : ''}
                  </span>
                </div>
                <span
                  className="px-3 py-1.5 rounded-full text-xs font-extrabold shrink-0"
                  style={{ backgroundColor: status.bg, color: status.text }}
                >
                  {status.label}
                </span>
              </div>

              {avgSys !== null && avgDia !== null && (
                <div className="bg-white/70 rounded-2xl px-3 py-2 flex items-center justify-between text-xs font-bold text-[#14281c]">
                  <span className="text-[#6b7b70]">Prosjek zadnjih {recent.length} mjerenja</span>
                  <span>
                    {avgSys}/{avgDia} mmHg
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Input Card */}
        <div className="fresh-card p-[18px] space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-[40px] h-[40px] rounded-[14px] bg-[#fde8e8] text-[#b91c1c] flex items-center justify-center shrink-0">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[16px] font-extrabold text-[#14281c]">Upiši krvni tlak</h3>
              <p className="text-[12px] font-semibold text-[#6b7b70]">
                Gornji, donji tlak i puls (neobavezno)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Gornji (sistolički)</label>
              <input
                type="number"
                inputMode="numeric"
                value={bpSys}
                onChange={(e) => {
                  setBpSys(e.target.value);
                  if (bpError) setBpError(null);
                }}
                placeholder="npr. 120"
                className="w-full mt-1 px-3.5 py-3 rounded-2xl bg-[#f4f6f1] font-extrabold text-base outline-none focus:ring-2 focus:ring-[#3f8a2a]"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Donji (dijastolički)</label>
              <input
                type="number"
                inputMode="numeric"
                value={bpDia}
                onChange={(e) => {
                  setBpDia(e.target.value);
                  if (bpError) setBpError(null);
                }}
                placeholder="npr. 80"
                className="w-full mt-1 px-3.5 py-3 rounded-2xl bg-[#f4f6f1] font-extrabold text-base outline-none focus:ring-2 focus:ring-[#3f8a2a]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Puls (otk/min)</label>
              <input
                type="number"
                inputMode="numeric"
                value={bpPulse}
                onChange={(e) => setBpPulse(e.target.value)}
                placeholder="npr. 72"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#6b7b70]">Vrijeme</label>
              <input
                type="time"
                value={bpTime}
                onChange={(e) => setBpTime(e.target.value)}
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#6b7b70]">Napomena (neobavezno)</label>
            <input
              type="text"
              value={bpNote}
              onChange={(e) => setBpNote(e.target.value)}
              placeholder="npr. Ujutro u mirovanju, nakon lijeka..."
              className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-medium outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {['Ujutro', 'Navečer', 'U mirovanju', 'Nakon lijeka'].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setBpNote(chip)}
                  className="px-2.5 py-1 rounded-full bg-[#f4f7f0] text-[11px] font-bold text-[#2f6b2a]"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {bpError && (
            <p className="text-xs font-bold text-red-600 bg-red-50 rounded-xl px-3 py-2">{bpError}</p>
          )}

          <button
            type="button"
            onClick={handleSaveBloodPressure}
            className="fresh-btn-primary w-full h-12 font-extrabold text-[14.5px]"
          >
            Spremi mjerenje tlaka
          </button>
        </div>

        {/* History */}
        {sortedBp.length > 0 && (
          <div className="fresh-card p-[18px]">
            <h3 className="text-[16px] font-extrabold text-[#14281c] mb-2">
              Povijest mjerenja tlaka ({sortedBp.length})
            </h3>
            <div className="divide-y divide-[#14281c]/8">
              {sortedBp.slice(0, 30).map((b) => {
                const status = classifyBloodPressure(b.systolic, b.diastolic);
                return (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <b className="text-[15px] font-extrabold text-[#14281c]">
                          {b.systolic}/{b.diastolic} mmHg
                        </b>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold"
                          style={{ backgroundColor: status.bg, color: status.text }}
                        >
                          {status.label}
                        </span>
                      </div>
                      <small className="block text-xs font-semibold text-[#6b7b70] mt-0.5">
                        {formatCroatianDate(b.date)} · {b.time}
                        {b.pulse ? ` · ♥ ${b.pulse}/min` : ''}
                        {b.note ? ` · ${b.note}` : ''}
                      </small>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteBloodPressure(b.id)}
                      className="w-8 h-8 rounded-full text-[#6b7b70] hover:text-red-600 flex items-center justify-center shrink-0"
                      aria-label="Obriši mjerenje tlaka"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
          </>
        )}
      </div>
    );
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

          {/* Phone sync status & controls (no "Pokreni brojač" button) */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            {nativeSupported && isToday ? (
              syncState === 'needs_permission' ? (
                <button
                  type="button"
                  onClick={handleSyncSteps}
                  disabled={syncing}
                  className="flex-1 h-10 rounded-full bg-[#14281c] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                >
                  <Smartphone className="w-4 h-4" />
                  Dozvoli sinkronizaciju s mobitelom
                </button>
              ) : (
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2f6b2a] bg-[#f4f7f0] px-3 py-1.5 rounded-full truncate">
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                    {syncState === 'unavailable'
                      ? 'Senzor koraka nije dostupan'
                      : steps > 0
                      ? 'Sinkronizirano sa senzorom mobitela'
                      : 'Senzor aktivan — broji dok hodaš'}
                  </span>
                  {syncState !== 'unavailable' && (
                    <button
                      type="button"
                      onClick={handleSyncSteps}
                      disabled={syncing}
                      aria-label="Osvježi korake"
                      className="w-9 h-9 rounded-full bg-[#f4f7f0] text-[#14281c] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                </div>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6b7b70]">
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                Automatska sinkronizacija radi u Android aplikaciji
              </span>
            )}

            {!editingSteps && (
              <button
                type="button"
                onClick={() => {
                  setStepsDraft(String(steps));
                  setEditingSteps(true);
                }}
                className="px-3 h-9 rounded-full bg-[#f4f7f0] text-[#14281c] font-bold text-xs shrink-0"
              >
                Uredi
              </button>
            )}
          </div>

          {editingSteps && (
            <div className="flex items-center gap-2 bg-[#f4f6f1] rounded-2xl p-2.5 min-w-0">
              <input
                type="number"
                inputMode="numeric"
                value={stepsDraft}
                onChange={(e) => setStepsDraft(e.target.value)}
                placeholder="Broj koraka"
                className="flex-1 min-w-0 w-full bg-white rounded-xl px-3 py-2 text-sm font-extrabold text-[#14281c] outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={handleSaveManualSteps}
                className="h-9 px-3.5 rounded-xl bg-[#14281c] text-white text-xs font-extrabold flex items-center gap-1 shrink-0"
              >
                <Check className="w-3.5 h-3.5" /> Spremi
              </button>
            </div>
          )}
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

      {/* Weight Trend Graph */}
      <WeightChart measurements={data.measurements} />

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
