import type * as SecureStorageModule from '../src/features/auth/SecureStorage';

const mockStore = new Map<string, string>();
let mockAvailable = true;
const mockAuthenticate = jest.fn();

jest.mock('expo-secure-store', () => ({
  isAvailableAsync: async () => mockAvailable,
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockStore.set(key, value),
  deleteItemAsync: async (key: string) => void mockStore.delete(key),
}));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  authenticateAsync: () => mockAuthenticate(),
}));

/** A fresh module is a restarted app: only what reached the store is left. */
function startApp(): typeof SecureStorageModule {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../src/features/auth/SecureStorage');
}

describe('account kind marker', () => {
  beforeEach(() => {
    mockStore.clear();
    mockAvailable = true;
    mockAuthenticate.mockReset().mockResolvedValue({ success: true });
  });

  it('survives a token renewal and an app restart, without a biometric prompt', async () => {
    const app = startApp();
    await app.saveTokens('access-1', 'refresh-1');
    await app.saveAccountKind('guest');
    await app.saveTokens('access-2', 'refresh-2');

    expect(await app.getAccountKind()).toBe('guest');
    expect(await startApp().getAccountKind()).toBe('guest');
    expect(mockAuthenticate).not.toHaveBeenCalled();
  });

  it('is replaced when the account is linked', async () => {
    const app = startApp();
    await app.saveAccountKind('guest');
    await app.saveAccountKind('email');

    expect(await app.getAccountKind()).toBe('email');
    expect(await startApp().getAccountKind()).toBe('email');
  });

  it('is erased on logout', async () => {
    const app = startApp();
    await app.saveTokens('access', 'refresh');
    await app.saveAccountKind('email');
    await app.clearTokens();

    expect(await app.getAccountKind()).toBeNull();
    expect(mockStore.size).toBe(0);
  });

  it('is unknown for a session that predates it, or for a value it does not know', async () => {
    const app = startApp();
    await app.saveTokens('access', 'refresh');
    expect(await app.getAccountKind()).toBeNull();

    mockStore.set('account_kind', 'something-else');
    expect(await startApp().getAccountKind()).toBeNull();
  });

  it('stays in memory only where there is no secure store', async () => {
    mockAvailable = false;
    const app = startApp();
    await app.saveAccountKind('guest');

    expect(await app.getAccountKind()).toBe('guest');
    expect(mockStore.size).toBe(0);
    expect(await startApp().getAccountKind()).toBeNull();
  });
});
