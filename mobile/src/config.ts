import Constants from 'expo-constants';

/** The Expo server the app was loaded from; metro.config.js forwards /api/ to Django. */
const expoServer = `http://${Constants.expoConfig?.hostUri ?? 'localhost:8081'}`;

const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

/** EXPO_PUBLIC_API_URL if set, otherwise Django on the computer running Expo. */
export const API_URL = configuredUrl || expoServer;

/** Built-in demo data instead of the Django server. Only when explicitly switched on. */
export const USE_MOCK_API = process.env.EXPO_PUBLIC_USE_MOCK_API?.trim().toLowerCase() === 'true';
