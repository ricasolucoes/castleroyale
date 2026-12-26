import React from 'react';
import { AccessibilityInfo, Dimensions, ImageBackground, ScrollView, StyleSheet, TextInput } from 'react-native';
import { router } from 'expo-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { ApiError, NetworkError } from '../src/api/client';
import { LoginScreen } from '../src/features/auth/components/LoginScreen';

let mockScheme: ThemeName = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

const mockApiRequest = jest.fn();
const mockSaveTokens = jest.fn();
const mockClearTokens = jest.fn();
const mockKnownAccount = jest.fn<boolean | undefined, []>(() => false);
const mockHasAccount = jest.fn(async () => false);
const mockAccountKind = jest.fn<Promise<string | null>, []>(async () => null);

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
let mockTopInset = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: mockTopInset, right: 0, bottom: 0, left: 0 }),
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
  knownStoredAccount: () => mockKnownAccount(),
  hasStoredAccount: () => mockHasAccount(),
  getAccountKind: () => mockAccountKind(),
  saveTokens: (...tokens: string[]) => mockSaveTokens(...tokens),
  clearTokens: () => mockClearTokens(),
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

  it('says what is missing again at each attempt', () => {
    const queue = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockClear().mockReturnValue();
    fireEvent.press(signIn());
    fireEvent.press(signIn());
    expect(queue.mock.calls.map(([text]) => text)).toEqual([
      BAD_EMAIL,
      NO_PASSWORD,
      BAD_EMAIL,
      NO_PASSWORD,
    ]);
    queue.mockRestore();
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
    expect(await screen.findByText('E-mail ou senha incorretos. Confira e tente de novo.')).toBeTruthy();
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

/** The brightest pixel of `gate.jpg` above the line where the plate comes in. */
const BRIGHTEST_SKY = '#53434E';

describe.each(['light', 'dark'] as const)('the art behind the title in the %s theme', (theme) => {
  beforeEach(() => {
    mockScheme = theme;
    render(<LoginScreen />);
  });
  afterEach(() => {
    mockScheme = 'light';
    mockTopInset = 0;
  });

  const channels = (hex: string) =>
    [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  const luminance = (rgb: number[]) =>
    rgb.reduce((sum, value, index) => {
      const channel = value / 255;
      const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      return sum + [0.2126, 0.7152, 0.0722][index]! * linear;
    }, 0);

  const ratio = (a: number[], b: number[]) => {
    const pair = [luminance(a), luminance(b)];
    return (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
  };
  const styleOf = (node: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(node.props['style'] as object) as Record<string, unknown>;
  const colorOf = (text: string) => styleOf(screen.getByText(text))['color'] as string;
  const IDENTITY = ['Castle Royale', 'Ver a história do reino'];
  const HIDDEN = { includeHiddenElements: true };

  it('keeps the title and the link light, and the form in the theme of the device', () => {
    for (const text of IDENTITY) expect(colorOf(text)).toBe(palette.dark.text.primary);
    expect(colorOf('Já tem conta?')).toBe(palette[theme].text.secondary);
  });

  it('has AA over the brightest pixel of the sky, with nothing over the art', () => {
    for (const text of IDENTITY) {
      expect(ratio(channels(colorOf(text)), channels(BRIGHTEST_SKY))).toBeGreaterThanOrEqual(4.5);
    }
    expect(screen.UNSAFE_getByType(ImageBackground).props['children']).toBeUndefined();
    // The same dark shows before the art loads.
    expect(styleOf(screen.getByTestId('login-backdrop', HIDDEN))['backgroundColor']).toBe(
      palette.dark.bg.base,
    );
  });

  // The link has 14 of room on each side in its touch target. `art` is the height it gets.
  it.each([
    ['fits as it is', { width: 360, height: 800 }, 0, 188, 800, false],
    ['fits in a tablet', { width: 820, height: 1180 }, 0, 188, 1180, false],
    ['is pushed down by a status bar', { width: 360, height: 800 }, 54, 188, 900, false],
    ['is in large text', { width: 360, height: 800 }, 0, 306, 800, true],
    ['is in a low window', { width: 800, height: 360 }, 0, 188, 360, true],
  ])('keeps the castle from behind the title when it %s', (_case, frame, inset, height, art, hasPlate) => {
    mockTopInset = inset;
    screen.rerender(<LoginScreen />);
    const layout = (box: object) => ({ nativeEvent: { layout: { x: 0, y: 0, ...box } } });
    fireEvent(screen.getByTestId('login-backdrop', HIDDEN), 'layout', layout(frame));
    fireEvent(screen.getByTestId('login-identity'), 'layout', layout({ height }));
    fireEvent(screen.getByText('Ver a história do reino'), 'layout', layout({ y: 14 }));

    expect(styleOf(screen.UNSAFE_getByType(ImageBackground))['height']).toBeCloseTo(art);
    const plate = screen.queryByTestId('login-plate');
    expect(Boolean(plate)).toBe(hasPlate);
    if (plate) {
      const { backgroundColor, opacity } = styleOf(plate);
      expect(opacity).toBeUndefined();
      for (const text of IDENTITY) {
        const pair = [colorOf(text), backgroundColor as string].map(channels);
        expect(ratio(pair[0]!, pair[1]!)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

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

describe('the account on the device', () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockSaveTokens.mockReset();
    mockClearTokens.mockReset();
    jest.mocked(router.replace).mockReset();
    render(<LoginScreen />);
  });

  it.each([
    [
      'the server refuses the password',
      new ApiError(401, { error: { code: 'INVALID_CREDENTIALS', message: 'x', retryable: false } }),
    ],
    ['there is no answer', new NetworkError('x')],
  ])('is left alone when %s', async (_case, error) => {
    mockApiRequest.mockRejectedValue(error);
    type('E-mail', 'gov@exemplo.com');
    type('Senha', 'senha-ficticia');
    fireEvent.press(signIn());

    await screen.findByRole('alert');
    expect(mockSaveTokens).not.toHaveBeenCalled();
    expect(mockClearTokens).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('stays when what follows the sign-in fails, and the opening takes over', async () => {
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === '/game/worlds') throw new NetworkError('x');
      return { access_token: 'a', refresh_token: 'r' };
    });
    fireEvent.press(screen.getByRole('button', { name: GUEST }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(mockSaveTokens).toHaveBeenCalledWith('a', 'r');
    expect(mockClearTokens).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();

    // A second press before the screen leaves must not create a second guest.
    fireEvent.press(screen.getByRole('button', { name: 'Criando sua conta de convidado...' }));
    expect(mockApiRequest.mock.calls.filter(([path]) => path === '/auth/guest')).toHaveLength(1);
  });
});

describe('two presses before the screen renders again', () => {
  const sent = (path: string) => mockApiRequest.mock.calls.filter(([called]) => called === path);
  // In one `act`, nothing renders between them.
  const pressTwice = (first: string, second = first) => {
    const presses = [first, second].map(
      (name) => screen.getByRole('button', { name }).props['onClick'] as (event: object) => void,
    );
    return act(async () => presses.forEach((press) => press({ stopPropagation: () => undefined })));
  };

  beforeEach(() => {
    mockApiRequest.mockReset().mockRejectedValue(serverError());
    mockKnownAccount.mockReturnValue(false);
    render(<LoginScreen />);
    type('E-mail', 'gov@exemplo.com');
    type('Senha', 'senha-ficticia');
  });
  afterEach(() => mockKnownAccount.mockReturnValue(false));

  it.each([
    ['guest', GUEST, '/auth/guest'],
    ['email', 'Entrar com e-mail', '/auth/login'],
  ])('send one %s request, and a failure allows another', async (_method, name, path) => {
    await pressTwice(name);
    expect(sent(path)).toHaveLength(1);

    await screen.findByText(SERVER_ERROR);
    await pressTwice(name);
    expect(sent(path)).toHaveLength(2);
  });

  it('send only the first of two methods', async () => {
    await pressTwice(GUEST, 'Entrar com e-mail');
    expect(mockApiRequest.mock.calls.map(([path]) => path)).toEqual(['/auth/guest']);
  });

  it('send only the first while the device is still being read', async () => {
    mockKnownAccount.mockReturnValue(undefined);
    await pressTwice(GUEST, 'Entrar com e-mail');
    expect(mockApiRequest.mock.calls.map(([path]) => path)).toEqual(['/auth/guest']);
  });

  it('create one guest from the confirmation', async () => {
    mockKnownAccount.mockReturnValue(true);
    fireEvent.press(screen.getByRole('button', { name: GUEST }));
    await screen.findByTestId('new-guest-confirm');
    await pressTwice('Criar mesmo assim');
    expect(sent('/auth/guest')).toHaveLength(1);
  });
});

describe('with an account stored on the device', () => {
  const RETURN = 'Voltar para a conta guardada';
  const WARNING = /substitui a que está guardada neste aparelho/;
  const guests = () => mockApiRequest.mock.calls.filter(([path]) => path === '/auth/guest');
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
  const fill = (name: string) => {
    const box = screen.getByRole('button', { name }).children[0] as unknown as {
      props: { style: object };
    };
    return (StyleSheet.flatten(box.props.style) as { backgroundColor: string }).backgroundColor;
  };

  beforeEach(() => {
    mockApiRequest.mockReset().mockImplementation(async (path: string) =>
      path === '/game/worlds' ? { worlds: [] } : { access_token: 'a', refresh_token: 'r' },
    );
    mockSaveTokens.mockReset();
    jest.mocked(router.replace).mockReset();
    mockKnownAccount.mockReturnValue(true);
    mockHasAccount.mockResolvedValue(true);
  });
  afterEach(() => {
    mockKnownAccount.mockReturnValue(false);
    mockHasAccount.mockResolvedValue(false);
  });

  it('has going back to it as the only filled button, from the first frame', async () => {
    render(<LoginScreen />);
    const bronze = [palette.light, palette.dark].map((theme) => theme.accent.bronze);
    expect(bronze).toContain(fill(RETURN));
    expect(bronze).not.toContain(fill(GUEST));
    expect(bronze).not.toContain(fill('Entrar com e-mail'));

    press(RETURN);
    expect(router.replace).toHaveBeenCalledWith('/');
    await waitFor(() => expect(mockApiRequest).not.toHaveBeenCalled());
  });

  it('creates another guest only after saying what it costs', async () => {
    render(<LoginScreen />);
    press(GUEST);
    expect(await screen.findByText(/perde a cidade dela para sempre/)).toBeTruthy();
    press('Cancelar');
    expect(screen.queryByTestId('new-guest-confirm')).toBeNull();
    expect(mockApiRequest).not.toHaveBeenCalled();

    press(GUEST);
    await screen.findByTestId('new-guest-confirm');
    press('Criar mesmo assim');
    expect(screen.queryByTestId('new-guest-confirm')).toBeNull();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/onboarding'));
    expect(guests()).toHaveLength(1);
    expect(mockSaveTokens).toHaveBeenCalledWith('a', 'r');
  });

  it('has cancelling as the only safe way out, filled, and creating another last and set apart', async () => {
    render(<LoginScreen />);
    press(GUEST);
    const sheet = within(await screen.findByTestId('new-guest-confirm'));
    const buttons = sheet.getAllByRole('button');
    const bronze = [palette.light, palette.dark].map((theme) => theme.accent.bronze);
    const isFilled = buttons.map((node) => {
      const box = node.children[0] as unknown as { props: { style: object } };
      return bronze.includes(
        (StyleSheet.flatten(box.props.style) as { backgroundColor: string }).backgroundColor,
      );
    });

    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveTextContent('Cancelar');
    expect(buttons[1]).toHaveTextContent('Criar mesmo assim');
    expect(isFilled).toEqual([true, false]);
    expect(StyleSheet.flatten(buttons[1]!.props['style']).marginTop).toBeGreaterThan(0);
  });

  it.each([
    ['guest', async () => 'guest', /conta de convidado guardada.*perde a cidade dela para sempre/],
    ['email', async () => 'email', /Para voltar à cidade dela, entre com o e-mail e a senha/],
    ['social', async () => 'social', /Se a guardada não tiver um login vinculado/],
    ['unknown', async () => null, /Se a guardada não tiver um login vinculado/],
    ['unreadable', () => Promise.reject(new Error('x')), /Se a guardada não tiver um login vinculado/],
  ])('says what replacing a %s account costs', async (_kind, read, copy) => {
    mockAccountKind.mockImplementationOnce(read);
    render(<LoginScreen />);
    press(GUEST);
    const sheet = within(await screen.findByTestId('new-guest-confirm'));
    expect(sheet.getByText(copy)).toBeTruthy();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['a phone', 360, 800, 14],
    ['a tablet', 820, 1180, 18],
  ])('sizes the buttons and the labels of the card for %s', (_name, width, height, size) => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const shown = { width, height, scale: 1, fontScale: 1 };
    Dimensions.set({ window: shown, screen: shown });
    render(<LoginScreen />);
    for (const text of [RETURN, GUEST, 'Entrar com e-mail', 'E-mail', 'Senha', 'Já tem conta?']) {
      expect(screen.getByText(text)).toHaveStyle({ fontSize: size });
    }
    screen.unmount();
    Dimensions.set(initial);
  });

  it('says beside the form that an email replaces it, and signs in directly', async () => {
    render(<LoginScreen />);
    expect(screen.getByText(WARNING)).toBeTruthy();
    type('E-mail', 'gov@exemplo.com');
    type('Senha', 'senha-ficticia');
    fireEvent.press(signIn());
    await waitFor(() => expect(mockSaveTokens).toHaveBeenCalledWith('a', 'r'));
    expect(screen.queryByTestId('new-guest-confirm')).toBeNull();
  });

  it('never creates a guest over an account the screen has not read yet', async () => {
    mockKnownAccount.mockReturnValue(undefined);
    let answer!: (isStored: boolean) => void;
    mockHasAccount.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(<LoginScreen />);
    expect(screen.queryByText(RETURN)).toBeNull();

    press(GUEST);
    answer(true);
    expect(await screen.findByTestId('new-guest-confirm')).toBeTruthy();
    expect(mockApiRequest).not.toHaveBeenCalled();
    expect(screen.getByText(RETURN, { includeHiddenElements: true })).toBeTruthy();
  });

  it('asks even when the account came after the screen', async () => {
    mockKnownAccount.mockReturnValue(false);
    mockHasAccount.mockResolvedValue(false);
    render(<LoginScreen />);
    await waitFor(() => expect(screen.queryByText(RETURN)).toBeNull());
    mockKnownAccount.mockReturnValue(true);
    press(GUEST);
    expect(await screen.findByTestId('new-guest-confirm')).toBeTruthy();
    expect(guests()).toHaveLength(0);
  });
});

it('shows nothing about a stored account when there is none', async () => {
  render(<LoginScreen />);
  await waitFor(() => expect(mockHasAccount).toHaveBeenCalled());
  expect(screen.queryByText('Voltar para a conta guardada')).toBeNull();
  expect(screen.queryByText(/guardada neste aparelho/)).toBeNull();
});

describe('the one filled button', () => {
  const RETURN = 'Voltar para a conta guardada';
  const EMAIL = 'Entrar com e-mail';
  const bronze = [palette.light, palette.dark].map((theme) => theme.accent.bronze);
  const boxOf = (button: ReturnType<typeof signIn>) =>
    (StyleSheet.flatten(
      (button.children[0] as unknown as { props: { style?: object } }).props.style,
    ) ?? {}) as Record<string, unknown>;
  /** Names of the filled buttons, in reading order. */
  const filled = () =>
    screen
      .getAllByRole('button')
      .filter((button) => typeof button.children[0] === 'object')
      .filter((button) => bronze.includes(boxOf(button)['backgroundColor'] as string))
      .map((button) => {
        const [title] = within(button).getAllByText(/./);
        return title?.props['children'] as string;
      });
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

  beforeEach(() => mockApiRequest.mockReset());
  afterEach(() => {
    mockKnownAccount.mockReturnValue(false);
    mockHasAccount.mockResolvedValue(false);
  });

  describe.each([
    ['without a stored account', false, GUEST],
    ['with a stored account', true, RETURN],
  ])('%s', (_case, isStored, initial) => {
    beforeEach(async () => {
      mockKnownAccount.mockReturnValue(isStored);
      mockHasAccount.mockResolvedValue(isStored);
      render(<LoginScreen />);
      await act(async () => undefined);
    });

    it.each(['E-mail', 'Senha'])('is the email one while %s has text', (label) => {
      expect(filled()).toEqual([initial]);
      type(label, 'x');
      expect(filled()).toEqual([EMAIL]);
      type(label, '');
      expect(filled()).toEqual([initial]);
    });

    it('is the email one while a field has an error', () => {
      press(EMAIL);
      expect(screen.getByText(BAD_EMAIL)).toBeTruthy();
      expect(filled()).toEqual([EMAIL]);
    });

    it('is the email one while it sends and after it fails', async () => {
      let refuse: (error: Error) => void = () => undefined;
      mockApiRequest.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
      type('E-mail', 'gov@exemplo.com');
      type('Senha', 'senha-ficticia');
      press(EMAIL);
      expect(filled()).toEqual(['Entrando...']);

      refuse(serverError());
      await screen.findByText(SERVER_ERROR);
      expect(filled()).toEqual([EMAIL]);
    });

    it('is the guest one after it fails, even with an email typed', async () => {
      mockApiRequest.mockRejectedValue(serverError());
      type('E-mail', 'gov@exemplo.com');
      press(GUEST);
      if (isStored) {
        await screen.findByTestId('new-guest-confirm');
        press('Criar mesmo assim');
      }
      await screen.findByText(SERVER_ERROR);
      expect(filled()).toEqual([GUEST]);

      type('E-mail', 'gov@exemplo.com.br');
      expect(filled()).toEqual([EMAIL]);
    });
  });

  it('changes only colours, on the same field and in the same order', () => {
    render(<LoginScreen />);
    const shape = () =>
      [GUEST, EMAIL].map((name) => {
        const { backgroundColor, borderColor, ...rest } = boxOf(
          screen.getByRole('button', { name }),
        );
        expect(backgroundColor).not.toBe(undefined);
        expect(borderColor).not.toBe(undefined);
        return rest;
      });
    const before = { shape: shape(), texts: texts() };
    const field = screen.UNSAFE_getAllByType(TextInput)[0]?.instance;

    expect(field).toBeTruthy();

    type('E-mail', 'gov@exemplo.com');
    expect({ shape: shape(), texts: texts() }).toEqual(before);
    // The same instance: a field mounted again would lose the focus.
    expect(screen.UNSAFE_getAllByType(TextInput)[0]?.instance).toBe(field);
  });

  it('locks both fields while it waits', async () => {
    let refuse: (error: Error) => void = () => undefined;
    mockApiRequest.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    render(<LoginScreen />);
    press(GUEST);
    for (const label of ['E-mail', 'Senha']) {
      expect(screen.getByLabelText(label).props['editable']).toBe(false);
    }
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toBeDisabled();

    refuse(serverError());
    await screen.findByText(SERVER_ERROR);
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toBeEnabled();
  });
});
