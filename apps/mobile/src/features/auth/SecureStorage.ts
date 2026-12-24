import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';

const ACCESS_TOKEN_KEY = 'secure_access_token';
const REFRESH_TOKEN_KEY = 'secure_refresh_token';
const TOKEN_PRESENCE_KEY = 'secure_tokens_present';
const TOKEN_PRESENCE_VALUE = '1';
const ACCOUNT_KIND_KEY = 'account_kind';

const ACCOUNT_KINDS = ['guest', 'email', 'social'] as const;

/** How the player signs in to this account. */
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

type Tokens = { access: string | null; refresh: string | null };

/** An account is stored, but the player did not pass the device's unlock. Not the same as no tokens. */
export class SessionLockedError extends Error {
  constructor() {
    super('The stored session is locked');
    this.name = 'SessionLockedError';
  }
}

let memoryCache: Tokens | undefined;
let unlocking: Promise<Tokens> | null = null;
let wasUnlockRefused = false;
let accountKindCache: AccountKind | null | undefined;

async function isSecureStoreAvailable(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

async function authenticate(): Promise<boolean> {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const isEnrolled = hasHardware && (await LocalAuthentication.isEnrolledAsync());
  if (!isEnrolled) return true;

  const result = await LocalAuthentication.authenticateAsync();
  return result.success;
}

export async function saveTokens(access: string, refresh: string): Promise<void> {
  if (!(await isSecureStoreAvailable())) {
    // Web has no native SecureStore implementation. Keep the preview usable
    // without persisting credentials outside the device-native stores.
    memoryCache = { access, refresh };
    return;
  }

  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, access);
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refresh);
  // The marker is not a credential; it lets a fresh install skip an unnecessary
  // biometric prompt before there is anything protected to read.
  await SecureStore.setItemAsync(TOKEN_PRESENCE_KEY, TOKEN_PRESENCE_VALUE);
  memoryCache = { access, refresh };
}

async function readTokens(): Promise<Tokens> {
  if (!(await isSecureStoreAvailable())) {
    memoryCache = { access: null, refresh: null };
    return memoryCache;
  }

  const tokenMarker = await SecureStore.getItemAsync(TOKEN_PRESENCE_KEY);
  if (tokenMarker !== TOKEN_PRESENCE_VALUE) {
    memoryCache = { access: null, refresh: null };
    return memoryCache;
  }

  const isAuthenticated = await authenticate();
  wasUnlockRefused = !isAuthenticated;
  if (!isAuthenticated) throw new SessionLockedError();

  const access = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  const refresh = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  memoryCache = { access, refresh };
  return memoryCache;
}

/**
 * Reads the stored tokens, asking for the device's unlock even after a refusal.
 * For when the player opens the app or asks to try again; requests use `getTokens`.
 */
export async function unlockTokens(): Promise<Tokens> {
  if (memoryCache !== undefined) return memoryCache;

  unlocking ??= readTokens().finally(() => {
    unlocking = null;
  });
  return unlocking;
}

/**
 * Throws `SessionLockedError` when the unlock is refused. After that it throws
 * without asking, or every request on screen would bring the prompt back.
 */
export async function getTokens(): Promise<Tokens> {
  if (memoryCache === undefined && unlocking === null && wasUnlockRefused) {
    throw new SessionLockedError();
  }
  return unlockTokens();
}

/**
 * What is already known, without reading the device, about an account stored on
 * it. `undefined` before the first read: ask `hasStoredAccount`.
 */
export function knownStoredAccount(): boolean | undefined {
  // First: tokens the device could no longer read count as none, marker or not.
  if (memoryCache !== undefined) return Boolean(memoryCache.access || memoryCache.refresh);
  return wasUnlockRefused || undefined;
}

/**
 * Whether signing in would replace an account, without asking for the unlock.
 * A failed read counts as one: the player may have a city to lose.
 */
export async function hasStoredAccount(): Promise<boolean> {
  const known = knownStoredAccount();
  if (known !== undefined) return known;

  try {
    // Not `isSecureStoreAvailable`, which reads a failure as "not available".
    if (!(await SecureStore.isAvailableAsync())) return false;
    return (await SecureStore.getItemAsync(TOKEN_PRESENCE_KEY)) === TOKEN_PRESENCE_VALUE;
  } catch {
    return true;
  }
}

export async function clearTokens(): Promise<void> {
  if (await isSecureStoreAvailable()) {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    await SecureStore.deleteItemAsync(TOKEN_PRESENCE_KEY);
    await SecureStore.deleteItemAsync(ACCOUNT_KIND_KEY);
  }
  memoryCache = { access: null, refresh: null };
  accountKindCache = null;
}

/**
 * Remembers how this account signs in, because the API does not report it.
 *
 * A label, not a credential: `saveTokens` leaves it alone so it survives token
 * renewal, and `clearTokens` removes it with the session. On the web it lives
 * in memory only, like the tokens.
 */
export async function saveAccountKind(kind: AccountKind): Promise<void> {
  accountKindCache = kind;
  if (await isSecureStoreAvailable()) {
    await SecureStore.setItemAsync(ACCOUNT_KIND_KEY, kind);
  }
}

/** `null` for a session that started before the kind was recorded. */
export async function getAccountKind(): Promise<AccountKind | null> {
  if (accountKindCache !== undefined) return accountKindCache;

  const stored = (await isSecureStoreAvailable())
    ? await SecureStore.getItemAsync(ACCOUNT_KIND_KEY)
    : null;
  accountKindCache = ACCOUNT_KINDS.find((kind) => kind === stored) ?? null;
  return accountKindCache;
}
