import React from 'react';
import { ScrollView } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ErrorCode } from '@castleroyale/contracts';
import { CATALOGUES } from '@castleroyale/localization';
import { palette } from '@castleroyale/tooling/design-tokens';

import { ApiError, NetworkError } from '../src/api/client';
import { GuestUpgradeScreen } from '../src/features/auth/components/GuestUpgradeScreen';

const mockApiRequest = jest.fn();
const mockSaveAccountKind = jest.fn();
const mockGetAccountKind = jest.fn();
const mockRouter = {
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(),
};

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/features/auth/SecureStorage', () => ({
  saveAccountKind: (kind: string) => mockSaveAccountKind(kind),
  getAccountKind: () => mockGetAccountKind(),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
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

const apiError = (status: number, code: ErrorCode, details?: Record<string, unknown>) =>
  new ApiError(status, {
    error: { code, message: 'x', retryable: false, ...(details ? { details } : {}) },
  });
const invalidField = (field: string, message: string) =>
  apiError(422, 'VALIDATION_FAILED', { fields: { [field]: [message] } });

const CTA = CATALOGUES['pt-BR'].auth.upgrade_cta;

function submit(email = 'gov@exemplo.com', password = 'senha-ficticia') {
  fireEvent.changeText(screen.getByLabelText('E-mail'), email);
  fireEvent.changeText(screen.getByLabelText('Senha'), password);
  fireEvent.press(screen.getByRole('button', { name: CTA }));
}

const TAKEN = 'Este e-mail já está em uso. Digite outro.';
const LINKED = 'Esta conta já tem um login vinculado.';

const setOnLine = (onLine: boolean | undefined) =>
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });

describe('linking an email to a guest account', () => {
  const log = (['log', 'info', 'warn', 'error'] as const).map((level) =>
    jest.spyOn(console, level),
  );

  beforeEach(() => {
    mockApiRequest.mockReset().mockResolvedValue({});
    mockSaveAccountKind.mockReset().mockResolvedValue(undefined);
    mockGetAccountKind.mockReset().mockResolvedValue('guest');
    Object.values(mockRouter).forEach((fn) => fn.mockReset());
    log.forEach((spy) => spy.mockClear());
    render(<GuestUpgradeScreen />);
  });

  it('confirms the link, records it and leads back to the profile', async () => {
    submit('  gov@exemplo.com ');

    expect(await screen.findByText('Sua conta está protegida.')).toBeTruthy();
    expect(JSON.parse(mockApiRequest.mock.calls[0][1].body)).toEqual({
      email: 'gov@exemplo.com',
      password: 'senha-ficticia',
    });
    expect(mockSaveAccountKind).toHaveBeenCalledWith('email');
    expect(screen.queryByLabelText('Senha')).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Voltar ao perfil' }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/profile');
  });

  it('shows the button at work while it saves', async () => {
    let refuse: (error: Error) => void = () => undefined;
    mockApiRequest.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    submit();

    const saving = await screen.findByRole('button', { name: 'Salvando sua conta...' });
    expect(saving).toBeBusy();
    fireEvent.press(saving);
    expect(mockApiRequest).toHaveBeenCalledTimes(1);

    refuse(new NetworkError('x'));
    const again = await screen.findByRole('button', { name: CTA });
    expect(again).toBeEnabled();
    expect(again).not.toBeBusy();
  });

  it('still confirms when the marker cannot be stored', async () => {
    mockSaveAccountKind.mockRejectedValue(new Error('keychain'));
    submit();

    expect(await screen.findByText('Sua conta está protegida.')).toBeTruthy();
  });

  it('catches a malformed email and a short password before calling the server', () => {
    submit('gov@exemplo', '1234567');

    expect(screen.getByText('Digite um e-mail válido.')).toBeTruthy();
    expect(screen.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeTruthy();
    expect(mockApiRequest).not.toHaveBeenCalled();

    // Fixing one field clears only its own message.
    fireEvent.changeText(screen.getByLabelText('E-mail'), 'gov@exemplo.com');
    expect(screen.queryByText('Digite um e-mail válido.')).toBeNull();
    expect(screen.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeTruthy();
  });

  it.each([
    ['email in use', invalidField('email', 'The email has already been taken.'), TAKEN],
    [
      'email refused by the server format check',
      invalidField('email', 'The email field must be a valid email address.'),
      'Digite um e-mail válido.',
    ],
    [
      'password refused by the server',
      invalidField('password', 'The password field must be at least 8 characters.'),
      'A senha precisa ter pelo menos 8 caracteres.',
    ],
    ['validation without fields', apiError(422, 'VALIDATION_FAILED'), 'Confira os dados e tente novamente.'],
    ['no network', new NetworkError('offline'), 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.'],
    [
      'rate limit',
      apiError(429, 'RATE_LIMITED'),
      'Muitas tentativas. Aguarde um pouco e tente de novo.',
    ],
    [
      'server error',
      apiError(500, 'SERVER_ERROR'),
      'Erro no servidor. Tente novamente em instantes.',
    ],
  ])('explains: %s', async (_name, failure, message) => {
    mockApiRequest.mockRejectedValue(failure);
    submit();

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByText('Sua conta está protegida.')).toBeNull();
    expect(mockSaveAccountKind).not.toHaveBeenCalled();
  });

  it.each([
    ['guest', [['email']]],
    [null, []],
    ['social', []],
  ])('ends on an already linked account, marker %s -> %j', async (kind, saved) => {
    mockGetAccountKind.mockResolvedValue(kind);
    mockApiRequest.mockRejectedValue(apiError(409, 'CONFLICT'));
    submit();

    expect(await screen.findByText(LINKED)).toBeTruthy();
    expect(screen.queryByText('Proteja seu progresso')).toBeNull();
    expect(screen.queryByLabelText('Senha')).toBeNull();
    expect(screen.queryByRole('button', { name: CTA })).toBeNull();
    expect(mockSaveAccountKind.mock.calls).toEqual(saved);

    fireEvent.press(screen.getByRole('button', { name: 'Voltar ao perfil' }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/profile');
  });

  describe('the fixed footer', () => {
    const scrolled = () => within(screen.UNSAFE_getByType(ScrollView));
    /** On screen, and not inside what scrolls. */
    const isFixed = (name: string) =>
      screen.queryByRole('button', { name }) !== null &&
      scrolled().queryByRole('button', { name }) === null;

    it('holds the main action while the fields scroll', () => {
      expect(isFixed(CTA)).toBe(true);
      expect(scrolled().getByLabelText('E-mail')).toBeTruthy();
      expect(scrolled().getByLabelText('Senha')).toBeTruthy();
    });

    it('holds the way back once the account is protected', async () => {
      submit();
      await screen.findByText('Sua conta está protegida.');
      expect(isFixed('Voltar ao perfil')).toBe(true);
    });

    it('holds the way back when the account was already linked', async () => {
      mockApiRequest.mockRejectedValue(apiError(409, 'CONFLICT'));
      submit();
      await screen.findByText(LINKED);
      expect(isFixed('Voltar ao perfil')).toBe(true);
    });

    it('announces a failed request right above the button', async () => {
      const message = 'Erro no servidor. Tente novamente em instantes.';
      mockApiRequest.mockRejectedValue(apiError(500, 'SERVER_ERROR'));
      submit();
      await screen.findByText(message);

      expect(scrolled().queryByText(message)).toBeNull();
      const tree = JSON.stringify(screen.toJSON());
      const positions = ['"Senha"', message, `"${CTA}"`].map((text) =>
        tree.lastIndexOf(text),
      );
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(
        screen.UNSAFE_getAllByProps({ accessibilityLiveRegion: 'polite' }).some(
          (region) => within(region).queryByText(message) !== null,
        ),
      ).toBe(true);
    });

    it('leaves a field error next to its field', async () => {
      mockApiRequest.mockRejectedValue(
        invalidField('email', 'The email has already been taken.'),
      );
      submit();
      await screen.findByText(TAKEN);
      expect(scrolled().getByText(TAKEN)).toBeTruthy();
    });
  });

  it('shows and hides the password', () => {
    expect(screen.getByLabelText('Senha').props['secureTextEntry']).toBe(true);
    fireEvent.press(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha').props['secureTextEntry']).toBe(false);
    fireEvent.press(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(screen.getByLabelText('Senha').props['secureTextEntry']).toBe(true);
  });

  it('goes back, or to the profile when there is nothing behind it', () => {
    mockRouter.canGoBack.mockReturnValueOnce(true);
    fireEvent.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(mockRouter.back).toHaveBeenCalled();

    mockRouter.canGoBack.mockReturnValueOnce(false);
    fireEvent.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/profile');
  });

  it('never logs the password', async () => {
    mockApiRequest.mockRejectedValue(new NetworkError('offline'));
    submit();
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
    await screen.findByText('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');

    expect(JSON.stringify(log.map((spy) => spy.mock.calls))).not.toContain('senha-ficticia');
  });

  it('marks no connection with the neutral cloud, and any other failure with the alert', async () => {
    const icon = (name: string) => screen.queryByTestId(`icon-${name}`, { includeHiddenElements: true });
    mockApiRequest.mockRejectedValue(new NetworkError('x'));
    setOnLine(false);
    try {
      submit();
      await screen.findByText('Sem conexão com a internet. Conecte-se e tente novamente.');
      const neutral = [palette.light, palette.dark].map((theme) => theme.text.secondary);
      expect(neutral).toContain(icon('cloud-off-outline')?.props['color']);
      expect(icon('alert-circle-outline')).toBeNull();
    } finally {
      setOnLine(undefined);
    }

    submit();
    await waitFor(() => expect(icon('alert-circle-outline')).toBeTruthy());
    expect(icon('cloud-off-outline')).toBeNull();
  });
});
