import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.equalify.app',
  appName: 'Equalify',
  webDir: 'dist',
  backgroundColor: '#F5F7F9',
  android: {
    backgroundColor: '#F5F7F9',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#101C2C',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
