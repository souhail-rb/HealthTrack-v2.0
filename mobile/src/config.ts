const url = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
const mock = process.env.EXPO_PUBLIC_USE_MOCK_API?.trim().toLowerCase();

export const API_URL = url || 'http://localhost:8000';

/** Demo data instead of the Django server. On by default until an API URL is configured. */
export const USE_MOCK_API = mock ? mock === 'true' : !url;
