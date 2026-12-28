import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kmstudio.store',
  appName: 'KM Studio Store',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [
      'ais-pre-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app',
      'ais-dev-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app',
    ],
  },
  android: {
    backgroundColor: '#161211',
    allowMixedContent: false,
    captureInput: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
