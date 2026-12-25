import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ApiError, apiRequest } from '../src/api/client';
import ProfileScreen from '../app/(tabs)/profile';

const mockGetAccountKind = jest.fn();
const mockClearTokens = jest.fn();
const mockReplace = jest.fn();
const mockSheet = jest.fn();

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    router: { push: jest.fn(), replace: (path: string) => mockReplace(path) },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: { children: React.ReactNode }) => {
      mockSheet(props);
      return <View>{props.children}</View>;
    },
    BottomSheetBackdrop: View,
    BottomSheetScrollView: View,
  };
});
jest.mock('../src/features/auth/SecureStorage', () => ({
  getAccountKind: () => mockGetAccountKind(),
  clearTokens: () => mockClearTokens(),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const PROFILE = {
  player: { name: 'Aureliano' },
  world: { name: 'Boreal', code: 'boreal' },
  city: { name_key: 'city.starter_name', x: 1, y: 2 },
};
const failed = (status: number, code: 'SERVER_ERROR' | 'TOKEN_EXPIRED') =>
  new ApiError(status, { error: { code, message: 'x', retryable: false } });

let answer: () => Promise<unknown>;
let client: QueryClient;
async function open() {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <ProfileScreen />
    </QueryClientProvider>,
  );
  await screen.findByText('Aureliano');
}
const button = (name: string) => screen.getByRole('button', { name });
const sheet = () => within(screen.getByTestId('delete-account-confirm'));
const confirm = () => sheet().getByRole('button', { name: 'Excluir definitivamente' });
const RETRY = 'Tentar excluir novamente';
const QUESTION =
  'Sua cidade, suas tropas e suas pesquisas serão apagadas. Isso não pode ser desfeito.';
const FAILURE = 'Erro no servidor. Tente novamente em instantes.';
/** Whether what took the focus is the button with this name. */
const holds = (target: unknown, name: string) => {
  const [node] = screen.UNSAFE_root.findAll(({ instance }) => instance === target);
  return within(node!).queryByText(name) !== null;
};
const deletions = () => request.mock.calls.filter(([path]) => path === '/auth/account');

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAccountKind.mockResolvedValue('guest');
  answer = async () => [];
  request.mockImplementation((path) =>
    path === '/game/bootstrap' ? Promise.resolve(PROFILE) : answer(),
  );
});
afterEach(() => client.clear());

describe('deleting the account from the profile', () => {
  it.each(['guest', 'email', 'social', null])('is offered to a %s account', async (kind) => {
    mockGetAccountKind.mockResolvedValue(kind);
    await open();

    expect(await screen.findByRole('button', { name: 'Excluir conta' })).toBeTruthy();
  });

  it('asks first, and does nothing on cancel', async () => {
    await open();
    fireEvent.press(button('Excluir conta'));

    expect(sheet().getByRole('header', { name: 'Excluir a conta?' })).toBeTruthy();
    expect(sheet().getByText(/Isso não pode ser desfeito/)).toBeTruthy();
    expect(deletions()).toHaveLength(0);

    fireEvent.press(button('Cancelar'));
    expect(screen.queryByTestId('delete-account-confirm')).toBeNull();
    expect(deletions()).toHaveLength(0);
    expect(mockClearTokens).not.toHaveBeenCalled();
  });

  it('puts cancelling first, and deleting last and set apart', async () => {
    await open();
    fireEvent.press(button('Excluir conta'));

    const [cancel, erase, ...rest] = sheet().getAllByRole('button');
    expect(rest).toHaveLength(0);
    expect(cancel).toHaveTextContent('Cancelar');
    expect(erase).toBe(confirm());
    expect(StyleSheet.flatten(erase!.props['style']).marginTop).toBeGreaterThan(0);
  });

  it('deletes once, forgets the session and returns to the sign-in screen', async () => {
    await open();
    fireEvent.press(button('Excluir conta'));
    const press = confirm();
    act(() => {
      fireEvent.press(press);
      fireEvent.press(press);
    });

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(deletions()).toEqual([['/auth/account', { method: 'DELETE' }, { authenticated: true }]]);
    expect(mockClearTokens).toHaveBeenCalledTimes(1);
    screen.unmount();
    expect(client.getQueryData(['game', 'profile'])).toBeUndefined();
  });

  it('shows only the progress while it is under way, and cannot be closed', async () => {
    await open();
    answer = () => new Promise(() => undefined);
    fireEvent.press(button('Excluir conta'));
    const body = () => screen.getByTestId('delete-account-confirm');
    fireEvent(body(), 'layout', { nativeEvent: { layout: { height: 282 } } });
    fireEvent.press(confirm());

    const progress = await sheet().findByRole('header', { name: /^Excluindo a conta\.\.\./ });
    expect(within(progress).getByText('Depois, você volta à tela de entrada.')).toBeTruthy();
    expect(sheet().queryAllByRole('button')).toHaveLength(0);
    expect(body()).toHaveStyle({ minHeight: 282 });
    // The progress is not what the sheet has to be as tall as.
    fireEvent(body(), 'layout', { nativeEvent: { layout: { height: 100 } } });
    expect(body()).toHaveStyle({ minHeight: 282 });
    expect(mockSheet.mock.lastCall![0]).toMatchObject({ enablePanDownToClose: false });
  });

  it('says why it fails under the question, and names the new attempt', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockReturnValue();
    await open();
    let fail!: (reason: Error) => void;
    answer = () => new Promise((_resolve, reject) => (fail = reject));
    fireEvent.press(button('Excluir conta'));
    focus.mockClear();
    fireEvent.press(confirm());
    await sheet().findByRole('header', { name: /^Excluindo a conta/ });
    await act(async () => fail(failed(500, 'SERVER_ERROR')));

    expect(await sheet().findByRole('alert')).toBeTruthy();
    expect(sheet().getAllByText(/./).slice(0, 3).map(({ props }) => props['children'])).toEqual([
      'Excluir a conta?',
      QUESTION,
      FAILURE,
    ]);
    expect(sheet().queryByRole('button', { name: 'Excluir definitivamente' })).toBeNull();
    expect(mockClearTokens).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    // To the progress, then to the button, and only then is the failure said.
    expect(focus).toHaveBeenCalledTimes(2);
    expect(holds(focus.mock.calls[1]![0], RETRY)).toBe(true);
    expect(say.mock.calls).toEqual([[FAILURE]]);
    expect(say.mock.invocationCallOrder[0]).toBeGreaterThan(focus.mock.invocationCallOrder[1]!);

    // The new attempt keeps the height that the reason gave to the sheet.
    const body = () => screen.getByTestId('delete-account-confirm');
    fireEvent(body(), 'layout', { nativeEvent: { layout: { height: 300 } } });
    let finish!: (value: unknown) => void;
    answer = () => new Promise((resolve) => (finish = resolve));
    fireEvent.press(button(RETRY));
    await sheet().findByRole('header', { name: /^Excluindo a conta/ });
    expect(body()).toHaveStyle({ minHeight: 300 });
    expect(sheet().queryByRole('alert')).toBeNull();

    await act(async () => finish([]));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(deletions()).toHaveLength(2);
    jest.restoreAllMocks();
  });

  it('says that there was no answer', async () => {
    await open();
    answer = () => Promise.reject(new TypeError('Network request failed'));
    fireEvent.press(button('Excluir conta'));
    fireEvent.press(confirm());
    expect(await sheet().findByText(/^Não foi possível conectar ao servidor\./)).toBeTruthy();
    expect(sheet().getByText(QUESTION)).toBeTruthy();
    expect(button(RETRY)).toBeEnabled();
  });

  describe('without a connection', () => {
    const REASON = 'Conecte-se à internet para excluir a conta.';
    const realWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const realOnLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');
    const listeners = new Set<() => void>();
    const connect = (onLine: boolean) =>
      act(() => {
        Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });
        listeners.forEach((listener) => listener());
      });

    beforeEach(() => {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
          addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
          removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        },
      });
    });
    afterEach(() => {
      screen.unmount();
      if (realWindow) Object.defineProperty(globalThis, 'window', realWindow);
      if (realOnLine) Object.defineProperty(globalThis.navigator, 'onLine', realOnLine);
      else Reflect.deleteProperty(globalThis.navigator, 'onLine');
    });

    it('waits with the reason in place of the question, and comes back by itself', async () => {
      await open();
      fireEvent.press(button('Excluir conta'));
      connect(false);

      expect(sheet().getByText(REASON)).toBeTruthy();
      expect(sheet().queryByText(/Isso não pode ser desfeito/)).toBeNull();
      expect(confirm()).toBeDisabled();
      expect(sheet().getByRole('button', { name: 'Cancelar' })).toBeEnabled();
      fireEvent.press(confirm());
      expect(deletions()).toHaveLength(0);

      connect(true);
      expect(confirm()).toBeEnabled();
      expect(sheet().queryByText(REASON)).toBeNull();
      expect(sheet().getByText(/Isso não pode ser desfeito/)).toBeTruthy();
    });

    it('replaces the failure, which does not come back with the connection', async () => {
      await open();
      answer = () => Promise.reject(failed(500, 'SERVER_ERROR'));
      fireEvent.press(button('Excluir conta'));
      fireEvent.press(confirm());
      expect(await sheet().findByText(FAILURE)).toBeTruthy();

      connect(false);
      expect(sheet().getAllByRole('alert')).toHaveLength(1);
      expect(sheet().getByText(REASON)).toBeTruthy();
      expect(sheet().queryByText(FAILURE)).toBeNull();
      expect(sheet().queryByText(QUESTION)).toBeNull();
      expect(button(RETRY)).toBeDisabled();

      connect(true);
      expect(button(RETRY)).toBeEnabled();
      expect(sheet().queryByText(FAILURE)).toBeNull();
      expect(sheet().getByText(/Isso não pode ser desfeito/)).toBeTruthy();

      // Another failure is news again.
      answer = () =>
        new Promise((_resolve, reject) => setTimeout(() => reject(failed(500, 'SERVER_ERROR')), 20));
      fireEvent.press(button(RETRY));
      expect(await sheet().findByText(FAILURE)).toBeTruthy();
    });

    it('takes the focus to cancelling when the attempt fails for it', async () => {
      const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
      await open();
      let fail!: (reason: Error) => void;
      answer = () => new Promise((_resolve, reject) => (fail = reject));
      fireEvent.press(button('Excluir conta'));
      fireEvent.press(confirm());
      await sheet().findByRole('header', { name: /^Excluindo a conta/ });
      connect(false);
      focus.mockClear();
      await act(async () => fail(new TypeError('Network request failed')));

      await waitFor(() => expect(button(RETRY)).toBeDisabled());
      expect(focus).toHaveBeenCalledTimes(1);
      expect(holds(focus.mock.calls[0]![0], 'Cancelar')).toBe(true);
      jest.restoreAllMocks();
    });
  });

  it('goes to the sign-in screen when the server no longer knows the session', async () => {
    await open();
    answer = () => Promise.reject(failed(401, 'TOKEN_EXPIRED'));
    fireEvent.press(button('Excluir conta'));
    fireEvent.press(confirm());

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(mockClearTokens).toHaveBeenCalled();
  });
});
