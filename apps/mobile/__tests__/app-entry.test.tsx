import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { palette } from '@castleroyale/tooling/design-tokens';

// The real client and the real storage run here: the entry depends on when they drop the tokens.
const mockStore = new Map<string, string>();
const mockReadItem = jest.fn(async (key: string) => mockStore.get(key) ?? null);
const mockUnlock = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-secure-store', () => ({
  isAvailableAsync: async () => true,
  getItemAsync: (key: string) => mockReadItem(key),
  setItemAsync: async (key: string, value: string) => void mockStore.set(key, value),
  deleteItemAsync: async (key: string) => void mockStore.delete(key),
}));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  authenticateAsync: () => mockUnlock(),
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    Redirect: ({ href }: { href: string }) => <Text>{`-> ${href}`}</Text>,
    router: { replace: (href: string) => mockReplace(href) },
  };
});
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const WORKING = 'Abrindo os portões...';
const RETRY = 'Tentar novamente';
const UNLOCK = 'Desbloquear';
const TO_LOGIN = '-> /auth/login';
const TO_CITY = '-> /(tabs)/city';

const realFetch = global.fetch;
const fetchMock = jest.fn();

const answer = (status: number, body: unknown) => ({
  ok: status < 400,
  status,
  json: async () => body,
});
const worlds = (hasPlayer: boolean) => answer(200, { data: { worlds: [{ has_player: hasPlayer }] } });
const refusal = (status: number, code: string) =>
  answer(status, { error: { code, message: 'x', retryable: false } });

function storeSession(kind: string | null = 'guest') {
  mockStore.set('secure_access_token', 'access');
  mockStore.set('secure_refresh_token', 'refresh');
  mockStore.set('secure_tokens_present', '1');
  if (kind) mockStore.set('account_kind', kind);
}

/** Storage remembers tokens in a module variable; each opening is a new process. */
function openApp() {
  let Entry!: React.ComponentType;
  jest.isolateModules(() => {
    jest.doMock('react', () => React);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Entry = (require('../app/index') as { default: React.ComponentType }).default;
  });
  render(<Entry />);
}

const settle = (ms = 0) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
  mockStore.clear();
  mockReplace.mockReset();
  mockReadItem.mockClear();
  mockUnlock.mockReset().mockResolvedValue({ success: true });
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
});

describe('where the app opens', () => {
  it('goes to the login without asking the server when no account is stored', async () => {
    openApp();
    await settle();

    expect(screen.getByText(TO_LOGIN)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [true, TO_CITY],
    [false, '-> /onboarding'],
  ])('with a session and has_player %s: %s', async (hasPlayer, destination) => {
    storeSession();
    fetchMock.mockResolvedValue(worlds(hasPlayer));
    openApp();
    await settle();

    expect(screen.getByText(destination)).toBeTruthy();
  });

  it('goes to the login when the server refuses the session', async () => {
    storeSession();
    fetchMock.mockResolvedValue(refusal(401, 'UNAUTHENTICATED'));
    openApp();
    await settle();

    expect(screen.getByText(TO_LOGIN)).toBeTruthy();
    expect(mockStore.size).toBe(0);
  });
});

describe('a failure that says nothing about the session', () => {
  it.each([
    ['no answer', () => Promise.reject(new TypeError('Network request failed')), 'Não foi possível conectar'],
    ['a gateway page', async () => answer(502, null), 'Não foi possível carregar'],
    ['a server error', async () => refusal(500, 'SERVER_ERROR'), 'Não foi possível carregar'],
  ])('%s keeps the account and offers a retry', async (_name, respond, title) => {
    storeSession();
    fetchMock.mockImplementation(respond);
    openApp();
    await settle();

    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText(RETRY)).toBeTruthy();
    expect(screen.queryByText(TO_LOGIN)).toBeNull();
    expect(mockStore.get('secure_refresh_token')).toBe('refresh');
  });

  it('keeps the account when only the renewal got no answer', async () => {
    storeSession();
    fetchMock
      .mockResolvedValueOnce(refusal(401, 'UNAUTHENTICATED'))
      .mockRejectedValueOnce(new TypeError('Network request failed'));
    openApp();
    await settle();

    expect(screen.getByText(RETRY)).toBeTruthy();
    expect(mockStore.get('secure_refresh_token')).toBe('refresh');
  });

  it('shows that it is trying again, and reaches the city', async () => {
    storeSession();
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    openApp();
    await settle();

    let respond!: (value: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (respond = resolve)));
    fireEvent.press(screen.getByText(RETRY));
    expect(screen.getByText(WORKING)).toBeTruthy();
    expect(screen.queryByText(RETRY)).toBeNull();

    respond(worlds(true));
    await settle();
    expect(screen.getByText(TO_CITY)).toBeTruthy();
  });
});

it('says it is working only when the answer takes a while', async () => {
  storeSession();
  fetchMock.mockReturnValue(new Promise(() => undefined));
  openApp();
  await settle(400);
  expect(screen.queryByText(WORKING)).toBeNull();

  await settle(200);
  expect(screen.getByText(WORKING)).toBeTruthy();
});

describe('the stored account', () => {
  it('can be read again after the device fails to read it', async () => {
    storeSession();
    mockReadItem.mockRejectedValueOnce(new Error('keystore'));
    fetchMock.mockResolvedValue(worlds(true));
    openApp();
    await settle();
    expect(screen.getByText('Não foi possível ler a conta guardada neste aparelho.')).toBeTruthy();

    fireEvent.press(screen.getByText(RETRY));
    await settle();
    expect(screen.getByText(TO_CITY)).toBeTruthy();
  });

  it.each(['guest', null])('is not mistaken for a missing one when the unlock is refused (kind %s)', async (kind) => {
    storeSession(kind);
    mockUnlock.mockResolvedValue({ success: false });
    openApp();
    await settle();

    expect(screen.getByText('Confirme sua identidade para acessar a sessão.')).toBeTruthy();
    expect(screen.getByText(/substitui a que está guardada neste aparelho/)).toBeTruthy();
    expect(screen.queryByText(TO_LOGIN)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockStore.get('secure_refresh_token')).toBe('refresh');

    fireEvent.press(screen.getByText('Voltar para o login'));
    expect(mockReplace).toHaveBeenCalledWith('/auth/login');
    expect(mockStore.get('secure_refresh_token')).toBe('refresh');
  });

  it('asks for the unlock again as many times as the player wants, and opens', async () => {
    storeSession();
    mockUnlock.mockResolvedValue({ success: false });
    fetchMock.mockResolvedValue(worlds(true));
    openApp();
    await settle();

    fireEvent.press(screen.getByText(UNLOCK));
    await settle();
    expect(mockUnlock).toHaveBeenCalledTimes(2);

    let answerUnlock!: (value: unknown) => void;
    mockUnlock.mockReturnValueOnce(new Promise((resolve) => (answerUnlock = resolve)));
    fireEvent.press(screen.getByText(UNLOCK));
    expect(screen.getByText(WORKING)).toBeTruthy();
    expect(screen.queryByText(UNLOCK)).toBeNull();

    await settle();
    answerUnlock({ success: true });
    await settle();
    expect(screen.getByText(TO_CITY)).toBeTruthy();
  });

  it.each(['locked', 'unreadable'])('has the way back to it as the filled button when %s', async (state) => {
    storeSession();
    if (state === 'locked') mockUnlock.mockResolvedValue({ success: false });
    else mockReadItem.mockRejectedValueOnce(new Error('keystore'));
    openApp();
    await settle();

    const fill = (name: string) => {
      const box = screen.getByRole('button', { name }).children[0] as unknown as {
        props: { style: object };
      };
      return (StyleSheet.flatten(box.props.style) as { backgroundColor: string }).backgroundColor;
    };
    const bronze = [palette.light, palette.dark].map((theme) => theme.accent.bronze);
    expect(bronze).toContain(fill(state === 'locked' ? UNLOCK : RETRY));
    if (state === 'locked') expect(bronze).not.toContain(fill('Voltar para o login'));
  });

  it.each([
    ['locked', 360, 800, 14],
    ['locked', 820, 1180, 18],
    ['unreadable', 360, 800, 14],
    ['unreadable', 820, 1180, 18],
  ])('sizes the buttons when %s at %ix%i', async (state, width, height, fontSize) => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const shown = { width, height, scale: 1, fontScale: 1 };
    Dimensions.set({ window: shown, screen: shown });
    storeSession();
    if (state === 'locked') mockUnlock.mockResolvedValue({ success: false });
    else mockReadItem.mockRejectedValueOnce(new Error('keystore'));
    openApp();
    await settle();

    for (const name of state === 'locked' ? [UNLOCK, 'Voltar para o login'] : [RETRY]) {
      expect(screen.getByText(name)).toHaveStyle({ fontSize });
    }
    screen.unmount();
    Dimensions.set(initial);
  });
});
