import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  Download,
  RefreshCw,
  Bell,
  Type,
  KeyRound,
  Target,
  Save,
  Upload,
  CheckCircle2,
  Loader2,
  ExternalLink,
  User,
} from 'lucide-react';
import { AppSettings, MamavitaData } from '../types';
import { exportBackupJson } from '../services/storage';
import { CURRENT_VERSION, isCapacitorNative, RemoteVersionInfo } from '../services/updates';
import {
  isNotificationSupported,
  requestNotificationPermission,
  sendLocalNotification,
} from '../services/notifications';
import {
  requestNativeNotificationPermission,
  sendNativeTestNotification,
} from '../services/pillReminders';
import { testGeminiApiKey } from '../services/gemini';

export type UpdateStatus = 'idle' | 'checking' | 'up_to_date' | 'available' | 'installing' | 'error';

interface SettingsTabProps {
  data: MamavitaData;
  updateStatus: UpdateStatus;
  remoteVersion: RemoteVersionInfo | null;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onCheckForUpdates: () => void;
  onInstallUpdate: () => void;
  onImportData: (data: MamavitaData) => void;
}

const Section: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode }> = ({
  title,
  icon,
  children,
}) => (
  <div className="fresh-card p-[18px] space-y-3">
    <div className="flex items-center gap-2.5">
      <div className="w-10 h-10 rounded-[14px] bg-[#e4f2c3] text-[#2f6b2a] flex items-center justify-center">
        {icon}
      </div>
      <h2 className="font-extrabold text-[17px] text-[#14281c]">{title}</h2>
    </div>
    {children}
  </div>
);

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }> = ({
  checked,
  onChange,
  label,
  hint,
}) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-3 text-left"
  >
    <div>
      <p className="font-bold text-sm text-[#030303]">{label}</p>
      {hint && <p className="text-xs text-[#5E645C]">{hint}</p>}
    </div>
    <span
      className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${
        checked ? 'bg-[#5A9A2F]' : 'bg-neutral-300'
      }`}
    >
      <span
        className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${
          checked ? 'left-6' : 'left-1'
        }`}
      />
    </span>
  </button>
);

export const SettingsTab: React.FC<SettingsTabProps> = ({
  data,
  updateStatus,
  remoteVersion,
  onBack,
  onUpdateSettings,
  onCheckForUpdates,
  onInstallUpdate,
  onImportData,
}) => {
  const { settings } = data;
  const [keyDraft, setKeyDraft] = useState(settings.geminiApiKey);
  const [keySaved, setKeySaved] = useState(false);
  const [keyTestMsg, setKeyTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [notifMsg, setNotifMsg] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleToggleNotifications(enable: boolean) {
    setNotifMsg(null);
    if (!enable) {
      onUpdateSettings({ notificationsEnabled: false });
      return;
    }
    if (isCapacitorNative()) {
      const granted = await requestNativeNotificationPermission();
      if (granted) {
        onUpdateSettings({ notificationsEnabled: true });
        await sendNativeTestNotification(
          'Mamavita 🌿',
          'Podsjetnici su uključeni! Javit ću ti i kad je aplikacija zatvorena.'
        );
        setNotifMsg('Pozadinski podsjetnici su uključeni ✓');
      } else {
        setNotifMsg('Dozvola nije odobrena. Uključi obavijesti za Mamavitu u postavkama mobitela.');
      }
      return;
    }
    if (!isNotificationSupported()) {
      setNotifMsg('Ovaj preglednik ne podržava obavijesti. U Android aplikaciji podsjetnici rade u pozadini.');
      return;
    }
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      await sendLocalNotification('Mamavita 🌿', 'Podsjetnici su uključeni! Javit ću ti kad je vrijeme za tablete.');
      setNotifMsg('Podsjetnici su uključeni ✓');
    } else {
      setNotifMsg('Dozvola nije odobrena. Uključi obavijesti za Mamavitu u postavkama mobitela.');
    }
  }

  async function handleSendTestNotification() {
    if (isCapacitorNative()) {
      await sendNativeTestNotification(
        '💊 Probna obavijest',
        'Ovako će izgledati podsjetnik za tablete — radi i kad je aplikacija zatvorena.'
      );
    } else {
      await sendLocalNotification('💊 Probna obavijest', 'Ovako će izgledati podsjetnik za tablete.');
    }
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string) as MamavitaData;
        if (!parsed.settings || !Array.isArray(parsed.meals) || !Array.isArray(parsed.pills)) {
          throw new Error('bad');
        }
        if (window.confirm('Vratiti podatke iz sigurnosne kopije? Trenutni podaci bit će zamijenjeni.')) {
          onImportData(parsed);
          setImportMsg('Podaci su uspješno vraćeni ✓');
        }
      } catch {
        setImportMsg('Datoteka nije ispravna Mamavita sigurnosna kopija.');
      }
    };
    reader.readAsText(file);
  }

  const goalInput = (label: string, key: keyof AppSettings, unit: string, fallback = 0) => (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm font-bold text-[#030303]">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          value={(settings[key] as number | undefined) ?? fallback}
          onChange={(e) => onUpdateSettings({ [key]: Math.max(0, Number(e.target.value) || 0) } as Partial<AppSettings>)}
          className="w-20 text-center py-2 rounded-xl bg-[#F3F3F5] font-extrabold text-sm outline-none"
        />
        <span className="text-xs text-[#5E645C] w-12">{unit}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pb-28">
      <div className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={onBack}
          className="fresh-icon-btn text-[#14281c]"
          aria-label="Natrag"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-[24px] font-extrabold tracking-[-0.025em] text-[#14281c]">Postavke</h1>
      </div>

      {/* === APP UPDATES (most important, first) === */}
      <Section title="Ažuriranje aplikacije" icon={<Download className="w-5 h-5" />}>
        <div className="flex items-center justify-between bg-[#F3F3F5] rounded-2xl p-3">
          <div>
            <p className="text-xs text-[#5E645C] font-semibold">Trenutna verzija</p>
            <p className="font-extrabold text-base">Mamavita v{CURRENT_VERSION}</p>
          </div>
          {updateStatus === 'up_to_date' && (
            <span className="flex items-center gap-1 text-xs font-bold text-[#4A8B2C]">
              <CheckCircle2 className="w-4 h-4" /> Najnovija
            </span>
          )}
        </div>

        {updateStatus === 'available' && remoteVersion && (
          <div className="bg-[#DDEFB5] rounded-2xl p-4 space-y-2">
            <p className="font-extrabold text-sm text-[#2E4D16]">
              🎉 Dostupna je nova verzija v{remoteVersion.version}!
            </p>
            {remoteVersion.notes && remoteVersion.notes.length > 0 && (
              <ul className="text-xs text-[#2E4D16] space-y-1 list-disc pl-4">
                {remoteVersion.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={onInstallUpdate}
              className="w-full mt-1 py-3.5 rounded-xl bg-[#030303] text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              Preuzmi i instaliraj ažuriranje
            </button>
          </div>
        )}

        {updateStatus === 'installing' && (
          <div className="flex items-center gap-2 text-sm font-bold text-[#4A8B2C] justify-center py-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Instaliram, aplikacija će se ponovno pokrenuti...
          </div>
        )}

        {updateStatus === 'error' && (
          <p className="text-xs text-red-700 bg-red-50 rounded-xl p-2.5">
            Nije moguće provjeriti ažuriranja. Provjeri internetsku vezu.
          </p>
        )}

        {updateStatus !== 'available' && updateStatus !== 'installing' && (
          <button
            type="button"
            onClick={onCheckForUpdates}
            disabled={updateStatus === 'checking'}
            className="w-full py-3.5 rounded-xl bg-[#030303] text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
            {updateStatus === 'checking' ? 'Provjeravam...' : 'Provjeri ažuriranja'}
          </button>
        )}
      </Section>

      {/* === NOTIFICATIONS === */}
      <Section title="Podsjetnici za tablete" icon={<Bell className="w-5 h-5" />}>
        <Toggle
          checked={settings.notificationsEnabled}
          onChange={handleToggleNotifications}
          label="Obavijesti za tablete"
          hint="Mobitel te podsjeti kad je vrijeme za tablete"
        />
        <Toggle
          checked={settings.lowStockNotify}
          onChange={(v) => onUpdateSettings({ lowStockNotify: v })}
          label="Upozori kad tablete ponestaju"
          hint="Obavijest kad u kutiji ostane malo komada"
        />
        {notifMsg && <p className="text-xs font-semibold text-[#4A8B2C]">{notifMsg}</p>}

        <div className="grid grid-cols-2 gap-2 pt-1">
          {(
            [
              ['jutro', '🌅 Jutro'],
              ['podne', '☀️ Podne'],
              ['vecer', '🌆 Večer'],
              ['spavanje', '🌙 Spavanje'],
            ] as const
          ).map(([slot, label]) => (
            <label key={slot} className="bg-[#F3F3F5] rounded-2xl p-2.5 flex items-center justify-between gap-1 min-w-0 overflow-hidden">
              <span className="text-xs font-bold truncate min-w-0">{label}</span>
              <input
                type="time"
                value={settings.reminderTimes[slot]}
                onChange={(e) =>
                  onUpdateSettings({
                    reminderTimes: { ...settings.reminderTimes, [slot]: e.target.value },
                  })
                }
                className="bg-white rounded-lg px-1.5 py-1 text-xs font-extrabold outline-none shrink-0"
              />
            </label>
          ))}
        </div>
        {settings.notificationsEnabled && (
          <button
            type="button"
            onClick={handleSendTestNotification}
            className="w-full py-2.5 rounded-xl bg-[#F3F3F5] font-bold text-xs"
          >
            Pošalji probnu obavijest
          </button>
        )}
        <p className="text-[11px] text-[#5E645C]">
          U Android aplikaciji podsjetnici rade automatski u pozadini u zadano vrijeme, čak i kad je aplikacija zatvorena.
        </p>
      </Section>

      {/* === DISPLAY === */}
      <Section title="Prikaz" icon={<Type className="w-5 h-5" />}>
        <Toggle
          checked={settings.largeText}
          onChange={(v) => onUpdateSettings({ largeText: v })}
          label="Veća slova"
          hint="Lakše čitanje teksta i gumba"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold flex items-center gap-1.5">
            <User className="w-4 h-4 text-[#5E645C]" /> Moje ime
          </span>
          <input
            type="text"
            value={settings.momName}
            onChange={(e) => onUpdateSettings({ momName: e.target.value })}
            className="w-36 text-right py-2 px-3 rounded-xl bg-[#F3F3F5] font-bold text-sm outline-none"
          />
        </div>
      </Section>

      {/* === GOALS === */}
      <Section title="Dnevni ciljevi" icon={<Target className="w-5 h-5" />}>
        {goalInput('Kalorije', 'dailyCalorieGoal', 'kcal')}
        {goalInput('Proteini', 'dailyProteinGoal', 'g')}
        {goalInput('Ugljikohidrati', 'dailyCarbsGoal', 'g')}
        {goalInput('Masti', 'dailyFatGoal', 'g')}
        {goalInput('Voda', 'dailyWaterGoal', 'čaša')}
        {goalInput('Koraci', 'dailyStepGoal', 'koraka', 6000)}
      </Section>

      {/* === AI KEY === */}
      <Section title="AI prepoznavanje (Gemini)" icon={<KeyRound className="w-5 h-5" />}>
        <p className="text-xs text-[#5E645C]">
          Za slikanje obroka, tableta i kozmetike potreban je besplatni Google Gemini API ključ. Unosi se samo jednom.
        </p>
        <input
          type="password"
          value={keyDraft}
          onChange={(e) => {
            setKeyDraft(e.target.value);
            setKeySaved(false);
          }}
          placeholder="Zalijepi API ključ ovdje"
          className="w-full px-3.5 py-3 rounded-xl bg-[#F3F3F5] text-sm font-semibold outline-none"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onUpdateSettings({ geminiApiKey: keyDraft.trim() });
              setKeySaved(true);
              setKeyTestMsg(null);
            }}
            className="py-3 rounded-xl bg-[#030303] text-white font-bold text-sm flex items-center justify-center gap-1.5"
          >
            <Save className="w-4 h-4" /> {keySaved ? 'Spremljeno ✓' : 'Spremi ključ'}
          </button>
          <button
            type="button"
            disabled={testingKey}
            onClick={async () => {
              setTestingKey(true);
              setKeyTestMsg(null);
              const trimmed = keyDraft.trim();
              onUpdateSettings({ geminiApiKey: trimmed });
              const res = await testGeminiApiKey(trimmed);
              setKeyTestMsg({ ok: res.ok, text: res.message });
              setTestingKey(false);
            }}
            className="py-3 rounded-xl bg-[#e4f2c3] text-[#2f6b2a] font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {testingKey ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {testingKey ? 'Provjeravam...' : 'Testiraj ključ'}
          </button>
        </div>
        {keyTestMsg && (
          <p className={`text-xs font-bold ${keyTestMsg.ok ? 'text-[#2f6b2a]' : 'text-red-600'}`}>
            {keyTestMsg.text}
          </p>
        )}
        <a
          href="https://aistudio.google.com/app/apikey"
          target="_blank"
          rel="noreferrer"
          className="py-2.5 rounded-xl bg-[#F3F3F5] font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Nabavi besplatni ključ (Google AI Studio)
        </a>
      </Section>

      {/* === BACKUP === */}
      <Section title="Sigurnosna kopija" icon={<Save className="w-5 h-5" />}>
        <p className="text-xs text-[#5E645C]">
          Svi podaci čuvaju se samo na ovom mobitelu. Povremeno spremi kopiju da ih nikad ne izgubiš.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              setImportMsg(null);
              const res = await exportBackupJson(data);
              if (res.saved) {
                setImportMsg('Sigurnosna kopija je spremljena ✓');
              } else if (res.error) {
                setImportMsg(res.error);
              }
            }}
            className="py-3 rounded-xl bg-[#030303] text-white font-bold text-sm flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Spremi kopiju
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="py-3 rounded-xl bg-[#F3F3F5] font-bold text-sm flex items-center justify-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> Vrati kopiju
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImportFile} />
        {importMsg && <p className="text-xs font-semibold text-[#4A8B2C]">{importMsg}</p>}
      </Section>

      <p className="text-center text-[11px] text-[#5E645C] pt-2">Mamavita v{CURRENT_VERSION} · napravljeno s ljubavlju 💚</p>
    </div>
  );
};
