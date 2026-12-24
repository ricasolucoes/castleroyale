import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { LoginScreen } from '../src/features/auth/components/LoginScreen';

const mockSaveAccountKind = jest.fn();
const mockRequests = jest.fn();

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('../src/features/auth/firebaseAuth', () => ({
  socialProviders: ['google', 'apple'].map((name) => ({
    name,
    getIdentityToken: async () => `${name}-token`,
  })),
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
  knownStoredAccount: () => false,
  hasStoredAccount: async () => false,
  saveTokens: jest.fn(),
  saveAccountKind: (kind: string) => mockSaveAccountKind(kind),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: async (path: string, options: { body?: string }) => {
    mockRequests(path, options.body && JSON.parse(options.body));
    return path === '/game/worlds' ? { worlds: [] } : { access_token: 'a', refresh_token: 'r' };
  },
}));

describe('login records how the account signs in', () => {
  beforeEach(() => {
    mockSaveAccountKind.mockReset();
    mockRequests.mockReset();
  });

  it.each([
    ['Jogar como convidado', 'guest'],
    ['Entrar com Google', 'social'],
    ['Entrar com Apple', 'social'],
  ])('%s -> %s', async (label, kind) => {
    render(<LoginScreen />);
    fireEvent.press(screen.getByText(label));
    await waitFor(() => expect(mockSaveAccountKind.mock.calls).toEqual([[kind]]));
  });

  it('email and password -> email', async () => {
    render(<LoginScreen />);
    fireEvent.changeText(screen.getByLabelText('E-mail'), 'gov@exemplo.com');
    fireEvent.changeText(screen.getByLabelText('Senha'), 'senha-ficticia');
    fireEvent.press(screen.getByText('Entrar com e-mail'));
    await waitFor(() => expect(mockSaveAccountKind.mock.calls).toEqual([['email']]));
  });

  it.each([
    ['Entrar com Google', 'google'],
    ['Entrar com Apple', 'apple'],
  ])('%s sends the token of the provider, never the typed email', async (label, provider) => {
    render(<LoginScreen />);
    fireEvent.changeText(screen.getByLabelText('E-mail'), 'gov@exemplo.com');
    fireEvent.press(screen.getByText(label));
    await waitFor(() =>
      expect(mockRequests).toHaveBeenCalledWith('/auth/social', {
        provider,
        identity_token: `${provider}-token`,
      }),
    );
    expect(JSON.stringify(mockRequests.mock.calls)).not.toContain('@');
  });
});
