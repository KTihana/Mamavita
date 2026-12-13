import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'hr.mamavita.app',
  appName: 'Mamavita',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
