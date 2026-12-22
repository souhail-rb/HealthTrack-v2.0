import axios, { type InternalAxiosRequestConfig } from 'axios';

import { API_URL } from '../config';
import type { Tokens } from '../types';
import { getTokens, saveTokens } from './tokens';

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    _retried?: boolean;
  }
}

const REFRESH_PATH = '/api/auth/refresh/';
const PUBLIC_PATHS = ['/api/auth/login/', '/api/auth/forgot-password/', REFRESH_PATH];

export const client = axios.create({ baseURL: API_URL, timeout: 15000 });

let onSessionExpired: () => void = () => {};
/** AuthContext registers here to sign the user out when the refresh token is rejected. */
export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

const isPublic = (config: InternalAxiosRequestConfig) => PUBLIC_PATHS.includes(config.url ?? '');

client.interceptors.request.use((config) => {
  const tokens = getTokens();
  if (tokens && !isPublic(config)) config.headers.set('Authorization', `Bearer ${tokens.access}`);
  // Lets the server work out "today" and streaks in the patient's own day.
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (timezone) config.headers.set('X-Timezone', timezone);
  return config;
});

let refreshing: Promise<string> | null = null;

async function refreshAccessToken(tokens: Tokens): Promise<string> {
  const { data } = await client.post<{ access: string; refresh?: string }>(REFRESH_PATH, {
    refresh: tokens.refresh,
  });
  // The user may have signed out, or in again, while this was in flight.
  if (getTokens()?.refresh !== tokens.refresh) throw new axios.Cancel('Session changed');
  await saveTokens({ access: data.access, refresh: data.refresh ?? tokens.refresh });
  return data.access;
}

client.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error)) throw error;
  const config = error.config;
  const tokens = getTokens();
  if (error.response?.status !== 401 || !config || config._retried || isPublic(config) || !tokens) {
    throw error;
  }

  config._retried = true;
  // Another request may already have refreshed since this one was sent.
  if (config.headers.get('Authorization') === `Bearer ${tokens.access}`) {
    // Share one refresh between all requests that failed together.
    refreshing ??= refreshAccessToken(tokens).finally(() => {
      refreshing = null;
    });
    try {
      await refreshing;
    } catch (refreshError) {
      // Being offline is not a reason to sign out; a rejected refresh token is.
      if (axios.isAxiosError(refreshError) && refreshError.response?.status === 401) onSessionExpired();
      throw refreshError;
    }
  }
  return client.request(config);
});

/** A message that can be shown to the user, preferring what the API said. */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return `Can't reach the server at ${API_URL}. Check that it is running and that your phone is on the same network.`;
    const message = firstMessage(error.response.data);
    if (message) return message;
    return `The server returned an error (${error.response.status}).`;
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/** DRF errors look like {detail: "..."}, {field: ["..."]} or {field: [{nested: ["..."]}]}. */
function firstMessage(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  if ('detail' in data && typeof data.detail === 'string') return data.detail;
  for (const value of Object.values(data)) {
    const first: unknown = Array.isArray(value) ? value[0] : value;
    if (typeof first === 'string') return first;
    const nested = firstMessage(first); // errors inside a list, e.g. program exercises
    if (nested) return nested;
  }
  return null;
}
