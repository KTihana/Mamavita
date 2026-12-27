import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isCapacitorNative } from './updates';

export interface StepSyncResult {
  available: boolean;
  permissionGranted: boolean;
  steps: number;
  date?: string;
}

interface StepCounterPlugin {
  getStatus(): Promise<StepSyncResult>;
  syncSteps(): Promise<StepSyncResult>;
  addListener(
    eventName: 'stepsUpdated',
    listenerFunc: (data: StepSyncResult) => void
  ): Promise<PluginListenerHandle>;
}

const StepCounter = registerPlugin<StepCounterPlugin>('StepCounter');

export function isNativeStepSyncSupported(): boolean {
  return isCapacitorNative();
}

export async function getPhoneStepStatus(): Promise<StepSyncResult> {
  if (!isNativeStepSyncSupported()) {
    return { available: false, permissionGranted: false, steps: 0 };
  }
  try {
    return await StepCounter.getStatus();
  } catch {
    return { available: false, permissionGranted: false, steps: 0 };
  }
}

export async function syncPhoneSteps(): Promise<StepSyncResult> {
  if (!isNativeStepSyncSupported()) {
    return { available: false, permissionGranted: false, steps: 0 };
  }
  try {
    return await StepCounter.syncSteps();
  } catch {
    return { available: false, permissionGranted: false, steps: 0 };
  }
}

export async function subscribePhoneSteps(
  onUpdate: (result: StepSyncResult) => void
): Promise<(() => void) | null> {
  if (!isNativeStepSyncSupported()) return null;
  try {
    const handle = await StepCounter.addListener('stepsUpdated', onUpdate);
    return () => {
      handle.remove().catch(() => undefined);
    };
  } catch {
    return null;
  }
}
