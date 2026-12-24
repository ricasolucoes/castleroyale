import { readFileSync } from 'node:fs';
import type * as SecureStorageModule from '../src/features/auth/SecureStorage';

const mockStore = new Map<string, string>();
const mockAuthenticate = jest.fn();
const mockIsAvailable = jest.fn(async () => true);
const mockReadItem = jest.fn(async (key: string) => mockStore.get(key) ?? null);

jest.mock('expo-secure-store', () => ({
  isAvailableAsync: () => mockIsAvailable(),
  getItemAsync: (key: string) => mockReadItem(key),
  setItemAsync: async (key: string, value: string) => void mockStore.set(key, value),
  deleteItemAsync: async (key: string) => void mockStore.delete(key),
}));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  authenticateAsync: () => mockAuthenticate(),
}));

describe('authentication storage boundary', () => {
  it('keeps credentials in SecureStore and protects reads with biometrics', () => {
    const source = readFileSync('src/features/auth/SecureStorage.ts', 'utf8');

    expect(source).toContain("from 'expo-secure-store'");
    expect(source).toContain("from 'expo-local-authentication'");
    expect(source).toContain('export async function saveTokens');
    expect(source).toContain('export async function getTokens');
    expect(source).not.toContain('AsyncStorage');
    expect(source).not.toContain('MMKV');
  });
});

describe('the unlock of the stored tokens', () => {
  const TOKENS = { access: 'a1', refresh: 'r1' };
  let storage: typeof SecureStorageModule;

  /** A fresh module is a restarted app. */
  function startApp() {
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    storage = require('../src/features/auth/SecureStorage') as typeof SecureStorageModule;
  }

  beforeEach(async () => {
    mockStore.clear();
    mockAuthenticate.mockReset().mockResolvedValue({ success: true });
    startApp();
    await storage.saveTokens(TOKENS.access, TOKENS.refresh);
    startApp();
  });

  it('reads as no tokens, without asking, only when nothing is stored', async () => {
    mockStore.clear();
    await expect(storage.getTokens()).resolves.toEqual({ access: null, refresh: null });
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('says a refusal is a refusal, and does not ask again at every read', async () => {
    mockAuthenticate.mockResolvedValue({ success: false });

    await expect(storage.getTokens()).rejects.toBeInstanceOf(storage.SessionLockedError);
    await expect(storage.getTokens()).rejects.toBeInstanceOf(storage.SessionLockedError);
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
    expect(mockStore.get('secure_refresh_token')).toBe('r1');
  });

  it('asks again when the player wants to, and then serves every read', async () => {
    mockAuthenticate.mockResolvedValueOnce({ success: false });
    await expect(storage.unlockTokens()).rejects.toBeInstanceOf(storage.SessionLockedError);

    await expect(storage.unlockTokens()).resolves.toEqual(TOKENS);
    await expect(storage.getTokens()).resolves.toEqual(TOKENS);
    expect(mockAuthenticate).toHaveBeenCalledTimes(2);
  });

  it('shares one prompt between simultaneous reads', async () => {
    await expect(Promise.all([storage.getTokens(), storage.getTokens()])).resolves.toEqual([
      TOKENS,
      TOKENS,
    ]);
    expect(mockAuthenticate).toHaveBeenCalledTimes(1);
  });

  it('serves the tokens of a new sign-in after a refusal', async () => {
    mockAuthenticate.mockResolvedValue({ success: false });
    await expect(storage.getTokens()).rejects.toBeInstanceOf(storage.SessionLockedError);

    await storage.saveTokens('a2', 'r2');
    await expect(storage.getTokens()).resolves.toEqual({ access: 'a2', refresh: 'r2' });
  });

  describe('whether there is an account', () => {
    it('is answered without the unlock, also for a session with no recorded kind', async () => {
      expect(mockStore.has('account_kind')).toBe(false);
      expect(storage.knownStoredAccount()).toBeUndefined();
      await expect(storage.hasStoredAccount()).resolves.toBe(true);
      expect(mockAuthenticate).not.toHaveBeenCalled();
    });

    it('is known at once after a refused unlock', async () => {
      mockAuthenticate.mockResolvedValue({ success: false });
      await expect(storage.unlockTokens()).rejects.toBeInstanceOf(storage.SessionLockedError);
      expect(storage.knownStoredAccount()).toBe(true);
    });

    it('is no with nothing stored, after a logout, and on the web', async () => {
      await storage.clearTokens();
      expect(storage.knownStoredAccount()).toBe(false);
      startApp();
      await expect(storage.hasStoredAccount()).resolves.toBe(false);

      startApp();
      mockIsAvailable.mockResolvedValueOnce(false);
      await expect(storage.hasStoredAccount()).resolves.toBe(false);
    });

    it('is no when the marker outlived the tokens, or the login would lead back to itself', async () => {
      mockStore.delete('secure_access_token');
      mockStore.delete('secure_refresh_token');
      await storage.unlockTokens();
      await expect(storage.hasStoredAccount()).resolves.toBe(false);
    });

    it.each([
      ['marker', mockReadItem],
      ['store', mockIsAvailable],
    ])('is yes when the %s cannot be read', async (_what, read) => {
      mockStore.clear();
      (read as jest.Mock).mockRejectedValueOnce(new Error('keystore'));
      await expect(storage.hasStoredAccount()).resolves.toBe(true);
    });
  });
});
