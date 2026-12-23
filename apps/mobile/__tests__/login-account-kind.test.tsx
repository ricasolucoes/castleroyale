import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { LoginScreen } from '../src/features/auth/components/LoginScreen';

const mockSaveAccountKind = jest.fn();

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('../src/features/auth/firebaseAuth', () => ({
  getGoogleFirebaseIdentityToken: async () => 'token',
}));
jest.mock('../src/features/auth/SecureStorage', () => ({
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
  saveAccountKind: (kind: string) => mockSaveAccountKind(kind),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: async (path: string) =>
    path === '/game/worlds' ? { worlds: [] } : { access_token: 'a', refresh_token: 'r' },
}));

describe('login records how the account signs in', () => {
  beforeEach(() => mockSaveAccountKind.mockReset());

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
});
