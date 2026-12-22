import * as SecureStore from 'expo-secure-store';

import type { Tokens, User } from '../types';

const KEYS = { access: 'ht_access', refresh: 'ht_refresh', user: 'ht_user' } as const;

// Kept in memory so requests do not hit the keychain every time.
let current: Tokens | null = null;

export const getTokens = () => current;

export async function loadSession(): Promise<User | null> {
  try {
    const [access, refresh, user] = await Promise.all([
      SecureStore.getItemAsync(KEYS.access),
      SecureStore.getItemAsync(KEYS.refresh),
      SecureStore.getItemAsync(KEYS.user),
    ]);
    if (!access || !refresh || !user) return null;
    const parsed = JSON.parse(user) as User;
    current = { access, refresh };
    return parsed;
  } catch {
    return null; // unreadable keychain entry: sign in again
  }
}

export async function saveTokens(tokens: Tokens): Promise<void> {
  current = tokens;
  await Promise.all([
    SecureStore.setItemAsync(KEYS.access, tokens.access),
    SecureStore.setItemAsync(KEYS.refresh, tokens.refresh),
  ]);
}

export async function saveUser(user: User): Promise<void> {
  await SecureStore.setItemAsync(KEYS.user, JSON.stringify(user));
}

export async function clearSession(): Promise<void> {
  current = null;
  await Promise.all(Object.values(KEYS).map((key) => SecureStore.deleteItemAsync(key)));
}
