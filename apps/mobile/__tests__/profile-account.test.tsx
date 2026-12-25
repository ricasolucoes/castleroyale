import { Linking } from 'react-native';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import ProfileScreen from '../app/(tabs)/profile';
import { Button } from '../src/shared/components/Button';
import { Text } from '../src/shared/components/Text';

const mockGetAccountKind = jest.fn();
const mockPush = jest.fn();
let mockFocus: () => void = () => undefined;

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    router: { push: (path: string) => mockPush(path), replace: jest.fn() },
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      useEffect(effect, [effect]);
    },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    BottomSheetScrollView: View,
  };
});
jest.mock('../src/features/auth/SecureStorage', () => ({
  getAccountKind: () => mockGetAccountKind(),
  clearTokens: jest.fn(),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: async () => ({
    player: { name: 'Aureliano' },
    world: { name: 'Aurora', code: 'aurora' },
    city: { name_key: 'city.starter_name', x: 1, y: 2 },
  }),
}));

const LINK = 'Vincular e-mail e senha';
const GUEST_COPY = 'Se sair da conta sem e-mail vinculado, você perde o acesso à sua cidade.';

let client: QueryClient;
function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  render(
    <QueryClientProvider client={client}>
      <ProfileScreen />
    </QueryClientProvider>,
  );
}

describe('account block on the profile', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockGetAccountKind.mockReset();
  });
  afterEach(() => client.clear());

  it('warns a guest and leads to the link screen, and leaves deleting for last', async () => {
    mockGetAccountKind.mockResolvedValue('guest');
    open();

    expect(await screen.findByText(GUEST_COPY)).toBeTruthy();
    expect(screen.getByText('Convidado')).toBeTruthy();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(4);
    expect(buttons[0]).toHaveTextContent(LINK);
    expect(buttons[1]).toHaveTextContent('Política de privacidade');
    expect(buttons[2]).toHaveTextContent('Sair da conta');
    expect(buttons[3]).toHaveTextContent('Excluir conta');

    fireEvent.press(screen.getByText(LINK));
    expect(mockPush).toHaveBeenCalledWith('/auth/upgrade');
  });

  it.each(['guest', 'email', 'social', null])(
    'keeps the danger look for deleting a %s account',
    async (kind) => {
      mockGetAccountKind.mockResolvedValue(kind);
      open();
      await screen.findByText('Excluir conta');

      const dangers = screen
        .UNSAFE_getAllByType(Button)
        .filter(({ props }) => props['variant'] === 'danger')
        .map(({ props }) => props['title'] as unknown);
      expect(dangers).toEqual(['Excluir conta']);
      expect(screen.getAllByRole('button').at(-1)).toHaveTextContent('Excluir conta');
    },
  );

  it('opens the privacy policy in the language of the app', async () => {
    mockGetAccountKind.mockResolvedValue('guest');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    open();

    fireEvent.press(await screen.findByText('Política de privacidade'));
    expect(openURL).toHaveBeenCalledWith(
      'https://castleroyale.ricasolucoes.com.br/privacy?locale=pt-BR',
    );
    openURL.mockRestore();
  });

  it('puts the account after the place, and names world and city once each', async () => {
    mockGetAccountKind.mockResolvedValue('guest');
    open();
    await screen.findByText(GUEST_COPY);

    const texts = screen.UNSAFE_getAllByType(Text).map((node) => node.props['children'] as unknown);
    const order = ['Aureliano', 'Mundo', 'Cidade', 'Coordenadas 1, 2', 'Conta', 'Sair da conta'];
    expect(texts.filter((text) => order.includes(text as string))).toEqual(order);
    expect(screen.queryByText('Sessão ativa')).toBeNull();
    expect(screen.queryByText(/Código do mundo/)).toBeNull();
  });

  it.each([
    ['email', 'Você entra com seu e-mail e senha.'],
    ['social', 'Você entra com sua conta Google ou Apple.'],
  ])('shows a %s account as protected, with nothing to link', async (kind, copy) => {
    mockGetAccountKind.mockResolvedValue(kind);
    open();

    expect(await screen.findByText(copy)).toBeTruthy();
    expect(screen.getByText('Protegida')).toBeTruthy();
    expect(screen.queryByText(LINK)).toBeNull();
  });

  it.each([
    ['has no marker', async () => null],
    ['has an unreadable marker', async () => Promise.reject(new Error('keychain'))],
  ])('stays neutral when the session %s', async (_name, read) => {
    mockGetAccountKind.mockImplementation(read);
    open();

    expect(await screen.findByText(LINK)).toBeTruthy();
    expect(screen.queryByText(GUEST_COPY)).toBeNull();
    expect(screen.queryByText('Convidado')).toBeNull();
    expect(screen.queryByText('Protegida')).toBeNull();
  });

  it('turns protected when the player comes back from linking', async () => {
    mockGetAccountKind.mockResolvedValue('guest');
    open();
    await screen.findByText(LINK);

    mockGetAccountKind.mockResolvedValue('email');
    await act(async () => mockFocus());

    expect(await screen.findByText('Protegida')).toBeTruthy();
    expect(screen.queryByText(LINK)).toBeNull();
  });
});
