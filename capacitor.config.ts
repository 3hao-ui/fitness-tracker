import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.califit.tracker',
  appName: '热量账本',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
