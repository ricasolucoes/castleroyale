import React from 'react';
import { StyleSheet } from 'react-native';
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

  it('cannot be closed or repeated while it is under way', async () => {
    await open();
    answer = () => new Promise(() => undefined);
    fireEvent.press(button('Excluir conta'));
    fireEvent.press(confirm());

    expect(await sheet().findByRole('header', { name: 'Excluindo a conta...' })).toBeTruthy();
    // In place, so the button that was pressed stays under the finger.
    expect(sheet().getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(confirm()).toBeBusy();
    fireEvent.press(confirm());
    expect(deletions()).toHaveLength(1);
    expect(mockSheet.mock.lastCall![0]).toMatchObject({ enablePanDownToClose: false });
  });

  it('keeps the player signed in and says why when it fails, then tries again', async () => {
    await open();
    answer = () => Promise.reject(failed(500, 'SERVER_ERROR'));
    fireEvent.press(button('Excluir conta'));
    fireEvent.press(confirm());

    expect(await sheet().findByRole('alert')).toBeTruthy();
    expect(mockClearTokens).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();

    answer = async () => [];
    fireEvent.press(confirm());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/auth/login'));
    expect(deletions()).toHaveLength(2);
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
