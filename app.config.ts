import type { ExpoConfig } from 'expo/config';
import { APP_NAME } from './src/config.ts';

const config: ExpoConfig = {
  name: APP_NAME,
  slug: 'dayduel',
  version: '2.2.0',
  scheme: 'dayduel',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  icon: './assets/icon.png',
  android: {
    package: 'com.dayduel.app',
    versionCode: 6,
    softwareKeyboardLayoutMode: 'resize',
    adaptiveIcon: { foregroundImage: './assets/icon.png', backgroundColor: '#071920' },
  },
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-status-bar',
    '@react-native-community/datetimepicker',
    'expo-secure-store',
    'expo-local-authentication',
    ['expo-image-picker', { photosPermission: 'Choose a photo for your DayDuel profile.' }],
    ['expo-notifications', { color: '#FF7955', defaultChannel: 'reminders' }],
  ],
  experiments: { typedRoutes: true },
};
export default config;
