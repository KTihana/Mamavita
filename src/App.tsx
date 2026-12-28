import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  ActiveTab,
  AppSettings,
  BloodPressureEntry,
  BloodSugarEntry,
  BodyMeasurement,
  ExerciseEntry,
  FoodProduct,
  MamavitaData,
  MealEntry,
  MealType,
  PillItem,
  PillLogStatus,
  PillTimeSlot,
  PILL_TIME_LABELS,
  ScannerMode,
  SkincareItem,
  SkincareRoutineSlot,
  TeaItem,
} from './types';
import { getDailyMeta, getTodayKey, loadData, saveData } from './services/storage';
import { isNativeStepSyncSupported, subscribePhoneSteps, syncPhoneSteps } from './services/steps';
import { syncNativePillReminders } from './services/pillReminders';
import { sendLocalNotification } from './services/notifications';
import {
  compareVersions,
  CURRENT_VERSION,
  fetchRemoteVersion,
  isCapacitorNative,
  LATEST_APK_URL,
  RemoteVersionInfo,
} from './services/updates';
import { BottomNav } from './components/BottomNav';
import { HomeTab } from './components/HomeTab';
import { SplashScreen } from './components/SplashScreen';
import type { UpdateStatus } from './components/SettingsTab';

const NutritionTab = lazy(() => import('./components/NutritionTab').then((m) => ({ default: m.NutritionTab })));
const PillsTab = lazy(() => import('./components/PillsTab').then((m) => ({ default: m.PillsTab })));
const SkincareTab = lazy(() => import('./components/SkincareTab').then((m) => ({ default: m.SkincareTab })));
const OverviewTab = lazy(() => import('./components/OverviewTab').then((m) => ({ default: m.OverviewTab })));
const SettingsTab = lazy(() => import('./components/SettingsTab').then((m) => ({ default: m.SettingsTab })));
const ScannerModal = lazy(() => import('./components/ScannerModal').then((m) => ({ default: m.ScannerModal })));

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const NOTIFIED_KEY = 'mamavita_notified_v1';

function loadNotified(): Record<string, true> {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '{}') as Record<string, true>;
    // keep only today's entries
    const today = getTodayKey();
    return Object.fromEntries(Object.entries(raw).filter(([k]) => k.startsWith(today))) as Record<string, true>;
  } catch {
    return {};
  }
}

export default function App() {
  const [data, setData] = useState<MamavitaData>(() => loadData());
  const [showSplash, setShowSplash] = useState(true);
  const [tab, setTab] = useState<ActiveTab>('danas');
  const [dateKey, setDateKey] = useState<string>(getTodayKey());
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<ScannerMode>('meal');
  const [scannerMealType, setScannerMealType] = useState<MealType | undefined>(undefined);

  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle');
  const [remoteVersion, setRemoteVersion] = useState<RemoteVersionInfo | null>(null);
  const [undoToast, setUndoToast] = useState<{ label: string; restore: () => void } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | undefined>(undefined);

  const showUndo = useCallback((label: string, restore: () => void) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast({ label, restore });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 2000);
  }, []);

  const triggerUndo = () => {
    if (!undoToast) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const fn = undoToast.restore;
    setUndoToast(null);
    fn();
  };

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: !isCapacitorNative(),
    onRegisteredSW(_url, reg) {
      if (isCapacitorNative()) {
        reg?.unregister().catch(() => undefined);
        return;
      }
      swRegRef.current = reg;
    },
  });

  // ---------- Persistence ----------
  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', data.settings.largeText);
  }, [data.settings.largeText]);

  // Keep "today" fresh if app stays open past midnight
  useEffect(() => {
    const id = setInterval(() => {
      const today = getTodayKey();
      setDateKey((prev) => (prev < today && tab === 'danas' ? today : prev));
    }, 60_000);
    return () => clearInterval(id);
  }, [tab]);

  // Automatic phone step counter sync (Android hardware pedometer)
  useEffect(() => {
    if (!isNativeStepSyncSupported()) return;

    const applySteps = (steps: number, date?: string) => {
      if (steps <= 0) return;
      const key = date || getTodayKey();
      setData((d) => {
        const cur = getDailyMeta(d, key);
        if ((cur.steps || 0) === steps) return d;
        return {
          ...d,
          dailyMeta: { ...d.dailyMeta, [key]: { ...cur, steps } },
        };
      });
    };

    const doSync = () => {
      syncPhoneSteps().then((res) => {
        if (res.available && res.permissionGranted) {
          applySteps(res.steps, res.date);
        }
      });
    };

    doSync();

    let unsub: (() => void) | null = null;
    subscribePhoneSteps((res) => {
      if (res.available && res.permissionGranted) {
        applySteps(res.steps, res.date);
      }
    }).then((fn) => {
      unsub = fn;
    });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') doSync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      unsub?.();
    };
  }, []);

  const update = useCallback((fn: (d: MamavitaData) => MamavitaData) => setData((d) => fn(d)), []);

  // ---------- Settings ----------
  const updateSettings = (patch: Partial<AppSettings>) =>
    update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));

  // ---------- Nutrition ----------
  const addMeal = (meal: Omit<MealEntry, 'id' | 'createdAt'>, saveProduct?: FoodProduct) =>
    update((d) => {
      let customProducts = d.customProducts;
      if (
        saveProduct &&
        saveProduct.source !== 'croatian_db' &&
        !customProducts.some(
          (p) => p.id === saveProduct.id || (saveProduct.barcode && p.barcode === saveProduct.barcode)
        )
      ) {
        customProducts = [{ ...saveProduct, category: 'Moji proizvodi' }, ...customProducts];
      }
      return {
        ...d,
        customProducts,
        meals: [...d.meals, { ...meal, id: uid(), createdAt: Date.now() }],
      };
    });

  const updateMeal = (updated: MealEntry) =>
    update((d) => ({
      ...d,
      meals: d.meals.map((m) => (m.id === updated.id ? updated : m)),
    }));

  const deleteMeal = (id: string) => {
    const removed = dataRef.current.meals.find((m) => m.id === id);
    if (!removed) return;
    update((d) => {
      let dailyMeta = d.dailyMeta;
      if (removed.id.startsWith('brazil-nut-')) {
        const key = removed.date;
        dailyMeta = {
          ...d.dailyMeta,
          [key]: { ...getDailyMeta(d, key), brazilNutDone: false },
        };
      }
      return { ...d, dailyMeta, meals: d.meals.filter((m) => m.id !== id) };
    });
    showUndo(`Obrisano: ${removed.name}`, () =>
      update((d) => {
        let dailyMeta = d.dailyMeta;
        if (removed.id.startsWith('brazil-nut-')) {
          const key = removed.date;
          dailyMeta = {
            ...d.dailyMeta,
            [key]: { ...getDailyMeta(d, key), brazilNutDone: true },
          };
        }
        if (d.meals.some((m) => m.id === removed.id)) return d;
        return { ...d, dailyMeta, meals: [...d.meals, removed] };
      })
    );
  };

  const patchMeta = (key: string, patch: Partial<ReturnType<typeof getDailyMeta>>) =>
    update((d) => ({
      ...d,
      dailyMeta: { ...d.dailyMeta, [key]: { ...getDailyMeta(d, key), ...patch } },
    }));

  const changeWater = (delta: number) => {
    const meta = getDailyMeta(data, dateKey);
    patchMeta(dateKey, { waterGlasses: Math.max(0, Math.min(20, meta.waterGlasses + delta)) });
  };

  const toggleBrazilNutForDate = (key: string) =>
    update((d) => {
      const meta = getDailyMeta(d, key);
      const nextDone = !meta.brazilNutDone;
      const nutMealId = `brazil-nut-${key}`;
      let meals = d.meals.filter((m) => m.id !== nutMealId);
      if (nextDone) {
        meals = [
          ...meals,
          {
            id: nutMealId,
            date: key,
            mealType: 'meduobrok',
            name: 'Brazilski orah (1 kom)',
            grams: 5,
            calories: 33,
            protein: 0.7,
            carbs: 0.6,
            fat: 3.4,
            fiber: 0.4,
            micros: {
              selenium: 95.9,
              magnesium: 18.8,
              vitaminE: 0.3,
              zinc: 0.2,
              calcium: 8,
              potassium: 33,
            },
            ingredientsText: '1 brazilski orah (5 g) — prirodni izvor selena',
            createdAt: Date.now(),
          },
        ];
      }
      return {
        ...d,
        meals,
        dailyMeta: { ...d.dailyMeta, [key]: { ...meta, brazilNutDone: nextDone } },
      };
    });

  const toggleBrazilNut = () => toggleBrazilNutForDate(dateKey);

  // ---------- Teas ----------
  const addTea = (tea: Omit<TeaItem, 'id' | 'createdAt'>) =>
    update((d) => ({ ...d, teas: [...d.teas, { ...tea, id: uid(), createdAt: Date.now() }] }));

  const deleteTea = (teaId: string) => {
    const removed = (dataRef.current.teas || []).find((t) => t.id === teaId);
    if (!removed) return;
    update((d) => ({ ...d, teas: d.teas.filter((t) => t.id !== teaId) }));
    showUndo(`Uklonjen čaj: ${removed.name}`, () =>
      update((d) => (d.teas.some((t) => t.id === removed.id) ? d : { ...d, teas: [...d.teas, removed] }))
    );
  };

  const drinkTeaForDate = (key: string, tea: TeaItem) =>
    addMeal({
      date: key,
      mealType: 'meduobrok',
      name: `Čaj: ${tea.name}`,
      grams: 250,
      calories: 2,
      protein: 0,
      carbs: 0.4,
      fat: 0,
      fiber: 0,
      micros: tea.micros,
      ingredientsText: `1 šalica (250 ml) · ${tea.suggestionReason}`,
    });

  // ---------- Pills ----------
  const addPill = (pill: Omit<PillItem, 'id' | 'createdAt'>) =>
    update((d) => ({ ...d, pills: [...d.pills, { ...pill, id: uid(), createdAt: Date.now() }] }));

  const updatePill = (pill: PillItem) =>
    update((d) => ({ ...d, pills: d.pills.map((p) => (p.id === pill.id ? pill : p)) }));

  const deletePill = (id: string) => {
    if (!window.confirm('Obrisati ovu tabletu iz ormarića?')) return;
    update((d) => ({ ...d, pills: d.pills.filter((p) => p.id !== id) }));
  };

  const togglePillStatus = (pillId: string, slot: PillTimeSlot, status: PillLogStatus) =>
    update((d) => {
      const key = `${pillId}__${slot}`;
      const dayLogs = { ...(d.pillLogs[dateKey] || {}) };
      const prev = dayLogs[key];
      const pill = d.pills.find((p) => p.id === pillId);
      if (!pill) return d;

      let countDelta = 0;
      if (prev === status) {
        // tapping the same button again undoes it
        delete dayLogs[key];
        if (status === 'taken') countDelta = pill.pillsPerDose;
      } else {
        dayLogs[key] = status;
        if (status === 'taken') countDelta = -pill.pillsPerDose;
        if (prev === 'taken') countDelta = pill.pillsPerDose; // switched taken -> skipped
      }

      return {
        ...d,
        pillLogs: { ...d.pillLogs, [dateKey]: dayLogs },
        pills: d.pills.map((p) =>
          p.id === pillId ? { ...p, remainingCount: Math.max(0, p.remainingCount + countDelta) } : p
        ),
      };
    });

  // ---------- Skincare ----------
  const addSkincare = (item: Omit<SkincareItem, 'id' | 'createdAt'>) =>
    update((d) => ({ ...d, skincare: [...d.skincare, { ...item, id: uid(), createdAt: Date.now() }] }));

  const updateSkincare = (item: SkincareItem) =>
    update((d) => ({ ...d, skincare: d.skincare.map((s) => (s.id === item.id ? item : s)) }));

  const deleteSkincare = (id: string) => {
    if (!window.confirm('Ukloniti ovaj proizvod s police?')) return;
    update((d) => ({ ...d, skincare: d.skincare.filter((s) => s.id !== id) }));
  };

  const toggleSkincareStep = (itemId: string, slot: SkincareRoutineSlot) =>
    update((d) => {
      const key = `${itemId}__${slot}`;
      const dayLogs = { ...(d.skincareLogs[dateKey] || {}) };
      if (dayLogs[key]) delete dayLogs[key];
      else dayLogs[key] = true;
      return { ...d, skincareLogs: { ...d.skincareLogs, [dateKey]: dayLogs } };
    });

  // ---------- Fitness & Body Measurements ----------
  const addExercise = (ex: Omit<ExerciseEntry, 'id' | 'createdAt'>) =>
    update((d) => ({ ...d, exercises: [...d.exercises, { ...ex, id: uid(), createdAt: Date.now() }] }));

  const deleteExercise = (id: string) => {
    const removed = dataRef.current.exercises.find((e) => e.id === id);
    if (!removed) return;
    update((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== id) }));
    showUndo(`Obrisano: ${removed.name}`, () =>
      update((d) =>
        d.exercises.some((e) => e.id === removed.id) ? d : { ...d, exercises: [...d.exercises, removed] }
      )
    );
  };

  const addMeasurement = (m: Omit<BodyMeasurement, 'id' | 'createdAt'>) =>
    update((d) => ({
      ...d,
      measurements: [...d.measurements, { ...m, id: uid(), createdAt: Date.now() }],
    }));

  const deleteMeasurement = (id: string) => {
    const removed = dataRef.current.measurements.find((m) => m.id === id);
    if (!removed) return;
    update((d) => ({ ...d, measurements: d.measurements.filter((m) => m.id !== id) }));
    showUndo('Obrisano mjerenje težine', () =>
      update((d) =>
        d.measurements.some((m) => m.id === removed.id) ? d : { ...d, measurements: [...d.measurements, removed] }
      )
    );
  };

  const addBloodPressure = (bp: Omit<BloodPressureEntry, 'id' | 'createdAt'>) =>
    update((d) => ({
      ...d,
      bloodPressure: [...(d.bloodPressure || []), { ...bp, id: uid(), createdAt: Date.now() }],
    }));

  const deleteBloodPressure = (id: string) => {
    const removed = (dataRef.current.bloodPressure || []).find((b) => b.id === id);
    if (!removed) return;
    update((d) => ({
      ...d,
      bloodPressure: (d.bloodPressure || []).filter((b) => b.id !== id),
    }));
    showUndo(`Obrisan tlak ${removed.systolic}/${removed.diastolic}`, () =>
      update((d) =>
        (d.bloodPressure || []).some((b) => b.id === removed.id)
          ? d
          : { ...d, bloodPressure: [...(d.bloodPressure || []), removed] }
      )
    );
  };

  const addBloodSugar = (bs: Omit<BloodSugarEntry, 'id' | 'createdAt'>) =>
    update((d) => ({
      ...d,
      bloodSugar: [...(d.bloodSugar || []), { ...bs, id: uid(), createdAt: Date.now() }],
    }));

  const deleteBloodSugar = (id: string) => {
    const removed = (dataRef.current.bloodSugar || []).find((b) => b.id === id);
    if (!removed) return;
    update((d) => ({
      ...d,
      bloodSugar: (d.bloodSugar || []).filter((b) => b.id !== id),
    }));
    showUndo(`Obrisan šećer ${removed.mmolL} mmol/L`, () =>
      update((d) =>
        (d.bloodSugar || []).some((b) => b.id === removed.id)
          ? d
          : { ...d, bloodSugar: [...(d.bloodSugar || []), removed] }
      )
    );
  };

  // Sync native Android background pill alarms whenever pills or reminder settings change
  useEffect(() => {
    syncNativePillReminders(data);
  }, [data.settings.notificationsEnabled, data.settings.reminderTimes, data.pills]);

  // ---------- Pill reminders (checked every 30s while the app is open / in background) ----------
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    if (!data.settings.notificationsEnabled) return;

    const check = () => {
      const d = dataRef.current;
      const today = getTodayKey();
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const notified = loadNotified();
      const logs = d.pillLogs[today] || {};
      const activePills = d.pills.filter((p) => p.active);

      (['jutro', 'podne', 'vecer', 'spavanje'] as const).forEach((slot) => {
        const [h, m] = (d.settings.reminderTimes[slot] || '').split(':').map(Number);
        if (Number.isNaN(h)) return;
        const slotMin = h * 60 + (m || 0);
        // fire at the set time, or catch up within 90 minutes if the phone was asleep
        if (nowMin < slotMin || nowMin > slotMin + 90) return;
        const nkey = `${today}__slot__${slot}`;
        if (notified[nkey]) return;

        const pending = activePills.filter((p) => p.times.includes(slot) && !logs[`${p.id}__${slot}`]);
        if (pending.length === 0) return;

        sendLocalNotification(
          `💊 ${PILL_TIME_LABELS[slot].label} — vrijeme za tablete`,
          pending.map((p) => `${p.name} (${p.dosage})`).join(', '),
          `mamavita-${slot}`
        );
        notified[nkey] = true;
      });

      if (d.settings.lowStockNotify) {
        activePills
          .filter((p) => p.remainingCount <= p.lowStockThreshold)
          .forEach((p) => {
            const nkey = `${today}__low__${p.id}`;
            if (notified[nkey] || now.getHours() < 9) return;
            sendLocalNotification(
              '⚠️ Tablete pri kraju',
              `${p.name}: ostalo još ${p.remainingCount} kom. Vrijeme je za novu kutiju.`,
              `mamavita-low-${p.id}`
            );
            notified[nkey] = true;
          });
      }

      localStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified));
    };

    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [data.settings.notificationsEnabled]);

  // ---------- In-app updates ----------
  const checkForUpdates = useCallback(async () => {
    setUpdateStatus('checking');
    try {
      await swRegRef.current?.update().catch(() => undefined);
      const remote = await fetchRemoteVersion();
      if (!remote) {
        setUpdateStatus('error');
        return;
      }
      setRemoteVersion(remote);
      setUpdateStatus(compareVersions(remote.version, CURRENT_VERSION) > 0 ? 'available' : 'up_to_date');
    } catch {
      setUpdateStatus('error');
    }
  }, []);

  // silent check on startup
  useEffect(() => {
    const t = setTimeout(() => {
      fetchRemoteVersion().then((remote) => {
        if (remote && compareVersions(remote.version, CURRENT_VERSION) > 0) {
          setRemoteVersion(remote);
          setUpdateStatus('available');
        }
      });
    }, 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (needRefresh && updateStatus !== 'installing') setUpdateStatus('available');
  }, [needRefresh, updateStatus]);

  const installUpdate = useCallback(async () => {
    setUpdateStatus('installing');
    // Inside the Android APK, download the latest APK directly from GitHub Releases
    if (isCapacitorNative()) {
      const apkUrl = remoteVersion?.apkUrl || LATEST_APK_URL;
      window.open(apkUrl, '_system');
      setTimeout(() => setUpdateStatus('available'), 2000);
      return;
    }
    try {
      if (needRefresh) {
        await updateServiceWorker(true);
        return;
      }
      const reg = swRegRef.current;
      if (reg) {
        await reg.update().catch(() => undefined);
        const waiting = reg.waiting || reg.installing;
        if (waiting) {
          navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
            once: true,
          });
          waiting.postMessage({ type: 'SKIP_WAITING' });
          setTimeout(() => window.location.reload(), 4000);
          return;
        }
      }
      // fallback: clear cached files and reload from server
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  }, [needRefresh, updateServiceWorker, remoteVersion]);

  // ---------- Navigation ----------
  const openScanner = (mode: ScannerMode, mealType?: MealType) => {
    setScannerMode(mode);
    setScannerMealType(mealType);
    setScannerOpen(true);
  };

  const navigate = (t: ActiveTab) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  const lowStockCount = data.pills.filter((p) => p.active && p.remainingCount <= p.lowStockThreshold).length;

  return (
    <div className="min-h-screen flex justify-center">
      {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}
      <main className="w-full max-w-[480px] min-w-0 overflow-x-clip px-4 pt-[max(12px,env(safe-area-inset-top))]">
        {tab === 'danas' && (
          <HomeTab
            data={data}
            dateKey={dateKey}
            onChangeDate={setDateKey}
            updateAvailable={updateStatus === 'available'}
            onNavigate={navigate}
            onOpenScanner={openScanner}
            onToggleBrazilNut={() => toggleBrazilNutForDate(dateKey)}
            onChangeWater={(delta) => {
              const meta = getDailyMeta(data, dateKey);
              patchMeta(dateKey, { waterGlasses: Math.max(0, Math.min(20, meta.waterGlasses + delta)) });
            }}
            onTogglePillStatus={togglePillStatus}
            onReorderCards={(newOrder) => updateSettings({ homeCardOrder: newOrder })}
            onUpdateJournal={(text) => patchMeta(dateKey, { journalText: text })}
            onUpdateMood={(mood) => patchMeta(dateKey, { mood })}
            onAddMeal={addMeal}
            onAddTea={addTea}
            onDeleteTea={deleteTea}
            onDrinkTea={(tea) => drinkTeaForDate(dateKey, tea)}
          />
        )}
        <Suspense fallback={null}>
          {tab === 'prehrana' && (
            <NutritionTab
              data={data}
              dateKey={dateKey}
              onChangeDate={setDateKey}
              onOpenScanner={openScanner}
              onAddMeal={addMeal}
              onUpdateMeal={updateMeal}
              onDeleteMeal={deleteMeal}
              onChangeWater={changeWater}
              onToggleBrazilNut={toggleBrazilNut}
              onSetBrazilNutCount={(n) => patchMeta(dateKey, { brazilNutCount: n })}
              onReorderCards={(newOrder) => updateSettings({ nutritionCardOrder: newOrder })}
              onAddTea={addTea}
              onDeleteTea={deleteTea}
              onDrinkTea={(tea) => drinkTeaForDate(dateKey, tea)}
              onGoToSettings={() => navigate('postavke')}
            />
          )}
          {tab === 'tablete' && (
            <PillsTab
              data={data}
              dateKey={dateKey}
              onChangeDate={setDateKey}
              onOpenPillScanner={() => openScanner('pill')}
              onTogglePillStatus={togglePillStatus}
              onAddPill={addPill}
              onUpdatePill={updatePill}
              onDeletePill={deletePill}
              onGoToSettings={() => navigate('postavke')}
            />
          )}
          {tab === 'njega' && (
            <SkincareTab
              data={data}
              dateKey={dateKey}
              onOpenSkincareScanner={() => openScanner('skincare')}
              onToggleSkincareStep={toggleSkincareStep}
              onAddSkincare={addSkincare}
              onUpdateSkincare={updateSkincare}
              onDeleteSkincare={deleteSkincare}
              onUpdateSteps={(steps) => patchMeta(dateKey, { steps })}
              onAddExercise={addExercise}
              onDeleteExercise={deleteExercise}
              onAddMeasurement={addMeasurement}
              onDeleteMeasurement={deleteMeasurement}
              onAddBloodPressure={addBloodPressure}
              onDeleteBloodPressure={deleteBloodPressure}
              onAddBloodSugar={addBloodSugar}
              onDeleteBloodSugar={deleteBloodSugar}
            />
          )}
          {tab === 'pregled' && (
            <OverviewTab
              data={data}
              onBack={() => navigate('danas')}
              onNavigate={navigate}
            />
          )}
          {tab === 'postavke' && (
            <SettingsTab
              data={data}
              updateStatus={updateStatus}
              remoteVersion={remoteVersion}
              onBack={() => navigate('danas')}
              onUpdateSettings={updateSettings}
              onCheckForUpdates={checkForUpdates}
              onInstallUpdate={installUpdate}
              onImportData={(imported) => setData({ ...loadData(), ...imported })}
            />
          )}
        </Suspense>
      </main>

      {/* 2-second Undo Toast */}
      {undoToast && (
        <div className="fixed bottom-[86px] inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-[440px] bg-[#14281c] text-white rounded-full px-4 py-2.5 shadow-[0_10px_28px_rgba(20,40,28,0.35)] flex items-center justify-between gap-3">
            <span className="text-xs font-bold truncate">{undoToast.label}</span>
            <button
              type="button"
              onClick={triggerUndo}
              className="px-3.5 py-1.5 rounded-full bg-[#8cca47] text-[#14281c] text-xs font-extrabold shrink-0 active:scale-95 transition-transform"
            >
              Poništi
            </button>
          </div>
        </div>
      )}

      <BottomNav
        activeTab={tab}
        onSelectTab={(t) => {
          navigate(t);
        }}
        onOpenScanner={() => openScanner(tab === 'tablete' ? 'pill' : tab === 'njega' ? 'skincare' : 'meal')}
        lowStockCount={lowStockCount}
      />

      {scannerOpen && (
        <Suspense fallback={null}>
          <ScannerModal
            isOpen={scannerOpen}
            initialMode={scannerMode}
            initialMealType={scannerMealType}
            dateKey={dateKey}
            apiKey={data.settings.geminiApiKey}
            customProducts={data.customProducts}
            onClose={() => setScannerOpen(false)}
            onGoToSettings={() => navigate('postavke')}
            onAddMeal={addMeal}
            onAddPill={addPill}
            onAddSkincare={addSkincare}
          />
        </Suspense>
      )}
    </div>
  );
}
