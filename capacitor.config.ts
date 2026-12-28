import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kmstudio.store',
  appName: 'KM Studio Store',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
