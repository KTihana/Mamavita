import React, { useEffect, useMemo, useState } from 'react';
import { MealEntry } from '../types';
import { getTodayKey, shiftDateKey } from '../services/storage';

interface CalorieChartProps {
  meals: MealEntry[];
  goal: number;
  mode: 'week' | 'month';
  mini?: boolean;
  selectedDateKey?: string;
  onSelectDate?: (dateKey: string) => void;
  onMiniClick?: () => void;
}

const DAY_SHORT = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];
const MONTH_SHORT = ['sij', 'velj', 'ožu', 'tra', 'svi', 'lip', 'srp', 'kol', 'ruj', 'lis', 'stu', 'pro'];

function fmtHr(n: number): string {
  return Math.round(n).toLocaleString('hr-HR');
}

export const CalorieChart: React.FC<CalorieChartProps> = ({
  meals,
  goal,
  mode,
  mini = false,
  selectedDateKey,
  onSelectDate,
  onMiniClick,
}) => {
  const daysCount = mode === 'week' ? 7 : 30;
  const today = getTodayKey();

  const series = useMemo(() => {
    const totalsByDate = new Map<string, number>();
    for (const m of meals) {
      totalsByDate.set(m.date, (totalsByDate.get(m.date) || 0) + m.calories);
    }

    const items: { dateKey: string; label: string; fullLabel: string; kcal: number; isToday: boolean }[] = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const dk = shiftDateKey(today, -i);
      const [y, m, d] = dk.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const isToday = dk === today;
      const label =
        mode === 'week'
          ? DAY_SHORT[dt.getDay()]
          : i % 5 === 0 || i === 0
          ? String(d)
          : '';
      const fullLabel = isToday ? 'Danas' : `${d}. ${MONTH_SHORT[m - 1]}`;
      items.push({
        dateKey: dk,
        label,
        fullLabel,
        kcal: Math.round(totalsByDate.get(dk) || 0),
        isToday,
      });
    }
    return items;
  }, [meals, daysCount, today, mode]);

  const [selectedIdx, setSelectedIdx] = useState<number>(daysCount - 1);
  useEffect(() => {
    if (selectedDateKey) {
      const idx = series.findIndex((s) => s.dateKey === selectedDateKey);
      if (idx !== -1) {
        setSelectedIdx(idx);
        return;
      }
    }
    setSelectedIdx(daysCount - 1);
  }, [daysCount, selectedDateKey, series]);
  const safeIdx = Math.min(selectedIdx, series.length - 1);
  const selected = series[safeIdx];

  const maxKcal = useMemo(() => {
    const highest = Math.max(goal * 1.25, ...series.map((s) => s.kcal), 2400);
    return Math.ceil(highest / 400) * 400;
  }, [series, goal]);

  const stats = useMemo(() => {
    const activeDays = series.filter((s) => s.kcal > 0);
    const sum = activeDays.reduce((a, b) => a + b.kcal, 0);
    const avg = activeDays.length > 0 ? Math.round(sum / activeDays.length) : 0;
    const peak = Math.max(0, ...series.map((s) => s.kcal));
    const inGoal = series.filter((s) => s.kcal > 0 && Math.abs(s.kcal - goal) <= 150).length;
    return { avg, peak, inGoal };
  }, [series, goal]);

  const diff = selected.kcal - goal;
  const isMonth = mode === 'month';

  return (
    <div>
      {!mini && (
        <div className="flex justify-between items-end mt-4 mb-5">
          <div>
            <small className="block text-xs font-bold text-[#6b7b70] mb-0.5">{selected.fullLabel}</small>
            <b className="text-[28px] font-extrabold tracking-[-0.03em] leading-none text-[#14281c]">
              {fmtHr(selected.kcal)}{' '}
              <span className="text-sm font-bold text-[#6b7b70] tracking-normal">kcal</span>
            </b>
          </div>
          <span
            className={`text-xs font-bold px-2.5 py-1.5 rounded-md ${
              diff > 0 ? 'bg-[#fdebd6] text-[#a85a0a]' : 'bg-[#e9f4d8] text-[#2f6b2a]'
            }`}
          >
            {diff > 0 ? `+${fmtHr(diff)} iznad cilja` : `−${fmtHr(Math.abs(diff))} do cilja`}
          </span>
        </div>
      )}

      {/* Plot area */}
      <div
        className={`relative ${mini ? 'h-[100px] mt-5' : 'h-[196px]'}`}
        onClick={mini && onMiniClick ? onMiniClick : undefined}
      >
        <div
          className={`absolute right-0 ${
            mini ? 'left-0 top-0 bottom-5' : 'left-[38px] top-4 bottom-6'
          }`}
        >
          {/* Horizontal gridlines */}
          {!mini &&
            [0, 1000, 2000].map((v) => {
              if (v > maxKcal) return null;
              return (
                <div
                  key={v}
                  className={`absolute left-0 right-0 border-t ${
                    v === 0 ? 'border-[#14281c]/40' : 'border-[#14281c]/10'
                  }`}
                  style={{ bottom: `${(v / maxKcal) * 100}%` }}
                >
                  <span className="absolute -left-[38px] -top-[7px] w-[31px] text-right text-[10.5px] font-semibold text-[#6b7b70]">
                    {v ? fmtHr(v) : '0'}
                  </span>
                </div>
              );
            })}

          {/* Bars */}
          <div
            className="absolute inset-0 flex items-end"
            style={{ gap: isMonth ? '3px' : '10px' }}
          >
            {series.map((item, idx) => {
              const isSelected = idx === safeIdx;
              const isOver = item.kcal > goal + 150;
              const heightPct = item.kcal > 0 ? Math.max((item.kcal / maxKcal) * 100, 3) : 1.5;
              const barColor = isOver
                ? isSelected
                  ? '#e0811f'
                  : '#f6bd82'
                : isSelected
                ? '#3f8a2a'
                : '#b4dc7a';

              return (
                <button
                  key={item.dateKey}
                  type="button"
                  onClick={(e) => {
                    if (mini && onMiniClick) {
                      onMiniClick();
                    } else {
                      e.stopPropagation();
                      setSelectedIdx(idx);
                      onSelectDate?.(item.dateKey);
                    }
                  }}
                  className="flex-1 h-full flex items-end justify-center min-w-[3px] cursor-pointer p-0 bg-transparent border-0"
                  aria-label={`${item.fullLabel}: ${item.kcal} kcal`}
                >
                  <span
                    className="relative w-full max-w-[30px] rounded-t-[3px] transition-all duration-500"
                    style={{ height: `${heightPct}%`, backgroundColor: barColor }}
                  >
                    {!isMonth && item.kcal > 0 && (
                      <em
                        className={`not-italic absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap ${
                          mini ? 'text-[9.5px] mb-0.5' : 'text-[10.5px] mb-1'
                        } ${isSelected ? 'text-[#14281c] font-extrabold' : 'text-[#6b7b70] font-semibold'}`}
                      >
                        {fmtHr(item.kcal)}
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
            style={{ bottom: `${Math.min(100, (goal / maxKcal) * 100)}%` }}
          >
            {!mini && (
              <span className="absolute right-0 bottom-[3px] text-[10px] font-bold bg-[#14281c] text-white px-1.5 py-0.5 rounded-[3px]">
                Cilj {fmtHr(goal)}
              </span>
            )}
          </div>
        </div>

        {/* X-Axis Labels */}
        <div
          className={`absolute right-0 bottom-0 flex text-[11px] font-bold text-[#6b7b70] ${
            mini ? 'left-0' : 'left-[38px]'
          }`}
          style={{ gap: isMonth ? '3px' : '10px' }}
        >
          {series.map((item) => (
            <span
              key={item.dateKey}
              className={`flex-1 text-center whitespace-nowrap min-w-[3px] ${
                item.isToday ? 'text-[#14281c]' : ''
              }`}
            >
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {/* 3-box Stats Row */}
      {!mini && (
        <div className="grid grid-cols-3 gap-2 mt-4">
          <div className="bg-[#f4f7f0] rounded-lg px-3 py-2.5">
            <small className="block text-[11.5px] font-bold text-[#6b7b70]">Prosjek</small>
            <b className="text-xl font-extrabold tracking-[-0.02em] text-[#14281c]">
              {fmtHr(stats.avg)}
            </b>
          </div>
          <div className="bg-[#f4f7f0] rounded-lg px-3 py-2.5">
            <small className="block text-[11.5px] font-bold text-[#6b7b70]">Najviše</small>
            <b className="text-xl font-extrabold tracking-[-0.02em] text-[#14281c]">
              {fmtHr(stats.peak)}
            </b>
          </div>
          <div className="bg-[#f4f7f0] rounded-lg px-3 py-2.5">
            <small className="block text-[11.5px] font-bold text-[#6b7b70]">Dana u cilju</small>
            <b className="text-xl font-extrabold tracking-[-0.02em] text-[#14281c]">
              {stats.inGoal}/{series.length}
            </b>
          </div>
        </div>
      )}
    </div>
  );
};
