import React, { useState } from 'react';
import {
  Camera,
  Plus,
  Check,
  X,
  Trash2,
  Edit3,
  Sun,
  Moon,
  AlertCircle,
  Flower2,
} from 'lucide-react';
import {
  BloodPressureEntry,
  BodyMeasurement,
  ExerciseEntry,
  MamavitaData,
  SkincareCategory,
  SkincareItem,
  SkincareRoutineSlot,
  SKINCARE_CATEGORY_ORDER,
} from '../types';
import { formatCroatianHeaderDate } from '../services/storage';
import { FitnessPanel } from './FitnessPanel';

interface SkincareTabProps {
  data: MamavitaData;
  dateKey: string;
  onOpenSkincareScanner: () => void;
  onToggleSkincareStep: (itemId: string, slot: SkincareRoutineSlot) => void;
  onAddSkincare: (item: Omit<SkincareItem, 'id' | 'createdAt'>) => void;
  onUpdateSkincare: (item: SkincareItem) => void;
  onDeleteSkincare: (itemId: string) => void;
  onUpdateSteps: (steps: number) => void;
  onAddExercise: (ex: Omit<ExerciseEntry, 'id' | 'createdAt'>) => void;
  onDeleteExercise: (id: string) => void;
  onAddMeasurement: (m: Omit<BodyMeasurement, 'id' | 'createdAt'>) => void;
  onDeleteMeasurement: (id: string) => void;
  onAddBloodPressure: (bp: Omit<BloodPressureEntry, 'id' | 'createdAt'>) => void;
  onDeleteBloodPressure: (id: string) => void;
}

const DAY_LABELS = ['Ned', 'Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub'];

export const SkincareTab: React.FC<SkincareTabProps> = ({
  data,
  dateKey,
  onOpenSkincareScanner,
  onToggleSkincareStep,
  onAddSkincare,
  onUpdateSkincare,
  onDeleteSkincare,
  onUpdateSteps,
  onAddExercise,
  onDeleteExercise,
  onAddMeasurement,
  onDeleteMeasurement,
  onAddBloodPressure,
  onDeleteBloodPressure,
}) => {
  const [section, setSection] = useState<'koza' | 'aktivnost' | 'mjere' | 'tlak'>('koza');
  const [view, setView] = useState<'rutina' | 'polica'>('rutina');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SkincareItem | null>(null);

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<SkincareCategory>('krema');
  const [routine, setRoutine] = useState<SkincareRoutineSlot[]>(['jutro', 'vecer']);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([]);
  const [ingredientsInput, setIngredientsInput] = useState('');
  const [summaryHr, setSummaryHr] = useState('');
  const [paoMonths, setPaoMonths] = useState(12);
  const [note, setNote] = useState('');

  const activeItems = data.skincare.filter((s) => s.active);
  const todayDay = new Date().getDay();
  const logsToday = data.skincareLogs[dateKey] || {};

  function getItemsForSlot(slot: SkincareRoutineSlot) {
    return activeItems
      .filter(
        (item) =>
          item.routine.includes(slot) &&
          (item.daysOfWeek.length === 0 || item.daysOfWeek.includes(todayDay))
      )
      .sort(
        (a, b) =>
          SKINCARE_CATEGORY_ORDER[a.category].order - SKINCARE_CATEGORY_ORDER[b.category].order
      );
  }

  const morningItems = getItemsForSlot('jutro');
  const eveningItems = getItemsForSlot('vecer');

  const eveningText = eveningItems
    .map((i) => `${i.name} ${i.keyIngredients.join(' ')}`.toLowerCase())
    .join(' ');
  const hasRetinolAcidConflict =
    eveningText.includes('retinol') &&
    (eveningText.includes('aha') ||
      eveningText.includes('bha') ||
      eveningText.includes('glikoln') ||
      eveningText.includes('saliciln'));

  function openNewModal() {
    setEditingItem(null);
    setName('');
    setBrand('');
    setCategory('krema');
    setRoutine(['jutro', 'vecer']);
    setDaysOfWeek([]);
    setIngredientsInput('');
    setSummaryHr('');
    setPaoMonths(12);
    setNote('');
    setModalOpen(true);
  }

  function openEditModal(item: SkincareItem) {
    setEditingItem(item);
    setName(item.name);
    setBrand(item.brand || '');
    setCategory(item.category);
    setRoutine(item.routine);
    setDaysOfWeek(item.daysOfWeek);
    setIngredientsInput(item.keyIngredients.join(', '));
    setSummaryHr(item.ingredientSummaryHr || '');
    setPaoMonths(item.paoMonths || 12);
    setNote(item.note || '');
    setModalOpen(true);
  }

  function handleSave() {
    if (!name.trim()) return;
    const keyIngredients = ingredientsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingItem) {
      onUpdateSkincare({
        ...editingItem,
        name: name.trim(),
        brand: brand.trim() || undefined,
        category,
        routine: routine.length ? routine : ['jutro'],
        daysOfWeek,
        keyIngredients,
        ingredientSummaryHr: summaryHr.trim() || undefined,
        paoMonths,
        note: note.trim() || undefined,
      });
    } else {
      onAddSkincare({
        name: name.trim(),
        brand: brand.trim() || undefined,
        category,
        routine: routine.length ? routine : ['jutro'],
        daysOfWeek,
        keyIngredients,
        ingredientSummaryHr: summaryHr.trim() || undefined,
        paoMonths,
        openedDate: dateKey,
        note: note.trim() || undefined,
        active: true,
      });
    }
    setModalOpen(false);
  }

  function renderRoutineCard(
    slot: SkincareRoutineSlot,
    title: string,
    icon: React.ReactNode,
    items: SkincareItem[],
    wellBg: string,
    wellColor: string
  ) {
    const doneCount = items.filter((i) => logsToday[`${i.id}__${slot}`]).length;
    return (
      <div className="fresh-card p-[18px]">
        <div className="flex items-center gap-3">
          <div
            className="w-[42px] h-[42px] rounded-[15px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: wellBg, color: wellColor }}
          >
            {icon}
          </div>
          <div className="flex-1">
            <h3 className="text-[17px] font-extrabold text-[#14281c]">{title}</h3>
            <div className="text-[12.5px] font-semibold text-[#6b7b70]">
              {items.length === 0
                ? 'Nema proizvoda za danas'
                : `${doneCount} od ${items.length} koraka gotovo`}
            </div>
          </div>
          {items.length > 0 && doneCount === items.length && (
            <span className="px-2.5 py-1 rounded-full bg-[#e4f2c3] text-[#2f6b2a] text-xs font-extrabold">
              Gotovo ✨
            </span>
          )}
        </div>

        {items.length > 0 && (
          <div className="mt-2 divide-y divide-[#14281c]/8">
            {items.map((item, idx) => {
              const done = Boolean(logsToday[`${item.id}__${slot}`]);
              const catInfo = SKINCARE_CATEGORY_ORDER[item.category];
              return (
                <div
                  key={`${item.id}-${slot}`}
                  className="flex items-center gap-3 py-3 first:pt-2 last:pb-0"
                >
                  <span className="w-[30px] h-[30px] rounded-full bg-[#eef4e4] text-[#2f6b2a] text-[13px] font-extrabold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <b className="block text-[15px] font-extrabold text-[#14281c] leading-snug">
                      {item.name}
                    </b>
                    <small className="block text-[12.5px] font-semibold text-[#6b7b70]">
                      {catInfo.label}
                      {item.brand ? ` · ${item.brand}` : ''}
                    </small>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSkincareStep(item.id, slot)}
                    aria-label={`Označi ${item.name}`}
                    className={`w-[44px] h-[44px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      done
                        ? 'bg-[#14281c] border-[#14281c] text-white'
                        : 'border-[#d5ddd2] text-transparent'
                    }`}
                  >
                    <Check className="w-[22px] h-[22px]" strokeWidth={2.6} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3.5 pb-28 pt-3">
      {/* Fresh Header */}
      <div className="flex items-center gap-3 mb-2">
        <div className="flex-1 min-w-0">
          <div className="text-[12.5px] font-semibold text-[#6b7b70]">
            {formatCroatianHeaderDate(dateKey)}
          </div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.025em] leading-[1.15] text-[#14281c]">
            Njega i fitness
          </h1>
        </div>
        {section === 'koza' && (
          <>
            <button
              type="button"
              onClick={onOpenSkincareScanner}
              className="fresh-icon-btn text-[#14281c] active:scale-95 transition-transform"
              aria-label="Slikaj proizvod"
            >
              <Camera className="w-[21px] h-[21px]" strokeWidth={1.9} />
            </button>
            <button
              type="button"
              onClick={openNewModal}
              className="w-[46px] h-[46px] rounded-full bg-[#14281c] text-white flex items-center justify-center shadow-[0_8px_18px_rgba(20,40,28,0.22)] active:scale-95 transition-transform shrink-0"
              aria-label="Dodaj proizvod ručno"
            >
              <Plus className="w-[22px] h-[22px]" strokeWidth={2.2} />
            </button>
          </>
        )}
      </div>

      {/* Top 4-way Switcher: Koža | Aktivnost | Težina | Tlak */}
      <div className="grid grid-cols-4 bg-[#e9eee4] rounded-full p-1">
        {(
          [
            ['koza', 'Koža'],
            ['aktivnost', 'Aktivnost'],
            ['mjere', 'Težina'],
            ['tlak', 'Tlak'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`py-2.5 px-1.5 rounded-full text-[12.5px] font-extrabold truncate min-w-0 transition-all ${
              section === id
                ? 'bg-white text-[#14281c] shadow-[0_2px_8px_rgba(20,40,28,0.1)]'
                : 'text-[#6b7b70]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section !== 'koza' ? (
        <FitnessPanel
          section={section}
          data={data}
          dateKey={dateKey}
          onUpdateSteps={onUpdateSteps}
          onAddExercise={onAddExercise}
          onDeleteExercise={onDeleteExercise}
          onAddMeasurement={onAddMeasurement}
          onDeleteMeasurement={onDeleteMeasurement}
          onAddBloodPressure={onAddBloodPressure}
          onDeleteBloodPressure={onDeleteBloodPressure}
        />
      ) : (
        <>
          {/* Sub-switcher: Rutina danas | Moja polica */}
          <div className="grid grid-cols-2 bg-white/75 rounded-full p-1 border border-[#14281c]/6">
            <button
              type="button"
              onClick={() => setView('rutina')}
              className={`py-2 px-3 rounded-full text-[12.5px] font-extrabold transition-all ${
                view === 'rutina' ? 'bg-[#d3eba5] text-[#2f6b2a]' : 'text-[#6b7b70]'
              }`}
            >
              Rutina danas
            </button>
            <button
              type="button"
              onClick={() => setView('polica')}
              className={`py-2 px-3 rounded-full text-[12.5px] font-extrabold transition-all ${
                view === 'polica' ? 'bg-[#d3eba5] text-[#2f6b2a]' : 'text-[#6b7b70]'
              }`}
            >
              Moja polica ({activeItems.length})
            </button>
          </div>

      {hasRetinolAcidConflict && view === 'rutina' && (
        <div className="bg-[#fff6dc] rounded-[22px] p-3.5 flex items-start gap-2.5 text-xs text-[#4a2c00]">
          <AlertCircle className="w-5 h-5 text-[#c27a00] shrink-0 mt-0.5" />
          <span>
            <strong>Savjet:</strong> U večernjoj rutini imaš i Retinol i kiseline (AHA/BHA). Bolje ih je koristiti različitim danima.
          </span>
        </div>
      )}

      {view === 'rutina' ? (
        activeItems.length === 0 ? (
          <div className="fresh-card p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#fce8f3] text-[#be185d] flex items-center justify-center">
              <Flower2 className="w-7 h-7" />
            </div>
            <p className="font-extrabold text-[17px] text-[#14281c]">Polica za njegu je prazna</p>
            <p className="text-[13px] font-medium text-[#6b7b70]">
              Uslikaj kremu, serum ili čistač kamerom — AI će ih posložiti u jutarnju i večernju rutinu.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={onOpenSkincareScanner}
                className="fresh-btn-primary h-11 text-[13.5px] font-extrabold flex items-center justify-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                Slikaj proizvod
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
            {renderRoutineCard(
              'jutro',
              'Jutarnja rutina',
              <Sun className="w-5 h-5" strokeWidth={2} />,
              morningItems,
              '#fff0c4',
              '#c27a00'
            )}
            {renderRoutineCard(
              'vecer',
              'Večernja rutina',
              <Moon className="w-5 h-5" strokeWidth={2} />,
              eveningItems,
              '#e3e6ff',
              '#4a4adf'
            )}
          </div>
        )
      ) : (
        /* === SKINCARE SHELF (MOJA POLICA) === */
        <div className="space-y-3">
          {activeItems.length === 0 ? (
            <div className="fresh-card p-8 text-center text-[13.5px] font-semibold text-[#6b7b70]">
              Polica je prazna. Dodaj proizvod kamerom ili ručno.
            </div>
          ) : (
            activeItems.map((item) => {
              const cat = SKINCARE_CATEGORY_ORDER[item.category];
              const isSpf = item.category === 'spf';
              return (
                <div key={item.id} className="fresh-card p-[18px] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-[42px] h-[42px] rounded-[15px] flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isSpf ? '#fff0c4' : '#fce8f3',
                          color: isSpf ? '#c27a00' : '#be185d',
                        }}
                      >
                        {isSpf ? <Sun className="w-5 h-5" /> : <Flower2 className="w-5 h-5" />}
                      </div>
                      <div>
                        <b className="block text-[15.5px] font-extrabold text-[#14281c]">
                          {item.name}
                        </b>
                        <small className="block text-[12.5px] font-semibold text-[#6b7b70]">
                          {cat.label}
                          {item.brand ? ` · ${item.brand}` : ''}
                        </small>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="w-9 h-9 rounded-full bg-[#f4f6f1] flex items-center justify-center text-[#14281c]"
                        aria-label="Uredi"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSkincare(item.id)}
                        className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center"
                        aria-label="Obriši"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                    {item.routine.includes('jutro') && (
                      <span className="px-2.5 py-1 rounded-full bg-[#fff0c4] text-[#8a5200]">
                        ☀ Ujutro
                      </span>
                    )}
                    {item.routine.includes('vecer') && (
                      <span className="px-2.5 py-1 rounded-full bg-[#e3e6ff] text-[#4a4adf]">
                        🌙 Navečer
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-full bg-[#f4f7f0] text-[#6b7b70]">
                      {item.daysOfWeek.length === 0
                        ? 'Svaki dan'
                        : item.daysOfWeek.map((d) => DAY_LABELS[d]).join(', ')}
                    </span>
                    {item.paoMonths && (
                      <span className="px-2.5 py-1 rounded-full bg-[#f4f7f0] text-[#6b7b70]">
                        Rok: {item.paoMonths}M
                      </span>
                    )}
                  </div>

                  {item.keyIngredients.length > 0 && (
                    <div className="bg-[#f4f7f0] rounded-2xl p-3 space-y-1">
                      <p className="text-xs font-bold text-[#2f6b2a]">
                        Sastojci: {item.keyIngredients.join(', ')}
                      </p>
                      {item.ingredientSummaryHr && (
                        <p className="text-xs text-[#6b7b70]">{item.ingredientSummaryHr}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
        </>
      )}

      {/* === ADD / EDIT SKINCARE MODAL === */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#14281c]/50 backdrop-blur-xs flex items-end sm:items-center justify-center">
          <div className="w-full max-w-[480px] max-h-[90vh] bg-[#f4f6f1] rounded-t-[34px] sm:rounded-[34px] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-white px-5 py-4 border-b border-[#14281c]/8 flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#14281c]">
                {editingItem ? 'Uredi proizvod' : 'Novi proizvod za njegu'}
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
                  <label className="text-xs font-bold text-[#6b7b70]">Naziv proizvoda *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="npr. Hidratantna krema, Serum s vitaminom C..."
                    className="w-full mt-1 px-3.5 py-3 rounded-2xl bg-[#f4f6f1] font-bold text-sm outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-bold text-[#6b7b70]">Kategorija</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as SkincareCategory)}
                      className="w-full mt-1 px-3 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-semibold"
                    >
                      {(Object.keys(SKINCARE_CATEGORY_ORDER) as SkincareCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {SKINCARE_CATEGORY_ORDER[cat].emoji} {SKINCARE_CATEGORY_ORDER[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6b7b70]">Rok (mjeseci)</label>
                    <select
                      value={paoMonths}
                      onChange={(e) => setPaoMonths(Number(e.target.value))}
                      className="w-full mt-1 px-3 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm font-semibold"
                    >
                      <option value={6}>6 mjeseci</option>
                      <option value={12}>12 mjeseci</option>
                      <option value={24}>24 mjeseca</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6b7b70] block mb-1.5">Rutina</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['jutro', 'vecer'] as SkincareRoutineSlot[]).map((s) => {
                      const active = routine.includes(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            const next = active ? routine.filter((x) => x !== s) : [...routine, s];
                            setRoutine(next.length ? next : [s]);
                          }}
                          className={`py-2.5 rounded-full text-sm font-bold ${
                            active ? 'bg-[#14281c] text-white' : 'bg-[#f4f6f1] text-[#6b7b70]'
                          }`}
                        >
                          {s === 'jutro' ? '☀ Ujutro' : '🌙 Navečer'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6b7b70] block mb-1.5">
                    Dani u tjednu (ostavi prazno za svaki dan)
                  </label>
                  <div className="grid grid-cols-7 gap-1">
                    {DAY_LABELS.map((lbl, idx) => {
                      const active = daysOfWeek.includes(idx);
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() =>
                            setDaysOfWeek(
                              active ? daysOfWeek.filter((d) => d !== idx) : [...daysOfWeek, idx]
                            )
                          }
                          className={`py-2 rounded-full text-[11px] font-bold ${
                            active ? 'bg-[#3f8a2a] text-white' : 'bg-[#f4f6f1] text-[#6b7b70]'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6b7b70]">
                    Ključni sastojci (odvojeni zarezom)
                  </label>
                  <input
                    type="text"
                    value={ingredientsInput}
                    onChange={(e) => setIngredientsInput(e.target.value)}
                    placeholder="npr. Hijaluronska kiselina, Niacinamid"
                    className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6b7b70]">Za što je dobar?</label>
                  <input
                    type="text"
                    value={summaryHr}
                    onChange={(e) => setSummaryHr(e.target.value)}
                    placeholder="npr. Dubinski hidratizira i umiruje kožu"
                    className="w-full mt-1 px-3.5 py-2.5 rounded-2xl bg-[#f4f6f1] text-sm outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSave}
                className="fresh-btn-primary w-full h-[52px] font-extrabold text-base"
              >
                Spremi proizvod
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
