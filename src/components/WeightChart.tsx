import React, { useEffect, useMemo, useState } from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { BodyMeasurement } from '../types';

interface WeightChartProps {
  measurements: BodyMeasurement[];
}

const MONTH_SHORT = ['sij', 'velj', 'ožu', 'tra', 'svi', 'lip', 'srp', 'kol', 'ruj', 'lis', 'stu', 'pro'];

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}. ${MONTH_SHORT[parts[1] - 1] || ''}`;
}

function fmtKg(val: number): string {
  return val.toFixed(1).replace('.', ',');
}

export const WeightChart: React.FC<WeightChartProps> = ({ measurements }) => {
  const points = useMemo(() => {
    return measurements
      .filter((m): m is BodyMeasurement & { weightKg: number } => typeof m.weightKg === 'number')
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
      .slice(-20);
  }, [measurements]);

  const [selectedIdx, setSelectedIdx] = useState(Math.max(0, points.length - 1));
  useEffect(() => {
    setSelectedIdx(Math.max(0, points.length - 1));
  }, [points.length]);

  if (points.length === 0) return null;

  if (points.length === 1) {
    return (
      <div className="fresh-card p-[18px] text-center space-y-1">
        <h3 className="text-[16px] font-extrabold text-[#14281c]">Kretanje težine</h3>
        <p className="text-xs font-semibold text-[#6b7b70]">
          Unesi još barem jedno mjerenje težine da se prikaže graf promjene.
        </p>
      </div>
    );
  }

  const safeIdx = Math.min(selectedIdx, points.length - 1);
  const selected = points[safeIdx];
  const first = points[0];
  const last = points[points.length - 1];
  const totalDiff = Math.round((last.weightKg - first.weightKg) * 10) / 10;

  const weights = points.map((p) => p.weightKg);
  const minVal = Math.min(...weights);
  const maxVal = Math.max(...weights);
  const avgVal = Math.round((weights.reduce((a, b) => a + b, 0) / weights.length) * 10) / 10;

  // Give gentle vertical padding so small 0.5 kg changes are clearly visible
  const span = Math.max(1, maxVal - minVal);
  const pad = Math.max(0.5, span * 0.25);
  const yMin = Math.floor((minVal - pad) * 2) / 2;
  const yMax = Math.ceil((maxVal + pad) * 2) / 2;
  const yMid = Math.round(((yMin + yMax) / 2) * 10) / 10;

  const W = 320;
  const H = 148;
  const PAD_L = 38;
  const PAD_R = 14;
  const PAD_T = 14;
  const PAD_B = 24;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const coords = points.map((p, i) => {
    const x = PAD_L + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
    const ratio = (p.weightKg - yMin) / Math.max(0.1, yMax - yMin);
    const y = PAD_T + plotH * (1 - ratio);
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)} Z`;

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
            Kretanje težine
          </h3>
          <p className="text-xs font-bold text-[#6b7b70] mt-0.5">
            {formatShortDate(selected.date)} ·{' '}
            <span className="text-[#14281c]">{fmtKg(selected.weightKg)} kg</span>
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${
            totalDiff < 0
              ? 'bg-[#e4f2c3] text-[#2f6b2a]'
              : totalDiff > 0
              ? 'bg-[#fff3d6] text-[#a15c00]'
              : 'bg-[#f4f6f1] text-[#6b7b70]'
          }`}
        >
          {totalDiff < 0 ? (
            <TrendingDown className="w-3.5 h-3.5" />
          ) : totalDiff > 0 ? (
            <TrendingUp className="w-3.5 h-3.5" />
          ) : (
            <Minus className="w-3.5 h-3.5" />
          )}
          {totalDiff > 0 ? `+${fmtKg(totalDiff)} kg` : totalDiff < 0 ? `${fmtKg(totalDiff)} kg` : 'Bez promjene'}
        </span>
      </div>

      {/* SVG Line Graph */}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block overflow-visible">
        <defs>
          <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8cca47" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#8cca47" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines & Y-axis labels */}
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
            <text
              x={PAD_L - 6}
              y={t.y + 3.5}
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              fill="#6b7b70"
            >
              {fmtKg(t.val)}
            </text>
          </g>
        ))}

        {/* Shaded area under curve */}
        <path d={areaPath} fill="url(#weightAreaGrad)" />

        {/* Trend line */}
        <path
          d={linePath}
          fill="none"
          stroke="#2f7a2a"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Tappable data points */}
        {coords.map((c, idx) => {
          const isSelected = idx === safeIdx;
          return (
            <g
              key={c.point.id}
              onClick={() => setSelectedIdx(idx)}
              className="cursor-pointer"
            >
              {/* Larger invisible hit area for easy finger tapping */}
              <circle cx={c.x} cy={c.y} r="14" fill="transparent" />
              {isSelected && (
                <circle cx={c.x} cy={c.y} r="8" fill="#8cca47" fillOpacity="0.3" />
              )}
              <circle
                cx={c.x}
                cy={c.y}
                r={isSelected ? 5 : 3.6}
                fill={isSelected ? '#2f7a2a' : '#ffffff'}
                stroke="#2f7a2a"
                strokeWidth="2.2"
              />
            </g>
          );
        })}

        {/* X-axis date labels */}
        {xLabelIndices.map((idx) => {
          const c = coords[idx];
          const anchor =
            idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle';
          return (
            <text
              key={idx}
              x={c.x}
              y={H - 4}
              textAnchor={anchor}
              fontSize="10"
              fontWeight="700"
              fill="#6b7b70"
            >
              {formatShortDate(c.point.date)}
            </text>
          );
        })}
      </svg>

      {/* 3-box Stats Row */}
      <div className="grid grid-cols-3 gap-2 pt-0.5">
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Najmanje</small>
          <b className="text-[16px] font-extrabold text-[#14281c]">{fmtKg(minVal)} kg</b>
        </div>
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Prosjek</small>
          <b className="text-[16px] font-extrabold text-[#14281c]">{fmtKg(avgVal)} kg</b>
        </div>
        <div className="bg-[#f4f7f0] rounded-xl px-3 py-2">
          <small className="block text-[11px] font-bold text-[#6b7b70]">Najviše</small>
          <b className="text-[16px] font-extrabold text-[#14281c]">{fmtKg(maxVal)} kg</b>
        </div>
      </div>
    </div>
  );
};
