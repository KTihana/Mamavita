import React, { useState } from 'react';
import {
  Camera,
  Plus,
  X,
  AlertTriangle,
  Bell,
  Trash2,
  Edit3,
  PackagePlus,
  Sun,
  Moon,
  Sparkles,
  Pill as PillIcon,
} from 'lucide-react';
import {
  MamavitaData,
  PillForm,
  PillItem,
  PillLogStatus,
  PillTimeSlot,
  PILL_TIME_LABELS,
} from '../types';
import { formatCroatianHeaderDate, inferPillMicros } from '../services/storage';

interface PillsTabProps {
  data: MamavitaData;
  dateKey: string;
  onChangeDate: (newDate: string) => void;
  onOpenPillScanner: () => void;
  onTogglePillStatus: (pillId: string, slot: PillTimeSlot, status: PillLogStatus) => void;
  onAddPill: (pill: Omit<PillItem, 'id' | 'createdAt'>) => void;
  onUpdatePill: (pill: PillItem) => void;
  onDeletePill: (pillId: string) => void;
  onGoToSettings: () => void;
}

const SLOTS_ORDER: PillTimeSlot[] = ['jutro', 'podne', 'vecer', 'spavanje', 'po_potrebi'];

export const PillsTab: React.FC<PillsTabProps> = ({
  data,
  dateKey,
  onOpenPillScanner,
  onTogglePillStatus,
  onAddPill,
  onUpdatePill,
  onDeletePill,
  onGoToSettings,
}) => {
  const [view, setView] = useState<'danas' | 'ormaric'>('danas');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPill, setEditingPill] = useState<PillItem | null>(null);

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [dosage, setDosage] = useState('');
  const [form, setForm] = useState<PillForm>('tableta');
  const [boxSize, setBoxSize] = useState('30');
  const [remainingCount, setRemainingCount] = useState('30');
  const [pillsPerDose, setPillsPerDose] = useState(1);
  const [lowStockThreshold, setLowStockThreshold] = useState('7');
  const [times, setTimes] = useState<PillTimeSlot[]>(['jutro']);
  const [note, setNote] = useState('');

  const activePills = data.pills.filter((p) => p.active);
  const logsToday = data.pillLogs[dateKey] || {};
  const lowStockPills = activePills.filter((p) => p.remainingCount <= p.lowStockThreshold);

  let totalScheduled = 0;
  let takenCount = 0;
  for (const p of activePills) {
    for (const s of p.times) {
      if (s === 'po_potrebi') continue;
      totalScheduled += 1;
      if (logsToday[`${p.id}__${s}`] === 'taken') takenCount += 1;
    }
  }

  function openNewModal() {
    setEditingPill(null);
    setName('');
    setBrand('');
    setDosage('');
    setForm('tableta');
    setBoxSize('30');
    setRemainingCount('30');
    setPillsPerDose(1);
    setLowStockThreshold('7');
    setTimes(['jutro']);
    setNote('');
    setModalOpen(true);
  }

  function openEditModal(p: PillItem) {
    setEditingPill(p);
    setName(p.name);
    setBrand(p.brand || '');
    setDosage(p.dosage);
    setForm(p.form);
    setBoxSize(String(p.boxSize));
    setRemainingCount(String(p.remainingCount));
    setPillsPerDose(p.pillsPerDose);
    setLowStockThreshold(String(p.lowStockThreshold));
    setTimes(p.times);
    setNote(p.note || '');
    setModalOpen(true);
  }

  function cleanDigits(raw: string): string {
    return raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  }

  function handleSaveModal() {
    if (!name.trim()) return;
    const boxNum = Math.max(1, parseInt(boxSize, 10) || 1);
    const remNum = Math.max(0, parseInt(remainingCount, 10) || 0);
    const lowNum = Math.max(1, parseInt(lowStockThreshold, 10) || 1);
    if (editingPill) {
      const sameIdentity =
        editingPill.name.trim() === name.trim() && editingPill.dosage.trim() === dosage.trim();
      const preservedMicros =
        sameIdentity && editingPill.micros && Object.keys(editingPill.micros).length > 0
          ? editingPill.micros
          : inferPillMicros(name.trim(), dosage.trim());
      onUpdatePill({
        ...editingPill,
        name: name.trim(),
        brand: brand.trim() || undefined,
        dosage: dosage.trim() || '1 kom',
        form,
        boxSize: boxNum,
        remainingCount: remNum,
        pillsPerDose: Math.max(1, pillsPerDose),
        lowStockThreshold: lowNum,
        times: times.length ? times : ['jutro'],
        note: note.trim() || undefined,
        micros: preservedMicros,
      });
    } else {
      onAddPill({
        name: name.trim(),
        brand: brand.trim() || undefined,
        dosage: dosage.trim() || '1 kom',
        form,
        boxSize: boxNum,
        remainingCount: remNum,
        pillsPerDose: Math.max(1, pillsPerDose),
        lowStockThreshold: lowNum,
        times: times.length ? times : ['jutro'],
        note: note.trim() || undefined,
        micros: inferPillMicros(name.trim(), dosage.trim()),
        active: true,
      });
    }
    setModalOpen(false);
  }

  const slotVisual = (slot: PillTimeSlot) => {
    if (slot === 'jutro' || slot === 'podne') {
      return { bg: '#fff0c4', color: '#c27a00', icon: <Sun className="w-[18px] h-[18px]" strokeWidth={2} /> };
    }
    if (slot === 'vecer' || slot === 'spavanje') {
      return { bg: '#e3e6ff', color: '#4a4adf', icon: <Moon className="w-[18px] h-[18px]" strokeWidth={2} /> };
    }
    return { bg: '#d3eba5', color: '#2f6b2a', icon: <Sparkles className="w-[18px] h-[18px]" strokeWidth={2} /> };
  };

  return (
    <div className="space-y-3.5 pb-28 pt-3">
      {/* Fresh Header */}
      <div className="flex items-center gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <div className="text-[12.5px] font-semibold text-[#6b7b70]">
            {formatCroatianHeaderDate(dateKey)}
          </div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.025em] leading-[1.15] text-[#14281c]">
            Tablete
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenPillScanner}
          className="fresh-icon-btn text-[#14281c] active:scale-95 transition-transform"
          aria-label="Slikaj kutiju tableta"
        >
          <Camera className="w-[21px] h-[21px]" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={openNewModal}
          className="w-[46px] h-[46px] rounded-full bg-[#14281c] text-white flex items-center justify-center shadow-[0_8px_18px_rgba(20,40,28,0.22)] active:scale-95 transition-transform shrink-0"
          aria-label="Dodaj tabletu ručno"
        >
          <Plus className="w-[22px] h-[22px]" strokeWidth={2.2} />
        </button>
      </div>

      {/* Fresh Segmented Switcher */}
      <div className="grid grid-cols-2 bg-[#e9eee4] rounded-full p-1">
        <button
          type="button"
          onClick={() => setView('danas')}
          className={`py-2.5 px-3.5 rounded-full text-[13.5px] font-extrabold transition-all ${
            view === 'danas'
              ? 'bg-white text-[#14281c] shadow-[0_2px_8px_rgba(20,40,28,0.1)]'
              : 'text-[#6b7b70]'
          }`}
        >
          Dnevni popis
        </button>
        <button
          type="button"
          onClick={() => setView('ormaric')}
          className={`py-2.5 px-3.5 rounded-full text-[13.5px] font-extrabold transition-all flex items-center justify-center gap-1.5 ${
            view === 'ormaric'
              ? 'bg-white text-[#14281c] shadow-[0_2px_8px_rgba(20,40,28,0.1)]'
              : 'text-[#6b7b70]'
          }`}
        >
          Moj ormarić ({activePills.length})
          {lowStockPills.length > 0 && <span className="w-2 h-2 rounded-full bg-amber-500" />}
        </button>
      </div>

      {/* Low Stock Alert */}
      {lowStockPills.length > 0 && (
        <div className="space-y-2">
          {lowStockPills.map((p) => (
            <div
              key={p.id}
              className="bg-[#fff6dc] rounded-[22px] p-3 flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-[14px] bg-[#ffe39a] text-[#8a5200] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <b className="block text-[14.5px] font-extrabold text-[#4a2c00]">Tablete pri kraju</b>
                <small className="block text-[12.5px] font-semibold text-[#8a6a2c]">
                  {p.name} — ostalo {p.remainingCount} kom
                </small>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdatePill({ ...p, remainingCount: p.remainingCount + p.boxSize })
                }
                className="px-3.5 h-9 rounded-full bg-[#ffe39a] text-[#4a2c00] text-[12.5px] font-extrabold shrink-0 active:scale-95 transition-transform"
              >
                + Nova kutija
              </button>
            </div>
          ))}
        </div>
      )}

      {view === 'danas' ? (
        <>
          {/* Progress Card */}
          <div className="fresh-card p-[18px]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-[17px] font-extrabold text-[#14281c]">Danas</h3>
                {!data.settings.notificationsEnabled && (
                  <button
                    type="button"
                    onClick={onGoToSettings}
                    className="px-2.5 py-1 rounded-full bg-[#e9eee4] text-[#2f6b2a] text-[11px] font-extrabold flex items-center gap-1"
                  >
                    <Bell className="w-3 h-3" />
                    Podsjetnici
                  </button>
                )}
              </div>
              <b className="text-[22px] font-extrabold text-[#14281c]">
                {takenCount} od {totalScheduled}
              </b>
            </div>
            <div className="h-2 rounded-full bg-[#eef2ea] mt-3 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${totalScheduled > 0 ? (takenCount / totalScheduled) * 100 : 0}%`,
                  background: 'linear-gradient(90deg, #8cca47, #2f7a2a)',
                }}
              />
            </div>
          </div>

          {activePills.length === 0 ? (
            <div className="fresh-card p-8 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center">
                <PillIcon className="w-7 h-7" />
              </div>
              <p className="font-extrabold text-[17px] text-[#14281c]">Još nema dodanih tableta</p>
              <p className="text-[13px] font-medium text-[#6b7b70]">
                Uslikaj kutiju tableta kamerom ili pritisni + gore desno da ih dodaš ručno.
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onOpenPillScanner}
                  className="fresh-btn-primary h-11 text-[13.5px] font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-4 h-4" />
                  Slikaj kutiju
                </button>
                <button
                  type="button"
                  onClick={openNewModal}
                  className="fresh-btn-white h-11 text-[13.5px] font-extrabold border border-[#14281c]/10"
                >
                  Dodaj ručno
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {SLOTS_ORDER.map((slot) => {
                const slotPills = activePills.filter((p) => p.times.includes(slot));
                if (slotPills.length === 0) return null;
                const vis = slotVisual(slot);
                const reminderTime =
                  slot !== 'po_potrebi' ? data.settings.reminderTimes[slot] : '';

                return (
                  <div key={slot} className="fresh-card p-[18px]">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-[17px] font-extrabold text-[#14281c] flex items-center gap-2">
                        <span
                          className="w-8 h-8 rounded-[11px] flex items-center justify-center"
                          style={{ backgroundColor: vis.bg, color: vis.color }}
                        >
                          {vis.icon}
                        </span>
                        {PILL_TIME_LABELS[slot].label}
                      </h3>
                      {reminderTime && (
                        <span className="text-[12.5px] font-semibold text-[#6b7b70]">
                          {reminderTime}
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-[#14281c]/8">
                      {slotPills.map((pill) => {
                        const status = logsToday[`${pill.id}__${slot}`];
                        const isTaken = status === 'taken';
                        const isLow = pill.remainingCount <= pill.lowStockThreshold;

                        return (
                          <div
                            key={`${pill.id}-${slot}`}
                            className="flex items-center justify-between gap-3 py-3 first:pt-1.5 last:pb-0"
                          >
                            <div className="min-w-0 flex-1">
                              <b className="block text-[15px] font-extrabold text-[#14281c]">
                                {pill.name}{' '}
                                <span className="text-[12.5px] font-semibold text-[#6b7b70]">
                                  {pill.dosage}
                                </span>
                              </b>
                              <small className="block text-[12.5px] font-semibold text-[#6b7b70] mt-0.5">
                                {pill.pillsPerDose} {pill.form}
                                {pill.note ? ` · ${pill.note}` : ''}
                              </small>
                              <small
                                className={`block text-[12px] mt-1 ${
                                  isLow ? 'text-[#b36a00] font-bold' : 'text-[#6b7b70] font-semibold'
                                }`}
                              >
                                {isLow ? '⚠ ' : ''}Ostalo u kutiji: {pill.remainingCount} kom
                              </small>
                            </div>

                            <button
                              type="button"
                              onClick={() => onTogglePillStatus(pill.id, slot, 'taken')}
                              className={`min-w-[96px] h-[44px] px-4 rounded-full text-[13.5px] font-extrabold transition-all active:scale-95 shrink-0 ${
                                isTaken
                                  ? 'bg-[#e4f2c3] text-[#2f6b2a]'
                                  : 'bg-[#14281c] text-white shadow-[0_6px_14px_rgba(20,40,28,0.22)]'
                              }`}
                            >
                              {isTaken ? 'Uzeto ✓' : 'Uzmi'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* === INVENTORY (MOJ ORMARIĆ) === */
        <div className="space-y-3">
          {activePills.length === 0 ? (
            <div className="fresh-card p-8 text-center text-[13.5px] font-semibold text-[#6b7b70]">
              Ormarić je prazan. Uslikaj kutiju tableta ili dodaj ručno.
            </div>
          ) : (
            activePills.map((pill) => {
              const isLow = pill.remainingCount <= pill.lowStockThreshold;
              return (
                <div key={pill.id} className="fresh-card p-[18px] space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-[42px] h-[42px] rounded-[15px] flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isLow ? '#ffe39a' : '#d3eba5',
                          color: isLow ? '#8a5200' : '#2f6b2a',
                        }}
                      >
                        <PillIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <b className="block text-[15.5px] font-extrabold text-[#14281c]">
                          {pill.name}
                        </b>
                        <small
                          className={`block text-[12.5px] font-semibold ${
                            isLow ? 'text-[#b36a00]' : 'text-[#6b7b70]'
                          }`}
                        >
                          {pill.dosage} · ostalo {pill.remainingCount} kom
                        </small>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(pill)}
                        className="w-9 h-9 rounded-full bg-[#f4f6f1] flex items-center justify-center text-[#14281c]"
                        aria-label="Uredi"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePill(pill.id)}
                        className="w-9 h-9 rounded-full bg-red-50 flex items-center justify-center text-red-600"
                        aria-label="Obriši"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Direct editable count bar */}
                  <div
                    className={`rounded-2xl p-3 flex items-center justify-between gap-2 overflow-hidden ${
                      isLow ? 'bg-[#fff6dc]' : 'bg-[#f4f7f0]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#6b7b70]">Trenutno u kutiji:</p>
                      <p className={`text-xs font-bold leading-snug ${isLow ? 'text-[#b36a00]' : 'text-[#2f6b2a]'}`}>
                        {isLow
                          ? `⚠ Pri kraju (≤ ${pill.lowStockThreshold})`
                          : `Nova kutija: ${pill.boxSize} kom`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePill({
                            ...pill,
                            remainingCount: Math.max(0, pill.remainingCount - 1),
                          })
                        }
                        className="w-9 h-9 rounded-full bg-white font-extrabold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                      >
                        −
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={pill.remainingCount === 0 ? '' : String(pill.remainingCount)}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const clean = cleanDigits(e.target.value);
                          onUpdatePill({
                            ...pill,
                            remainingCount: clean === '' ? 0 : parseInt(clean, 10),
                          });
                        }}
                        className="w-12 text-center py-1.5 rounded-xl bg-white font-extrabold text-base outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePill({
                            ...pill,
                            remainingCount: pill.remainingCount + 1,
                          })
                        }
                        className="w-9 h-9 rounded-full bg-white font-extrabold text-lg shadow-2xs shrink-0 flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePill({
                        ...pill,
                        remainingCount: pill.remainingCount + pill.boxSize,
                      })
                    }
                    className="w-full py-2.5 rounded-full bg-[#e4f2c3] text-[#2f6b2a] font-extrabold text-xs flex items-center justify-center gap-1.5"
                  >
                    <PackagePlus className="w-4 h-4" />
                    Kupila sam novu kutiju (+{pill.boxSize} kom)
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* === ADD / EDIT PILL MODAL === */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#14281c]/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div className="w-full max-w-[480px] max-h-[90vh] bg-[#f4f6f1] rounded-t-[34px] sm:rounded-[34px] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-white px-5 py-4 border-b border-[#14281c]/8 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#14281c]">
                {editingPill ? 'Uredi tabletu' : 'Nova tableta / suplement'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full bg-[#f4f6f1] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="fresh-card p-4 space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#6b7b70]">Naziv *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="npr. Magnezij Direkt, Vitamin D3..."
                    className="w-full mt-1 px-3.5 py-3 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-bold text-[#6b7b70]">Doza</label>
                    <input
                      type="text"
                      value={dosage}
                      onChange={(e) => setDosage(e.target.value)}
                      placeholder="npr. 375 mg"
                      className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-semibold outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6b7b70]">Oblik</label>
                    <select
                      value={form}
                      onChange={(e) => setForm(e.target.value as PillForm)}
                      className="w-full mt-1 px-3 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-semibold outline-none"
                    >
                      <option value="tableta">Tableta</option>
                      <option value="kapsula">Kapsula</option>
                      <option value="kapi">Kapi</option>
                      <option value="prah">Prah / vrećica</option>
                      <option value="drugo">Drugo</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs font-bold text-[#6b7b70]">U novoj kutiji</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="30"
                      value={boxSize}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setBoxSize(cleanDigits(e.target.value))}
                      className="w-full mt-1 px-3 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-bold text-center outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#2f6b2a]">Sada imam</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={remainingCount === '0' ? '' : remainingCount}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setRemainingCount(cleanDigits(e.target.value))}
                      className="w-full mt-1 px-3 py-2.5 rounded-2xl bg-[#e4f2c3] text-sm font-extrabold text-center outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6b7b70]">Upozori na ≤</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="7"
                      value={lowStockThreshold}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setLowStockThreshold(cleanDigits(e.target.value))}
                      className="w-full mt-1 px-3 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-bold text-center outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6b7b70] block mb-1.5">Kada uzimaš?</label>
                  <div className="flex flex-wrap gap-1.5">
                    {SLOTS_ORDER.map((s) => {
                      const active = times.includes(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            const next = active ? times.filter((x) => x !== s) : [...times, s];
                            setTimes(next.length ? next : [s]);
                          }}
                          className={`px-3 py-2 rounded-full text-xs font-bold ${
                            active ? 'bg-[#14281c] text-white' : 'bg-[#f4f6f1] text-[#6b7b70]'
                          }`}
                        >
                          {PILL_TIME_LABELS[s].emoji} {PILL_TIME_LABELS[s].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6b7b70]">Napomena (neobavezno)</label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="npr. Uz doručak ili s puno vode"
                    className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveModal}
                className="fresh-btn-primary w-full h-[52px] font-extrabold text-base"
              >
                Spremi tabletu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
