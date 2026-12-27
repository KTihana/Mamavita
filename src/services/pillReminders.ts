import { registerPlugin } from '@capacitor/core';
import { MamavitaData, PILL_TIME_LABELS } from '../types';
import { isCapacitorNative } from './updates';

interface PillReminderItem {
  slot: 'jutro' | 'podne' | 'vecer' | 'spavanje';
  hour: number;
  minute: number;
  title: string;
  body: string;
}

interface PillReminderPluginInterface {
  requestPermission(): Promise<{ granted: boolean }>;
  scheduleAll(opts: { reminders: PillReminderItem[] }): Promise<{ scheduled: number }>;
  cancelAll(): Promise<void>;
  sendTest(opts: { title: string; body: string }): Promise<void>;
}

const PillReminder = registerPlugin<PillReminderPluginInterface>('PillReminder');

export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isCapacitorNative()) return false;
  try {
    const res = await PillReminder.requestPermission();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function syncNativePillReminders(data: MamavitaData): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    if (!data.settings.notificationsEnabled) {
      await PillReminder.cancelAll();
      return;
    }

    const activePills = data.pills.filter((p) => p.active);
    const reminders: PillReminderItem[] = [];

    (['jutro', 'podne', 'vecer', 'spavanje'] as const).forEach((slot) => {
      const slotPills = activePills.filter((p) => p.times.includes(slot));
      if (slotPills.length === 0) return;

      const timeStr = data.settings.reminderTimes[slot] || PILL_TIME_LABELS[slot].defaultTime;
      const [h, m] = timeStr.split(':').map(Number);
      if (Number.isNaN(h)) return;

      reminders.push({
        slot,
        hour: h,
        minute: Number.isNaN(m) ? 0 : m,
        title: `💊 ${PILL_TIME_LABELS[slot].label} — vrijeme za tablete`,
        body: slotPills.map((p) => `${p.name} (${p.dosage})`).join(', '),
      });
    });

    await PillReminder.scheduleAll({ reminders });
  } catch {
    // ignore if plugin unavailable
  }
}

export async function sendNativeTestNotification(title: string, body: string): Promise<boolean> {
  if (!isCapacitorNative()) return false;
  try {
    await PillReminder.sendTest({ title, body });
    return true;
  } catch {
    return false;
  }
}
