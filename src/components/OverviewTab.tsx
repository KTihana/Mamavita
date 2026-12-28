import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, HeartPulse, Droplet, Scale, Flame, Sparkles } from 'lucide-react';
import {
  ActiveTab,
  BloodPressureEntry,
  BloodSugarEntry,
  BLOOD_SUGAR_CONTEXT_LABELS,
  MamavitaData,
  MICRONUTRIENT_DEFS,
} from '../types';
import {
  classifyBloodPressure,
  classifyBloodSugar,
  computeNutritionAverages,
  OverviewPeriod,
} from '../utils/nutritionMath';
import { WeightChart } from './WeightChart';

interface OverviewTabProps {
  data: MamavitaData;
  onBack: () => void;
  onNavigate: (tab: ActiveTab) => void;
}

const MONTH_SHORT = ['sij', 'velj', 'ožu', 'tra', 'svi', 'lip', 'srp', 'kol', 'ruj', 'lis', 'stu', 'pro'];
const DAY_SHORT = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];

function fmtShortDate(dateKey: string): string {
  const p = dateKey.split('-').map(Number);
  if (p.length !== 3) return dateKey;
  return `${p[2]}. ${MONTH_SHORT[p[1] - 1] || ''}`;
}

function fmtHr(n: number): string {
  return Math.round(n).toLocaleString('hr-HR');
}

const PERIOD_LABELS: Record<OverviewPeriod, string> = {
  '7d': '7 dana',
  '30d': '30 dana',
  all: 'Sve',
};

const BloodPressureGraphCard: React.FC<{
  entries: BloodPressureEntry[];
  onGoToLog: () => void;
}> = ({ entries, onGoToLog }) => {
  const points = useMemo(
    () =>
      entries
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
        .slice(-20),
    [entries]
  );

  const [selectedIdx, setSelectedIdx] = useState(Math.max(0, points.length - 1));
  useEffect(() => {
    setSelectedIdx(Math.max(0, points.length - 1));
  }, [points.length]);

  if (points.length === 0) {
    return (
      <div className="fresh-card p-[18px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-[40px] h-[40px] rounded-[14px] bg-[#fde8e8] text-[#b91c1c] flex items-center justify-center shrink-0">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[16px] font-extrabold text-[#14281c]">Krvni tlak</h3>
            <p className="text-xs font-semibold text-[#6b7b70]">Još nema upisanih mjerenja</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onGoToLog}
          className="px-3.5 h-9 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-xs font-extrabold shrink-0"
        >
          Upiši
        </button>
      </div>
    );
  }

  const safeIdx = Math.min(selectedIdx, points.length - 1);
  const selected = points[safeIdx];
  const status = classifyBloodPressure(selected.systolic, selected.diastolic);

  const avgSys = Math.round(points.reduce((a, b) => a + b.systolic, 0) / points.length);
  const avgDia = Math.round(points.reduce((a, b) => a + b.diastolic, 0) / points.length);

  const allVals = points.flatMap((p) => [p.systolic, p.diastolic]);
  const yMin = Math.max(40, Math.floor((Math.min(...allVals) - 10) / 10) * 10);
  const yMax = Math.ceil((Math.max(...allVals) + 10) / 10) * 10;
  const yMid = Math.round((yMin + yMax) / 2);

  const W = 320;
  const H = 154;
  const PAD_L = 34;
  const PAD_R = 14;
  const PAD_T = 14;
  const PAD_B = 24;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const coords = points.map((p, i) => {
    const x = PAD_L + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const ySys = PAD_T + plotH * (1 - (p.systolic - yMin) / Math.max(10, yMax - yMin));
    const yDia = PAD_T + plotH * (1 - (p.diastolic - yMin) / Math.max(10, yMax - yMin));
    return { x, ySys, yDia, point: p };
  });

  const sysPath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.ySys.toFixed(1)}`).join(' ');
  const diaPath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.yDia.toFixed(1)}`).join(' ');

  const yTicks = [
    { val: yMax, y: PAD_T },
    { val: yMid, y: PAD_T + plotH / 2 },
    { val: yMin, y: PAD_T + plotH },
  ];
  const xLabelIndices =
    points.length <= 3
      ? points.map((_, i) => i)
      : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <div className="fresh-card p-[18px] space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
            Krvni tlak
          </h3>
          <p className="text-xs font-bold text-[#6b7b70] mt-0.5">
            {fmtShortDate(selected.date)} · {selected.time} ·{' '}
            <span className="text-[#14281c]">
              {selected.systolic}/{selected.diastolic} mmHg
            </span>
          </p>
        </div>
        <span
          className="px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0"
          style={{ backgroundColor: status.bg, color: status.text }}
        >
          {status.label}
        </span>
      </div>

      <div className="flex items-center gap-3 text-[11px] font-bold text-[#6b7b70]">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#dc2626]" /> Gornji (sistolički)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-[#2f7a2a]" /> Donji (dijastolički)
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block overflow-visible">
        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={PAD_L}
              y1={t.y}
              x2={W - PAD_R}
              y2={t.y}
              stroke="#14281c"
              strokeOpacity={i === 2 ? '0.18' : '0.08'}
              strokeDasharray={i === 2 ? undefined : '3 3'}
            />
            <text x={PAD_L - 6} y={t.y + 3.5} textAnchor="end" fontSize="10" fontWeight="700" fill="#6b7b70">
              {t.val}
            </text>
          </g>
        ))}

        {points.length > 1 && (
          <>
            <path d={sysPath} fill="none" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d={diaPath} fill="none" stroke="#2f7a2a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {coords.map((c, idx) => {
          const isSel = idx === safeIdx;
          return (
            <g key={c.point.id} onClick={() => setSelectedIdx(idx)} className="cursor-pointer">
              <line
                x1={c.x}
                y1={c.ySys}
                x2={c.x}
                y2={c.yDia}
                stroke="#14281c"
                strokeOpacity={isSel ? '0.28' : '0.1'}
                strokeWidth={isSel ? '2' : '1.2'}
              />
              <circle cx={c.x} cy={(c.ySys + c.yDia) / 2} r="16" fill="transparent" />
              <circle
                cx={c.x}
                cy={c.ySys}
                r={isSel ? 4.8 : 3.4}
                fill={isSel ? '#dc2626' : '#ffffff'}
                stroke="#dc2626"
                strokeWidth="2.2"
              />
              <circle
                cx={c.x}
                cy={c.yDia}
                r={isSel ? 4.8 : 3.4}
                fill={isSel ? '#2f7a2a' : '#ffffff'}
                stroke="#2f7a2a"
                strokeWidth="2.2"
              />
            </g>
          );
        })}

        {xLabelIndices.map((idx) => {
          const c = coords[idx];
          const anchor = idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle';
          return (
            <text key={idx} x={c.x} y={H - 4} textAnchor={anchor} fontSize="10" fontWeight="700" fill="#6b7b70">
              {fmtShortDate(c.point.date)}
            </text>
          );
        })}
      </svg>

      <div className="grid grid-cols-3 gap-2 pt-0.5">
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Gornji prosj.</small>
          <b className="text-[16px] font-extrabold text-[#dc2626]">{avgSys}</b>
        </div>
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Donji prosj.</small>
          <b className="text-[16px] font-extrabold text-[#2f7a2a]">{avgDia}</b>
        </div>
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Mjerenja</small>
          <b className="text-[16px] font-extrabold text-[#14281c]">{points.length}</b>
        </div>
      </div>
    </div>
  );
};

const BloodSugarGraphCard: React.FC<{
  entries: BloodSugarEntry[];
  onGoToLog: () => void;
}> = ({ entries, onGoToLog }) => {
  const points = useMemo(
    () =>
      entries
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
        .slice(-20),
    [entries]
  );

  const [selectedIdx, setSelectedIdx] = useState(Math.max(0, points.length - 1));
  useEffect(() => {
    setSelectedIdx(Math.max(0, points.length - 1));
  }, [points.length]);

  if (points.length === 0) {
    return (
      <div className="fresh-card p-[18px] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-[40px] h-[40px] rounded-[14px] bg-[#e5f3ff] text-[#1d6fb8] flex items-center justify-center shrink-0">
            <Droplet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[16px] font-extrabold text-[#14281c]">Šećer u krvi</h3>
            <p className="text-xs font-semibold text-[#6b7b70]">Još nema upisanih mjerenja</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onGoToLog}
          className="px-3.5 h-9 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-xs font-extrabold shrink-0"
        >
          Upiši
        </button>
      </div>
    );
  }

  const safeIdx = Math.min(selectedIdx, points.length - 1);
  const selected = points[safeIdx];
  const status = classifyBloodSugar(selected.mmolL, selected.context);

  const vals = points.map((p) => p.mmolL);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const avgVal = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;

  const yMin = Math.max(2, Math.floor(Math.min(minVal, 3.9) - 0.8));
  const yMax = Math.ceil(Math.max(maxVal, 7.8) + 0.8);
  const yMid = Math.round(((yMin + yMax) / 2) * 10) / 10;

  const W = 320;
  const H = 148;
  const PAD_L = 34;
  const PAD_R = 14;
  const PAD_T = 14;
  const PAD_B = 24;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const yFor = (v: number) => PAD_T + plotH * (1 - (v - yMin) / Math.max(1, yMax - yMin));
  const coords = points.map((p, i) => ({
    x: PAD_L + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW),
    y: yFor(p.mmolL),
    point: p,
  }));

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const bandTop = yFor(7.8);
  const bandBottom = yFor(3.9);

  const yTicks = [
    { val: yMax, y: PAD_T },
    { val: yMid, y: PAD_T + plotH / 2 },
    { val: yMin, y: PAD_T + plotH },
  ];
  const xLabelIndices =
    points.length <= 3
      ? points.map((_, i) => i)
      : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <div className="fresh-card p-[18px] space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
            Šećer u krvi
          </h3>
          <p className="text-xs font-bold text-[#6b7b70] mt-0.5">
            {fmtShortDate(selected.date)} · {BLOOD_SUGAR_CONTEXT_LABELS[selected.context]} ·{' '}
            <span className="text-[#14281c]">{selected.mmolL.toFixed(1).replace('.', ',')} mmol/L</span>
          </p>
        </div>
        <span
          className="px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0"
          style={{ backgroundColor: status.bg, color: status.text }}
        >
          {status.label}
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block overflow-visible">
        <rect
          x={PAD_L}
          y={bandTop}
          width={plotW}
          height={Math.max(0, bandBottom - bandTop)}
          fill="#e4f2c3"
          fillOpacity="0.45"
          rx="4"
        />

        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={PAD_L}
              y1={t.y}
              x2={W - PAD_R}
              y2={t.y}
              stroke="#14281c"
              strokeOpacity={i === 2 ? '0.18' : '0.08'}
              strokeDasharray={i === 2 ? undefined : '3 3'}
            />
            <text x={PAD_L - 6} y={t.y + 3.5} textAnchor="end" fontSize="10" fontWeight="700" fill="#6b7b70">
              {t.val.toFixed(1).replace('.', ',')}
            </text>
          </g>
        ))}

        {points.length > 1 && (
          <path d={linePath} fill="none" stroke="#1d6fb8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        )}

        {coords.map((c, idx) => {
          const isSel = idx === safeIdx;
          return (
            <g key={c.point.id} onClick={() => setSelectedIdx(idx)} className="cursor-pointer">
              <circle cx={c.x} cy={c.y} r="14" fill="transparent" />
              {isSel && <circle cx={c.x} cy={c.y} r="8" fill="#63c5ff" fillOpacity="0.35" />}
              <circle
                cx={c.x}
                cy={c.y}
                r={isSel ? 5 : 3.6}
                fill={isSel ? '#1d6fb8' : '#ffffff'}
                stroke="#1d6fb8"
                strokeWidth="2.2"
              />
            </g>
          );
        })}

        {xLabelIndices.map((idx) => {
          const c = coords[idx];
          const anchor = idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle';
          return (
            <text key={idx} x={c.x} y={H - 4} textAnchor={anchor} fontSize="10" fontWeight="700" fill="#6b7b70">
              {fmtShortDate(c.point.date)}
            </text>
          );
        })}
      </svg>

      <div className="grid grid-cols-3 gap-2 pt-0.5">
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Najmanje</small>
          <b className="text-[16px] font-extrabold text-[#14281c]">{minVal.toFixed(1).replace('.', ',')}</b>
        </div>
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Prosjek</small>
          <b className="text-[16px] font-extrabold text-[#1d6fb8]">{avgVal.toFixed(1).replace('.', ',')}</b>
        </div>
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Najviše</small>
          <b className="text-[16px] font-extrabold text-[#14281c]">{maxVal.toFixed(1).replace('.', ',')}</b>
        </div>
      </div>
    </div>
  );
};

export const OverviewTab: React.FC<OverviewTabProps> = ({ data, onBack, onNavigate }) => {
  const [period, setPeriod] = useState<OverviewPeriod>('7d');
  const { settings } = data;
  const hasWeights = data.measurements.some((m) => typeof m.weightKg === 'number');

  const avg = useMemo(() => computeNutritionAverages(data, period), [data, period]);

  const [selectedBarIdx, setSelectedBarIdx] = useState(Math.max(0, avg.dailyCalories.length - 1));
  useEffect(() => {
    setSelectedBarIdx(Math.max(0, avg.dailyCalories.length - 1));
  }, [period, avg.dailyCalories.length]);

  const goal = settings.dailyCalorieGoal;
  const kcalDiff = avg.avgCalories - goal;
  const maxBarKcal = useMemo(() => {
    const highest = Math.max(goal * 1.2, ...avg.dailyCalories.map((d) => d.calories), 2200);
    return Math.ceil(highest / 400) * 400;
  }, [avg.dailyCalories, goal]);

  const macros = [
    { label: 'Proteini', val: avg.avgProtein, goal: settings.dailyProteinGoal, color: '#3f8a2a' },
    { label: 'Ugljikohidrati', val: avg.avgCarbs, goal: settings.dailyCarbsGoal, color: '#e8a317' },
    { label: 'Masti', val: avg.avgFat, goal: settings.dailyFatGoal, color: '#ef7b5b' },
    { label: 'Vlakna', val: avg.avgFiber, goal: 25, color: '#2eaa94' },
  ];

  const lowestNutrients = useMemo(() => {
    if (avg.activeDays === 0) return [];
    return MICRONUTRIENT_DEFS.map((def) => {
      const val = avg.avgMicros[def.key] || 0;
      const pct = Math.min(100, Math.round((val / def.dailyGoal) * 100));
      return { def, pct };
    })
      .filter((x) => x.pct < 60)
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 3);
  }, [avg]);

  const safeBarIdx = Math.min(selectedBarIdx, Math.max(0, avg.dailyCalories.length - 1));
  const selectedBar = avg.dailyCalories[safeBarIdx];
  const isCompactBars = avg.dailyCalories.length > 10;

  return (
    <div className="space-y-3.5 pb-28 pt-3">
      {/* Header */}
      <div className="flex items-center gap-3 mb-1">
        <button
          type="button"
          onClick={onBack}
          className="fresh-icon-btn text-[#14281c]"
          aria-label="Natrag"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-[#6b7b70]">
            Prosjek prehrane i zdravstveni grafovi
          </div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.025em] leading-[1.15] text-[#14281c]">
            Pregled
          </h1>
        </div>
      </div>

      {/* Period Switcher: 7 dana | 30 dana | Sve */}
      <div className="grid grid-cols-3 bg-[#e9eee4] rounded-full p-1">
        {(['7d', '30d', 'all'] as OverviewPeriod[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`py-2.5 px-2 rounded-full text-[13px] font-extrabold transition-all ${
              period === p
                ? 'bg-white text-[#14281c] shadow-[0_2px_8px_rgba(20,40,28,0.1)]'
                : 'text-[#6b7b70]'
            }`}
          >
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      {/* 1. Average Calories Card + Interactive Bar Graph */}
      <div className="fresh-card p-[18px] space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-[40px] h-[40px] rounded-[14px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[17px] font-extrabold text-[#14281c]">Prosjek kalorija</h3>
              <p className="text-[12px] font-semibold text-[#6b7b70]">
                {avg.activeDays > 0
                  ? `${PERIOD_LABELS[period]} · na temelju ${avg.activeDays} ${
                      avg.activeDays === 1 ? 'dana' : 'dana'
                    }`
                  : 'Još nema unesenih obroka u ovom razdoblju'}
              </p>
            </div>
          </div>
          {avg.activeDays > 0 && (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                kcalDiff > 150
                  ? 'bg-[#fdebd6] text-[#a85a0a]'
                  : 'bg-[#e4f2c3] text-[#2f6b2a]'
              }`}
            >
              {Math.abs(kcalDiff) <= 150
                ? 'U cilju ✓'
                : kcalDiff > 0
                ? `+${fmtHr(kcalDiff)}`
                : `−${fmtHr(Math.abs(kcalDiff))}`}
            </span>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div>
            <b className="text-[30px] font-extrabold tracking-[-0.03em] text-[#14281c] leading-none">
              {fmtHr(avg.avgCalories)}
            </b>
            <span className="text-xs font-bold text-[#6b7b70] ml-1.5">
              / {fmtHr(goal)} kcal dnevno
            </span>
          </div>
          {selectedBar && avg.dailyCalories.length > 0 && (
            <span className="text-xs font-bold text-[#2f6b2a]">
              {fmtShortDate(selectedBar.dateKey)}: {fmtHr(selectedBar.calories)} kcal
            </span>
          )}
        </div>

        {/* Average Calorie Bar Chart */}
        {avg.dailyCalories.length > 0 && (
          <div className="relative h-[168px] pt-2">
            <div className="absolute left-[36px] right-0 top-3 bottom-6">
              {[0, 1000, 2000].map((v) => {
                if (v > maxBarKcal) return null;
                return (
                  <div
                    key={v}
                    className={`absolute left-0 right-0 border-t ${
                      v === 0 ? 'border-[#14281c]/35' : 'border-[#14281c]/10'
                    }`}
                    style={{ bottom: `${(v / maxBarKcal) * 100}%` }}
                  >
                    <span className="absolute -left-[36px] -top-[7px] w-[30px] text-right text-[10px] font-semibold text-[#6b7b70]">
                      {v ? fmtHr(v) : '0'}
                    </span>
                  </div>
                );
              })}

              {/* Bars */}
              <div
                className="absolute inset-0 flex items-end"
                style={{ gap: isCompactBars ? '3px' : '8px' }}
              >
                {avg.dailyCalories.map((item, idx) => {
                  const isSel = idx === safeBarIdx;
                  const isOver = item.calories > goal + 150;
                  const heightPct =
                    item.calories > 0 ? Math.max((item.calories / maxBarKcal) * 100, 3) : 1.5;
                  const barColor = isOver
                    ? isSel
                      ? '#e0811f'
                      : '#f6bd82'
                    : isSel
                    ? '#3f8a2a'
                    : '#b4dc7a';

                  return (
                    <button
                      key={item.dateKey}
                      type="button"
                      onClick={() => setSelectedBarIdx(idx)}
                      className="flex-1 h-full flex items-end justify-center min-w-[3px] p-0 bg-transparent border-0"
                      aria-label={`${fmtShortDate(item.dateKey)}: ${item.calories} kcal`}
                    >
                      <span
                        className="relative w-full max-w-[28px] rounded-t-[4px] transition-all duration-300"
                        style={{ height: `${heightPct}%`, backgroundColor: barColor }}
                      >
                        {!isCompactBars && item.calories > 0 && (
                          <em
                            className={`not-italic absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] mb-0.5 ${
                              isSel ? 'text-[#14281c] font-extrabold' : 'text-[#6b7b70] font-semibold'
                            }`}
                          >
                            {fmtHr(item.calories)}
                          </em>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Dashed Goal Line */}
              <div
                className="absolute left-0 right-0 border-t-[1.5px] border-dashed border-[#14281c]/55 pointer-events-none"
                style={{ bottom: `${Math.min(100, (goal / maxBarKcal) * 100)}%` }}
              >
                <span className="absolute right-0 bottom-[3px] text-[9.5px] font-bold bg-[#14281c] text-white px-1.5 py-0.5 rounded-[3px]">
                  Cilj {fmtHr(goal)}
                </span>
              </div>
            </div>

            {/* X-axis labels */}
            <div
              className="absolute left-[36px] right-0 bottom-0 flex text-[10.5px] font-bold text-[#6b7b70]"
              style={{ gap: isCompactBars ? '3px' : '8px' }}
            >
              {avg.dailyCalories.map((item, idx) => {
                const [y, m, d] = item.dateKey.split('-').map(Number);
                const dt = new Date(y, m - 1, d);
                const show =
                  !isCompactBars
                    ? DAY_SHORT[dt.getDay()]
                    : idx === 0 ||
                      idx === avg.dailyCalories.length - 1 ||
                      idx % Math.max(5, Math.floor(avg.dailyCalories.length / 5)) === 0
                    ? `${d}.${m}.`
                    : '';
                return (
                  <span key={item.dateKey} className="flex-1 text-center whitespace-nowrap min-w-[3px]">
                    {show}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. Average Macros Bars (matching NutritionTab style) */}
      <div className="fresh-card p-[18px]">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-[17px] font-extrabold tracking-[-0.015em] text-[#14281c]">
            Prosjek makronutrijenata
          </h3>
          <span className="text-[12px] font-semibold text-[#6b7b70]">
            {PERIOD_LABELS[period]} · dnevno
          </span>
        </div>
        <div className="flex flex-col gap-3.5">
          {macros.map((m) => {
            const pct = Math.min(100, Math.round((m.val / Math.max(1, m.goal)) * 100));
            return (
              <div key={m.label}>
                <div className="flex items-center justify-between text-[13px] font-bold">
                  <span className="text-[#14281c]">{m.label}</span>
                  <span className="text-[#14281c]">
                    {Math.round(m.val)}
                    <small className="font-semibold text-[#6b7b70] text-[12px]">
                      {' '}
                      / {m.goal} g ({pct}%)
                    </small>
                  </span>
                </div>
                <div className="h-[7px] rounded-full bg-[#eef2ea] mt-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: m.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Average Vitamins & Minerals Bars (matching NutritionTab style + What's Missing) */}
      <div className="fresh-card p-[18px] space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-[40px] h-[40px] rounded-[14px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[16px] font-extrabold text-[#14281c]">
              Prosjek vitamina i minerala
            </h3>
            <p className="text-[12px] font-semibold text-[#6b7b70]">
              Dnevni prosjek ({PERIOD_LABELS[period]}) — lakše vidi što nedostaje
            </p>
          </div>
        </div>

        {lowestNutrients.length > 0 && (
          <div className="rounded-2xl bg-[#fff6dc] px-3.5 py-2.5 space-y-1.5">
            <p className="text-[11.5px] font-extrabold text-[#8a5200]">
              Najčešće nedostaje ({PERIOD_LABELS[period]}):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {lowestNutrients.map(({ def, pct }) => (
                <span
                  key={def.key}
                  className="px-2.5 py-1 rounded-full bg-white text-[11px] font-extrabold text-[#4a2c00]"
                >
                  {def.emoji} {def.label} ({pct}%)
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {MICRONUTRIENT_DEFS.map((def) => {
            const val = avg.avgMicros[def.key] || 0;
            const pct = Math.min(100, Math.round((val / def.dailyGoal) * 100));
            const barColor = pct >= 80 ? '#3f8a2a' : pct >= 40 ? '#e8a317' : '#ef7b5b';
            return (
              <div
                key={def.key}
                className={`rounded-2xl p-2.5 ${
                  val > 0 ? 'bg-[#f4f7f0]' : 'bg-[#f8f9f7] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#14281c] truncate">
                    {def.emoji} {def.label}
                  </span>
                  <span className="font-extrabold ml-1" style={{ color: barColor }}>
                    {pct}%
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-[#6b7b70] mt-0.5">
                  {val} / {def.dailyGoal} {def.unit}
                </div>
                <div className="w-full h-1.5 bg-[#e5ebe0] rounded-full mt-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Weight Graph */}
      {hasWeights ? (
        <WeightChart measurements={data.measurements} />
      ) : (
        <div className="fresh-card p-[18px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-[40px] h-[40px] rounded-[14px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[16px] font-extrabold text-[#14281c]">Kretanje težine</h3>
              <p className="text-xs font-semibold text-[#6b7b70]">Još nema upisanih mjerenja težine</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('njega')}
            className="px-3.5 h-9 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-xs font-extrabold shrink-0"
          >
            Upiši
          </button>
        </div>
      )}

      {/* 5. Blood Pressure Graph */}
      <BloodPressureGraphCard
        entries={data.bloodPressure || []}
        onGoToLog={() => onNavigate('njega')}
      />

      {/* 6. Blood Sugar Graph */}
      <BloodSugarGraphCard
        entries={data.bloodSugar || []}
        onGoToLog={() => onNavigate('njega')}
      />
    </div>
  );
};
