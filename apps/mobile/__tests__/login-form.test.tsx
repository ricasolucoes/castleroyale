import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { palette } from '@castleroyale/tooling/design-tokens';

import { ApiError, NetworkError } from '../src/api/client';
import { LoginScreen } from '../src/features/auth/components/LoginScreen';

const mockApiRequest = jest.fn();

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    MaterialCommunityIcons: (props: { name: string }) => (
      <View {...props} testID={`icon-${props.name}`} />
    ),
  };
});
jest.mock('../src/features/auth/firebaseAuth', () => ({
  getGoogleFirebaseIdentityToken: jest.fn(),
}));
jest.mock('../src/features/auth/SecureStorage', () => ({
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
  saveAccountKind: jest.fn(),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

const BAD_EMAIL = 'Digite um e-mail válido.';
const NO_PASSWORD = 'Digite sua senha.';
const signIn = () => screen.getByRole('button', { name: 'Entrar com e-mail' });
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);

const setOnLine = (onLine: boolean | undefined) =>
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });

describe('signing in with email', () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    render(<LoginScreen />);
  });

  it('stays pressable and says what is missing without calling the server', () => {
    expect(signIn()).toBeEnabled();
    fireEvent.press(signIn());

    expect(screen.getByText(BAD_EMAIL)).toBeTruthy();
    expect(screen.getByText(NO_PASSWORD)).toBeTruthy();
    expect(mockApiRequest).not.toHaveBeenCalled();

    // Fixing one field clears only its own message.
    type('E-mail', 'gov@exemplo.com');
    expect(screen.queryByText(BAD_EMAIL)).toBeNull();
    expect(screen.getByText(NO_PASSWORD)).toBeTruthy();
  });

  it('leaves a short password to the server, and is disabled only while sending', async () => {
    let refuse: (error: Error) => void = () => undefined;
    mockApiRequest.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    type('E-mail', ' gov@exemplo.com ');
    type('Senha', 'curta');
    fireEvent.press(signIn());

    expect(screen.getByRole('button', { name: 'Entrando...' })).toBeDisabled();
    expect(mockApiRequest.mock.calls[0][0]).toBe('/auth/login');
    expect(JSON.parse(mockApiRequest.mock.calls[0][1].body)).toEqual({
      email: 'gov@exemplo.com',
      password: 'curta',
    });

    refuse(
      new ApiError(401, {
        error: { code: 'INVALID_CREDENTIALS', message: 'x', retryable: false },
      }),
    );
    expect(await screen.findByText('Credenciais inválidas.')).toBeTruthy();
    expect(signIn()).toBeEnabled();
  });

  it('drops the field messages when the player picks another way in', async () => {
    fireEvent.press(signIn());
    mockApiRequest.mockRejectedValue(new NetworkError('offline'));
    fireEvent.press(screen.getByRole('button', { name: 'Jogar como convidado' }));

    await waitFor(() =>
      expect(screen.getByText('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.')).toBeTruthy(),
    );
    expect(screen.queryByText(BAD_EMAIL)).toBeNull();
  });

  it('marks no connection with the neutral cloud, and any other failure with the alert', async () => {
    const icon = (name: string) => screen.queryByTestId(`icon-${name}`, { includeHiddenElements: true });
    mockApiRequest.mockRejectedValue(new NetworkError('x'));
    setOnLine(false);
    try {
      fireEvent.press(screen.getByRole('button', { name: 'Jogar como convidado' }));
      await screen.findByText('Sem conexão com a internet. Conecte-se e tente novamente.');
      const neutral = [palette.light, palette.dark].map((theme) => theme.text.secondary);
      expect(neutral).toContain(icon('cloud-off-outline')?.props['color']);
      expect(icon('alert-circle-outline')).toBeNull();
    } finally {
      setOnLine(undefined);
    }

    fireEvent.press(screen.getByRole('button', { name: 'Jogar como convidado' }));
    await waitFor(() => expect(icon('alert-circle-outline')).toBeTruthy());
    expect(icon('cloud-off-outline')).toBeNull();
  });
});
