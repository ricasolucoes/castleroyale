import React from 'react';
import { AccessibilityInfo, ImageBackground, ScrollView, StyleSheet, TextInput } from 'react-native';
import { router } from 'expo-router';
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

const GUEST = 'Jogar como convidado';
const SERVER_ERROR = 'Erro no servidor. Tente novamente em instantes.';
const serverError = () =>
  new ApiError(500, { error: { code: 'SERVER_ERROR', message: 'x', retryable: true } });

/** Every text on screen, in reading order. */
const texts = () =>
  screen.getAllByText(/./).map((node) => ([] as unknown[]).concat(node.props['children']).join(''));

describe('the login screen', () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    jest.mocked(router.push).mockReset();
    render(<LoginScreen />);
  });

  it('names the game, then offers guest play, then the email form', () => {
    expect(screen.getByRole('header', { name: 'Castle Royale' })).toBeTruthy();
    const order = texts();
    const at = [GUEST, 'Já tem conta?', 'E-mail', 'Senha', 'Entrar com e-mail'].map((text) =>
      order.indexOf(text),
    );
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('has guest play as the only filled button', () => {
    const fill = (name: string) => {
      const button = screen.getByRole('button', { name });
      const box = button.children[0] as unknown as { props: { style: object } };
      return (StyleSheet.flatten(box.props.style) as { backgroundColor: string }).backgroundColor;
    };
    const bronze = [palette.light, palette.dark].map((theme) => theme.accent.bronze);
    expect(bronze).toContain(fill(GUEST));
    expect(bronze).not.toContain(fill('Entrar com e-mail'));
  });

  it('offers no Google or Apple while no provider can issue a token', () => {
    expect(screen.queryByText(/Google|Apple/)).toBeNull();
  });

  it('opens the story from a plain text action with a full touch target', () => {
    const story = screen.getByRole('button', { name: 'Ver a história do reino' });
    expect(StyleSheet.flatten(story.props['style']).minHeight).toBeGreaterThanOrEqual(44);
    fireEvent.press(story);
    expect(router.push).toHaveBeenCalledWith('/intro');
  });

  it('covers the whole screen with the art and limits the column', () => {
    const [hero] = screen.UNSAFE_getAllByType(ImageBackground);
    expect(StyleSheet.flatten(hero?.props['style'])).toMatchObject({ width: '100%', height: '100%' });
    const content = StyleSheet.flatten(
      screen.UNSAFE_getByType(ScrollView).props['contentContainerStyle'],
    );
    expect(content).toMatchObject({ width: '100%', maxWidth: 576, alignSelf: 'center' });
  });

  it('goes from the email to the password, and the password submits', async () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus');
    type('E-mail', 'gov@exemplo.com');
    fireEvent(screen.getByLabelText('E-mail'), 'submitEditing');
    expect(focus).toHaveBeenCalledTimes(1);
    expect(mockApiRequest).not.toHaveBeenCalled();

    mockApiRequest.mockRejectedValue(serverError());
    type('Senha', 'senha-ficticia');
    fireEvent(screen.getByLabelText('Senha'), 'submitEditing');
    expect(mockApiRequest.mock.calls[0][0]).toBe('/auth/login');
    await screen.findByText(SERVER_ERROR);
  });

  it('shows and hides the password', () => {
    fireEvent.press(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha').props['secureTextEntry']).toBe(false);
    fireEvent.press(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(screen.getByLabelText('Senha').props['secureTextEntry']).toBe(true);
  });

  it.each([
    ['guest', GUEST, 'Criando sua conta de convidado...', 'Entrar com e-mail'],
    ['email', 'Entrar com e-mail', 'Entrando...', GUEST],
  ])('shows progress only on the %s button, and the error right above it', async (_, own, busy, other) => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    let refuse: (error: Error) => void = () => undefined;
    mockApiRequest.mockReturnValue(new Promise((_resolve, reject) => (refuse = reject)));
    type('E-mail', 'gov@exemplo.com');
    type('Senha', 'senha-ficticia');
    const before = texts().length;
    fireEvent.press(screen.getByRole('button', { name: own }));

    expect(screen.getByRole('button', { name: busy })).toBeDisabled();
    expect(screen.getByRole('button', { name: busy })).toBeBusy();
    expect(screen.queryByText(own)).toBeNull();
    expect(screen.getByRole('button', { name: other })).toBeDisabled();
    expect(screen.getByRole('button', { name: other })).not.toBeBusy();
    // Nothing enters or leaves the card while it waits.
    expect(texts()).toHaveLength(before);

    refuse(serverError());
    await screen.findByText(SERVER_ERROR);
    const order = texts();
    expect(order.indexOf(own) - order.indexOf(SERVER_ERROR)).toBe(1);
    expect(screen.getByRole('alert', { name: SERVER_ERROR })).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(SERVER_ERROR);
    expect(screen.getByRole('button', { name: other })).toBeEnabled();
  });
});
