import Constants from 'expo-constants';

const DJANGO_PORT = 8000;

/** The computer running `npx expo start`, which normally runs Django too. */
function developmentServer(): string {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${DJANGO_PORT}`;
}

const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

/** EXPO_PUBLIC_API_URL if set, otherwise found automatically during development. */
export const API_URL = configuredUrl || developmentServer();

/** Built-in demo data instead of the Django server. Only when explicitly switched on. */
export const USE_MOCK_API = process.env.EXPO_PUBLIC_USE_MOCK_API?.trim().toLowerCase() === 'true';
