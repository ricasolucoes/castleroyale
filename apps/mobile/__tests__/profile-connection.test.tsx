import React from 'react';
import { AccessibilityInfo, Dimensions, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { palette } from '@castleroyale/tooling/design-tokens';

import { ApiError, apiRequest } from '../src/api/client';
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
const sheet = () => within(screen.getByTestId('logout-confirm'));
const confirmLeave = () => sheet().getByRole('button', { name: 'Sair mesmo assim' });
const LINK = 'Vincular e-mail e senha';
const LINK_OFFLINE = 'Conecte-se à internet para vincular.';
/** The buttons painted with the main colour. */
const filled = (within: Pick<typeof screen, 'getAllByRole'>) =>
  within
    .getAllByRole('button')
    .filter((node) =>
      node
        .findAllByType(View)
        .some(({ props }) =>
          [palette.dark, palette.light].some(
            ({ accent }) => StyleSheet.flatten(props['style'])?.backgroundColor === accent.bronze,
          ),
        ),
    )
    .map((node) => String(node.findByType(Text).props['children']));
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
    expect(screen.getByText('O perfil pode ter mudado.')).toBeTruthy();
    expect(screen.getByText('Aureliano')).toBeTruthy();

    bootstrap = async () => PROFILE;
    fireEvent.press(button('Atualizar'));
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
    fireEvent.press(confirmLeave());

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  it('keeps the way out compact until there is a profile, so trying again leads', async () => {
    const shape = () => StyleSheet.flatten(button('Sair da conta').props['style'])?.alignSelf;
    bootstrap = () => Promise.reject(NO_ANSWER);
    open();
    await screen.findByText('Não foi possível conectar');
    expect(shape()).toBe('center');

    bootstrap = async () => PROFILE;
    fireEvent.press(button('Tentar novamente'));
    await screen.findByText('Aureliano');
    expect(shape()).toBeUndefined();
  });

  it('shows the retry running on its own button', async () => {
    open();
    await screen.findByText('Aureliano');
    bootstrap = () => Promise.reject(NO_ANSWER);
    await act(() => client.refetchQueries({ queryKey: ['game', 'profile'] }));
    await screen.findByTestId('stale-data-notice');

    bootstrap = () => new Promise(() => undefined);
    fireEvent.press(button('Atualizar'));
    await waitFor(() => expect(button('Atualizar')).toBeBusy());
    expect(button('Atualizar')).toBeDisabled();
  });
});

describe('linking without a connection', () => {
  const realWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const realOnLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');
  const listeners = new Map<string, Set<() => void>>();
  const report = (onLine: boolean) =>
    act(() => {
      Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });
      listeners.get(onLine ? 'online' : 'offline')?.forEach((listener) => listener());
    });

  beforeEach(() => {
    listeners.clear();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: (type: string, listener: () => void) =>
          listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
        removeEventListener: (type: string, listener: () => void) =>
          listeners.get(type)?.delete(listener),
      },
    });
  });
  afterEach(() => {
    screen.unmount();
    if (realWindow) Object.defineProperty(globalThis, 'window', realWindow);
    if (realOnLine) Object.defineProperty(globalThis.navigator, 'onLine', realOnLine);
    else Reflect.deleteProperty(globalThis.navigator, 'onLine');
  });

  it('waits with the reason, and comes back with the connection', async () => {
    open();
    await screen.findByText('Aureliano');
    expect(button(LINK)).toBeEnabled();
    expect(screen.queryByText(LINK_OFFLINE)).toBeNull();

    report(false);
    expect(button(LINK)).toBeDisabled();
    expect(screen.getByText(LINK_OFFLINE)).toBeTruthy();
    fireEvent.press(button(LINK));
    expect(mockPush).not.toHaveBeenCalled();
    expect(button('Sair da conta')).toBeEnabled();

    report(true);
    expect(button(LINK)).toBeEnabled();
    expect(screen.queryByText(LINK_OFFLINE)).toBeNull();
  });

  it('follows the connection with the confirmation open, where leaving still works', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));

    report(false);
    expect(sheet().getByRole('button', { name: LINK })).toBeDisabled();
    expect(sheet().getByText(LINK_OFFLINE)).toBeTruthy();
    expect(confirmLeave()).toBeEnabled();
    expect(filled(sheet())).toEqual(['Cancelar']);
    report(true);
    expect(sheet().getByRole('button', { name: LINK })).toBeEnabled();
    expect(filled(sheet())).toEqual([LINK]);

    report(false);
    fireEvent.press(confirmLeave());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
  });

  it('waits too while the refresh is paused, which is when the notice says so', async () => {
    open({ retry: 1, retryDelay: 1 });
    await screen.findByText('Aureliano');
    onlineManager.setOnline(false);
    bootstrap = () => Promise.reject(NO_ANSWER);
    act(() => void client.refetchQueries({ queryKey: ['game', 'profile'] }));

    expect(await screen.findByText('Sem conexão')).toBeTruthy();
    expect(button(LINK)).toBeDisabled();

    bootstrap = async () => PROFILE;
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(button(LINK)).toBeEnabled());
  });

  it.each([
    [
      'the server fails',
      new ApiError(500, { error: { code: 'SERVER_ERROR', message: 'x', retryable: false } }),
    ],
    ['the server does not answer', NO_ANSWER],
  ])('stays available when %s', async (_name, error) => {
    open();
    await screen.findByText('Aureliano');
    bootstrap = () => Promise.reject(error);
    await act(() => client.refetchQueries({ queryKey: ['game', 'profile'] }));

    expect(await screen.findByTestId('stale-data-notice')).toBeTruthy();
    expect(button(LINK)).toBeEnabled();
    expect(screen.queryByText(LINK_OFFLINE)).toBeNull();
  });
});

describe('the width of the profile', () => {
  const hostChildren = (node: ReactTestInstance): ReactTestInstance[] =>
    node.children.flatMap((child) => {
      if (typeof child === 'string') return [];
      return typeof child.type === 'string' ? [child] : hostChildren(child);
    });
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const showOn = (width: number, height: number, fontScale = 1) => {
    const size = { width, height, scale: 1, fontScale };
    Dimensions.set({ window: size, screen: size });
  };
  const direction = () =>
    StyleSheet.flatten(screen.getByTestId('profile-columns').props['style']).flexDirection;
  const maxWidth = () =>
    StyleSheet.flatten(screen.UNSAFE_getByType(ScrollView).props['contentContainerStyle']).maxWidth;
  const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props['style']);
  const sizeOf = (text: string) => styleOf(text).fontSize;
  afterEach(() => act(() => Dimensions.set(initial)));

  it('tightens the space between cards on short upright phones without shrinking text', async () => {
    showOn(320, 568);
    open();
    await screen.findByText('Aureliano');
    const spacing = () => StyleSheet.flatten(screen.getByTestId('profile-columns').props['style']).gap;
    const compactGap = spacing();
    const nameSize = sizeOf('Aureliano');
    act(() => showOn(390, 844));
    expect(spacing()).toBeGreaterThan(compactGap);
    expect(sizeOf('Aureliano')).toBe(nameSize);
  });

  it.each([
    ['a phone', 360, 800],
    ['a phone on its side', 915, 412],
  ])('is one reading column on %s', async (_name, width, height) => {
    showOn(width, height);
    open();
    await screen.findByText('Aureliano');

    expect(direction()).toBe('column');
    expect(maxWidth()).toBe(576);
    expect(sizeOf('Governador')).toBe(12);
    expect(sizeOf('Sair da conta')).toBe(14);
    // The rank is farther from the label under it than the two are from their own group.
    const name = StyleSheet.flatten(screen.getByTestId('profile-name').props['style']);
    expect(name).toEqual({ marginBottom: 8 });
    // An illustration, so only for the eye.
    expect(screen.queryByTestId('profile-art')).toBeNull();
    expect(screen.getByTestId('profile-art', { includeHiddenElements: true })).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'Conta' })).toBeTruthy();
  });

  it.each([
    [1, true],
    [1.3, false],
    [2, false],
  ])('with text at %ix on a phone, keeps the palace beside the name: %s', async (fontScale, kept) => {
    showOn(360, 800, fontScale);
    open();
    await screen.findByText('Aureliano');
    const art = screen.queryByTestId('profile-art', { includeHiddenElements: true });
    expect(art !== null).toBe(kept);
    expect(screen.getByText('Coordenadas 1, 2')).toBeTruthy();
  });

  it('is two columns from edge to edge on a tablet, with larger text', async () => {
    showOn(820, 1180);
    open();
    await screen.findByText('Aureliano');

    expect(direction()).toBe('row');
    expect(maxWidth()).toBeUndefined();
    expect(sizeOf('Aureliano')).toBe(32);
    expect(sizeOf('Boreal')).toBe(24);
    for (const label of ['Governador', 'Mundo', 'Cidade', 'Coordenadas 1, 2']) {
      expect(sizeOf(label)).toBe(18);
    }
    await screen.findByText('Convidado');
    expect(sizeOf('Convidado')).toBe(16);
    for (const action of [LINK, 'Política de privacidade', 'Sair da conta', 'Excluir conta']) {
      expect(sizeOf(action)).toBe(18);
    }
    // The title of a section stays above the values, which have its size.
    expect(sizeOf('Conta')).toBe(24);
    expect(Number(styleOf('Conta').fontWeight)).toBeGreaterThan(
      Number(styleOf('Boreal').fontWeight),
    );
    // An illustration, so only for the eye.
    expect(screen.queryByTestId('profile-art')).toBeNull();
    expect(screen.getByTestId('profile-art', { includeHiddenElements: true })).toBeTruthy();
  });

  it.each([
    [744, 1133, 1, 'row'],
    [744, 1133, 2, 'column'],
    [820, 1180, 2, 'column'],
    [1180, 820, 1, 'row'],
  ])('at %ix%i with text at %ix is a %s', async (width, height, fontScale, expected) => {
    showOn(width, height, fontScale);
    open();
    await screen.findByText('Aureliano');

    expect(direction()).toBe(expected);
  });

  it.each([
    ['a phone', 360, 800, 18, 14],
    ['a tablet', 820, 1180, 24, 18],
  ])('sizes both confirmations for %s', async (_name, width, height, title, action) => {
    showOn(width, height);
    open();
    await screen.findByText('Convidado');

    fireEvent.press(button('Sair da conta'));
    expect(sizeOf('Sair da conta?')).toBe(title);
    expect(sheet().getByRole('header', { name: 'Sair da conta?' })).toBeTruthy();
    expect(sizeOf('Sair mesmo assim')).toBe(action);
    expect(sizeOf('Cancelar')).toBe(action);
    fireEvent.press(button('Cancelar'));

    fireEvent.press(button('Excluir conta'));
    expect(sizeOf('Excluir a conta?')).toBe(title);
    expect(sizeOf('Excluir definitivamente')).toBe(action);
    expect(sizeOf('Cancelar')).toBe(action);
  });

  it('sizes the way out like trying again, without a profile on a tablet', async () => {
    showOn(820, 1180);
    bootstrap = () => Promise.reject(NO_ANSWER);
    open();
    await screen.findByText('Não foi possível conectar');

    expect(sizeOf('Tentar novamente')).toBe(18);
    expect(sizeOf('Sair da conta')).toBe(18);
  });

  it.each([
    ['guest', 'Convidado'],
    ['email', 'Protegida'],
  ])('puts the way out, then deleting, under the account card on a tablet (%s)', async (kind, badge) => {
    showOn(820, 1180);
    mockGetAccountKind.mockResolvedValue(kind);
    open();
    await screen.findByText(badge);

    const columns = hostChildren(screen.getByTestId('profile-columns'));
    expect(columns).toHaveLength(2);
    expect(within(columns[0]!).queryByRole('button')).toBeNull();
    const [account, wayOut, erasure, ...rest] = hostChildren(columns[1]!);
    expect(rest).toHaveLength(0);
    expect(within(account!).getByText(badge)).toBeTruthy();
    // As tall as what it says, not as the other column.
    expect(StyleSheet.flatten(account!.props['style']).flexGrow).toBeUndefined();
    expect(wayOut).toBe(button('Sair da conta'));
    // Last, and farther than the gap of the column.
    expect(erasure).toBe(button('Excluir conta'));
    expect(StyleSheet.flatten(erasure!.props['style']).marginTop).toBeGreaterThan(0);
  });

  it('keeps the edge-to-edge margins on a tablet without a profile', async () => {
    showOn(820, 1180);
    bootstrap = () => Promise.reject(NO_ANSWER);
    open();
    await screen.findByText('Não foi possível conectar');

    expect(
      StyleSheet.flatten(screen.UNSAFE_getAllByType(ScrollView)[0]!.props['contentContainerStyle'])
        .maxWidth,
    ).toBeUndefined();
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

  it('offers to link the account first, and leaves the way out for last, set apart', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));

    const names = screen.getAllByRole('button').slice(-3);
    expect(names[0]).toHaveTextContent('Vincular e-mail e senha');
    expect(names[1]).toHaveTextContent('Cancelar');
    expect(names[2]).toHaveTextContent('Sair mesmo assim');
    expect(filled(sheet())).toEqual([LINK]);
    expect(StyleSheet.flatten(names[2]!.props['style']).marginTop).toBeGreaterThan(0);

    fireEvent.press(names[0]!);
    expect(mockPush).toHaveBeenCalledWith('/auth/upgrade');
    expect(logouts()).toHaveLength(0);
  });

  it('leaves once confirmed, and forgets what it had read', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));
    fireEvent.press(confirmLeave());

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
    fireEvent.press(confirmLeave());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    screen.unmount();
    expect(useCameraStore.getState()).toMatchObject({ selectedX: null, selectedY: null });
  });

  it('asks the server once when the way out is pressed twice at once', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));
    const leave = confirmLeave();
    act(() => {
      fireEvent.press(leave);
      fireEvent.press(leave);
    });

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(logouts()).toHaveLength(1);
  });

  it('shows only that it is leaving, in a sheet as tall as before', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    open();
    await screen.findByText('Aureliano');
    request.mockImplementation(() => new Promise(() => undefined));
    fireEvent.press(button('Sair da conta'));
    const body = () => screen.getByTestId('logout-confirm');
    fireEvent(body(), 'layout', { nativeEvent: { layout: { height: 340 } } });
    const leave = confirmLeave();
    focus.mockClear();
    act(() => {
      fireEvent.press(leave);
      fireEvent.press(leave);
    });

    const progress = await sheet().findByRole('header', { name: /^Saindo da conta\.\.\./ });
    expect(within(progress).getByText('Você volta à tela de entrada em seguida.')).toBeTruthy();
    expect(sheet().queryAllByRole('button')).toHaveLength(0);
    expect(sheet().queryByText(/não dá para voltar à sua cidade/)).toBeNull();
    expect(body()).toHaveStyle({ minHeight: 340, justifyContent: 'center' });
    expect(focus).toHaveBeenCalledTimes(1);
    expect(logouts()).toHaveLength(1);
    expect(mockSheet.mock.lastCall![0]).toMatchObject({ enablePanDownToClose: false });
    focus.mockRestore();
  });

  it('shows a protected account leaving on the button itself, once', async () => {
    mockGetAccountKind.mockResolvedValue('email');
    open();
    await screen.findByText('Protegida');
    request.mockImplementation(() => new Promise(() => undefined));
    fireEvent.press(button('Sair da conta'));

    await waitFor(() => expect(button('Saindo da conta...')).toBeBusy());
    fireEvent.press(button('Saindo da conta...'));
    expect(logouts()).toHaveLength(1);
  });

  it.each([
    ['Sair da conta', 'logout-confirm'],
    ['Excluir conta', 'delete-account-confirm'],
  ])('keeps the profile out of reach behind "%s", and returns to that button', async (name, id) => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockClear();
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(await screen.findByRole('button', { name }));

    expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.queryByText('Aureliano')).toBeNull();
    expect(screen.queryByRole('button', { name })).toBeNull();
    fireEvent.press(button('Cancelar'));
    expect(screen.getByText('Aureliano')).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(1);
    const [target] = focus.mock.calls[0]!;
    const [returned] = screen.UNSAFE_root.findAll(({ instance }) => instance === target);
    expect(within(returned!).getByText(name)).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('reopens while the sheet dragged closed is still settling', async () => {
    open();
    await screen.findByText('Aureliano');
    fireEvent.press(button('Sair da conta'));
    const { onClose: lateClose } = mockSheet.mock.lastCall![0] as { onClose: () => void };

    // The profile's own, behind the sheet.
    fireEvent.press(screen.getByText('Sair da conta', { includeHiddenElements: true }));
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
    const confirm = (busy: boolean) => (
      <LogoutConfirm
        accountKind="guest"
        isOffline={false}
        isLoggingOut={busy}
        onLink={jest.fn()}
        onLogout={jest.fn()}
        onCancel={onCancel}
      />
    );
    const view = render(confirm(isLoggingOut));
    return { onCancel, setBusy: (busy: boolean) => view.rerender(confirm(busy)) };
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
