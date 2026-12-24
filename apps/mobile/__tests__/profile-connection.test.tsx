import React from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { apiRequest } from '../src/api/client';
import ProfileScreen from '../app/(tabs)/profile';
import { useCameraStore } from '../src/features/world/state/cameraStore';
import { LogoutConfirm } from '../src/shared/components/LogoutConfirm';

const mockGetAccountKind = jest.fn();
const mockClearTokens = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSheet = jest.fn();

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    router: {
      push: (path: string) => mockPush(path),
      replace: (path: string) => mockReplace(path),
    },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: { children: React.ReactNode; backdropComponent: React.ElementType }) => {
      mockSheet(props);
      const Backdrop = props.backdropComponent;
      return (
        <View>
          <Backdrop />
          {props.children}
        </View>
      );
    },
    BottomSheetBackdrop: (props: object) => <View testID="backdrop" {...props} />,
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
const NO_ANSWER = new TypeError('Network request failed');

let bootstrap: () => Promise<unknown>;
let client: QueryClient;
function open(queries: object = { retry: false }) {
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, ...queries }, mutations: { gcTime: Infinity } },
  });
  render(
    <QueryClientProvider client={client}>
      <ProfileScreen />
    </QueryClientProvider>,
  );
}
const button = (name: string) => screen.getByRole('button', { name });
const logouts = () => request.mock.calls.filter(([path]) => path === '/auth/logout');

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAccountKind.mockResolvedValue('guest');
  bootstrap = async () => PROFILE;
  request.mockImplementation((path) =>
    path === '/game/bootstrap' ? bootstrap() : Promise.resolve(null),
  );
});
afterEach(() => {
  act(() => onlineManager.setOnline(true));
  client.clear();
});

describe('profile without an answer', () => {
  it('keeps the profile on screen, with a notice, when a refresh fails', async () => {
    open();
    await screen.findByText('Aureliano');

    bootstrap = () => Promise.reject(NO_ANSWER);
    await act(() => client.refetchQueries({ queryKey: ['game', 'profile'] }));

    expect(await screen.findByText('Não foi possível conectar')).toBeTruthy();
    expect(screen.getByText('O perfil pode estar desatualizado.')).toBeTruthy();
    expect(screen.getByText('Aureliano')).toBeTruthy();

    bootstrap = async () => PROFILE;
    fireEvent.press(button('Tentar novamente'));
    await waitFor(() => expect(screen.queryByTestId('stale-data-notice') === null).toBe(true));
  });

  it('says there is no connection when the first load is paused, and really retries', async () => {
    onlineManager.setOnline(false);
    bootstrap = () => Promise.reject(NO_ANSWER);
    open({ retry: 2, retryDelay: 20 });

    expect(await screen.findByText('Sem conexão')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Perfil' })).toBeTruthy();

    bootstrap = async () => PROFILE;
    fireEvent.press(button('Tentar novamente'));
    expect(await screen.findByText('Aureliano')).toBeTruthy();
  });

  it('still lets the player out, after the same confirmation', async () => {
    onlineManager.setOnline(false);
    request.mockRejectedValue(NO_ANSWER);
    open();
    await screen.findByText('Não foi possível conectar');

    fireEvent.press(button('Sair da conta'));
    expect(screen.getByTestId('logout-confirm')).toBeTruthy();
    fireEvent.press(button('Sair mesmo assim'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  it('keeps the way out smaller than trying again until there is a profile', async () => {
    const width = () =>
      (StyleSheet.flatten(button('Sair da conta').props['style']) as ViewStyle | undefined)
        ?.alignSelf;
    bootstrap = () => Promise.reject(NO_ANSWER);
    open();
    await screen.findByText('Não foi possível conectar');
    expect(width()).toBe('center');

    bootstrap = async () => PROFILE;
    fireEvent.press(button('Tentar novamente'));
    await screen.findByText('Aureliano');
    expect(width()).toBeUndefined();
  });
});

describe('logging out', () => {
  it.each([
    ['guest', 'guest', /não dá para voltar à sua cidade/],
    ['unknown', null, /Não sabemos se esta conta tem um login vinculado.*pode perder/],
  ])('asks a %s account first, and leaves nothing done on cancel', async (_name, kind, copy) => {
    mockGetAccountKind.mockResolvedValue(kind);
    open();
    await screen.findByText('Aureliano');

    fireEvent.press(button('Sair da conta'));
    expect(screen.getByText(copy)).toBeTruthy();
    expect(logouts()).toHaveLength(0);

    fireEvent.press(button('Cancelar'));
    expect(screen.queryByTestId('logout-confirm')).toBeNull();
    expect(logouts()).toHaveLength(0);
    expect(mockClearTokens).not.toHaveBeenCalled();
  });

  it('offers to link the account before the way out', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));

    const names = screen.getAllByRole('button').slice(-3);
    expect(names[0]).toHaveTextContent('Vincular e-mail e senha');
    expect(names[1]).toHaveTextContent('Sair mesmo assim');
    expect(names[2]).toHaveTextContent('Cancelar');

    fireEvent.press(names[0]!);
    expect(mockPush).toHaveBeenCalledWith('/auth/upgrade');
    expect(logouts()).toHaveLength(0);
  });

  it('leaves once confirmed, and forgets what it had read', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));
    fireEvent.press(button('Sair mesmo assim'));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(logouts()).toHaveLength(1);
    screen.unmount();
    expect(client.getQueryData(['game', 'profile'])).toBeUndefined();
  });

  it('drops the tile chosen on the map only when the account really leaves', async () => {
    useCameraStore.getState().selectCoordinate(3, 4);
    open();
    await screen.findByText('Aureliano');
    screen.unmount();
    expect(useCameraStore.getState().selectedX).toBe(3);

    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));
    fireEvent.press(button('Sair mesmo assim'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    screen.unmount();
    expect(useCameraStore.getState()).toMatchObject({ selectedX: null, selectedY: null });
  });

  it('asks the server once when the way out is pressed twice at once', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));
    const leave = button('Sair mesmo assim');
    act(() => {
      fireEvent.press(leave);
      fireEvent.press(leave);
    });

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(logouts()).toHaveLength(1);
  });

  it('reopens while the sheet dragged closed is still settling', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));
    const { onClose: lateClose } = mockSheet.mock.lastCall![0] as { onClose: () => void };

    fireEvent.press(button('Sair da conta'));
    act(() => lateClose());
    expect(screen.getByTestId('logout-confirm')).toBeTruthy();

    fireEvent.press(button('Cancelar'));
    expect(screen.queryByTestId('logout-confirm')).toBeNull();
  });

  it.each(['email', 'social'])('lets a protected %s account out directly', async (kind) => {
    mockGetAccountKind.mockResolvedValue(kind);
    open();
    await screen.findByText('Protegida');

    fireEvent.press(button('Sair da conta'));
    expect(screen.queryByTestId('logout-confirm')).toBeNull();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(logouts()).toHaveLength(1);
  });
});

describe('the confirmation sheet', () => {
  const show = (isLoggingOut = false, onCancel = jest.fn()) => {
    const sheet = (busy: boolean) => (
      <LogoutConfirm
        accountKind="guest"
        isLoggingOut={busy}
        onLink={jest.fn()}
        onLogout={jest.fn()}
        onCancel={onCancel}
      />
    );
    const view = render(sheet(isLoggingOut));
    return { onCancel, setBusy: (busy: boolean) => view.rerender(sheet(busy)) };
  };
  const backdrop = () => screen.getByTestId('backdrop', { includeHiddenElements: true }).props;

  it('darkens the screen from its first position, and closes on a tap unless leaving', () => {
    const { setBusy } = show();
    expect(backdrop()).toMatchObject({ appearsOnIndex: 0, pressBehavior: 'close' });
    // Lets go of the taps before the closing spring settles at -1.
    expect(backdrop()['disappearsOnIndex']).toBeGreaterThan(-1);

    setBusy(true);
    expect(backdrop()['pressBehavior']).toBe('none');
  });

  describe('on the web', () => {
    const realOS = Platform.OS;
    const realDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const listeners = new Set<(event: { key: string }) => void>();
    const press = (key: string) => act(() => listeners.forEach((listener) => listener({ key })));

    beforeEach(() => {
      Platform.OS = 'web';
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
          removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        },
      });
    });
    afterEach(() => {
      screen.unmount();
      Platform.OS = realOS;
      if (realDocument) Object.defineProperty(globalThis, 'document', realDocument);
      else Reflect.deleteProperty(globalThis, 'document');
    });

    it('focuses the title without scrolling, which would leave a gap under the buttons', () => {
      show();
      const title = screen.getByRole('header', { name: 'Sair da conta?' });
      const calls = screen
        .UNSAFE_getAllByType(View)
        .filter((view) => view.props['accessibilityRole'] === 'header')
        .flatMap((view) => (view.instance as { focus: jest.Mock }).focus.mock.calls);
      expect(title).toBeTruthy();
      expect(calls).toEqual([[{ preventScroll: true }]]);
    });

    it('cancels on Escape, but not while leaving', () => {
      const { onCancel, setBusy } = show();
      press('a');
      expect(onCancel).not.toHaveBeenCalled();
      press('Escape');
      expect(onCancel).toHaveBeenCalledTimes(1);

      setBusy(true);
      press('Escape');
      expect(onCancel).toHaveBeenCalledTimes(1);
    });
  });
});
