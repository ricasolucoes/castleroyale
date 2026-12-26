import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Image, ScrollView } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ErrorCode, WorldOption } from '@castleroyale/contracts';
import { CATALOGUES } from '@castleroyale/localization';
import { palette } from '@castleroyale/tooling/design-tokens';

import { ApiError, NetworkError } from '../src/api/client';
import { OnboardingScreen } from '../src/features/player/components/OnboardingScreen';

const mockApiRequest = jest.fn();
const mockReplace = jest.fn();

let mockLanguageTag = 'pt-BR';

const PHONE = { width: 360, height: 800, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockLanguageTag }] }));
jest.mock('expo-router', () => ({ router: { replace: (path: string) => mockReplace(path) } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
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

function world(name: string, status: WorldOption['status'] = 'open'): WorldOption {
  return {
    id: `id-${name}`,
    code: `code-${name}`,
    name,
    population: 10,
    capacity: 50,
    status,
    has_player: false,
  } as WorldOption;
}

const apiError = (status: number, code: ErrorCode) =>
  new ApiError(status, { error: { code, message: 'x', retryable: false } });

let client: QueryClient;
function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <OnboardingScreen />
    </QueryClientProvider>,
  );
}
const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name},`) });
const enter = () => screen.getByRole('button', { name: 'Entrar no mundo' });
const typeName = (value: string) =>
  fireEvent.changeText(screen.getByLabelText('Nome do governador'), value);

const setOnLine = (onLine: boolean | undefined) =>
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });

describe('onboarding', () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockReplace.mockReset();
  });
  afterEach(() => {
    client.clear();
    mockLanguageTag = 'pt-BR';
  });

  it('names the screen with a header', async () => {
    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora')] });
    open();
    expect(
      await screen.findByRole('header', { name: CATALOGUES['pt-BR'].auth.onboarding_title }),
    ).toBeTruthy();
  });

  it.each([
    ['pt-BR', '1.284 / 5.000 governadores'],
    ['en', '1,284 / 5,000 governors'],
    ['es', '1.284 / 5.000 gobernadores'],
  ])('separates the thousands of a world population in %s', async (languageTag, expected) => {
    mockLanguageTag = languageTag;
    mockApiRequest.mockResolvedValue({
      worlds: [{ ...world('Aurora'), population: 1284, capacity: 5000 }],
    });
    open();

    expect(await screen.findByText(expected)).toBeTruthy();
    expect(radio('Aurora').props['accessibilityLabel']).toContain(expected);
  });

  it.each([
    ['pt-BR', 'Nome do governador', 'De {min} a {max} caracteres.'],
    ['en', 'Governor name', '{min} to {max} characters.'],
    ['es', 'Nombre del gobernador', 'De {min} a {max} caracteres.'],
  ])('states under the name the limits of the contract in %s', async (languageTag, label, hint) => {
    const spec = readFileSync(join(__dirname, '../../../packages/contracts/openapi.yaml'), 'utf8');
    const operation = spec.slice(spec.indexOf('operationId: gameWorldSelect'));
    const [, min = '', max = ''] = /minLength: (\d+)\s+maxLength: (\d+)/.exec(operation) ?? [];
    const expected = hint.replace('{min}', min).replace('{max}', max);

    mockLanguageTag = languageTag;
    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora')] });
    open();

    expect(await screen.findByText(expected)).toBeTruthy();
    expect(screen.getByLabelText(label).props['accessibilityHint']).toBe(expected);
  });

  it('says what is missing until there is a name and a world', async () => {
    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora'), world('Boreal')] });
    open();

    expect(await screen.findByText('Digite o nome e escolha um mundo aberto.')).toBeTruthy();
    expect(enter()).toBeDisabled();

    typeName('Aureliano');
    expect(screen.getByText('Escolha um mundo aberto.')).toBeTruthy();

    typeName('  ');
    fireEvent.press(radio('Boreal'));
    expect(screen.getByText('Digite o nome do governador.')).toBeTruthy();

    typeName('Aureliano');
    expect(enter()).toBeEnabled();
    fireEvent.press(enter());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(tabs)/city'));
    expect(mockApiRequest.mock.calls[1][0]).toBe('/game/worlds/id-Boreal/select');
  });

  it('marks the chosen world with an icon and the checked state, not only colour', async () => {
    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora'), world('Boreal')] });
    open();

    await screen.findByText('Aurora');
    expect(screen.queryByTestId('icon-check-circle')).toBeNull();
    fireEvent.press(radio('Aurora'));
    expect(screen.getAllByTestId('icon-check-circle')).toHaveLength(1);
    expect(radio('Aurora')).toBeChecked();
    expect(radio('Boreal')).not.toBeChecked();
  });

  it('starts with the only open world chosen and the others unavailable', async () => {
    mockApiRequest.mockResolvedValue({
      worlds: [world('Aurora'), world('Boreal', 'full'), world('Cinzas', 'closed')],
    });
    open();

    await screen.findByText('Aurora');
    expect(radio('Aurora')).toBeChecked();
    expect(radio('Boreal')).toBeDisabled();
    expect(radio('Cinzas')).toBeDisabled();
    expect(screen.getByText('Lotado')).toBeTruthy();
    expect(screen.getByText('Fechado')).toBeTruthy();
    expect(screen.getByTestId('icon-account-group')).toBeTruthy();
    expect(screen.getByTestId('icon-lock')).toBeTruthy();
    expect(screen.queryByText('code-Aurora')).toBeNull();
    expect(screen.getByText('Digite o nome do governador.')).toBeTruthy();
  });

  it('offers a retry, and no way in, when the list is empty', async () => {
    mockApiRequest.mockResolvedValueOnce({ worlds: [] });
    open();

    expect(await screen.findByText('Nenhum mundo disponível')).toBeTruthy();
    expect(screen.queryByTestId('icon-alert-circle-outline')).toBeNull();
    expect(screen.queryByText('Entrar no mundo')).toBeNull();

    mockApiRequest.mockResolvedValueOnce({ worlds: [world('Aurora')] });
    fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Aurora')).toBeTruthy();
  });

  it('offers a retry, and no way in, when no world is open', async () => {
    mockApiRequest.mockResolvedValue({ worlds: [world('Boreal', 'full')] });
    open();

    expect(await screen.findByText('Nenhum mundo aberto no momento.')).toBeTruthy();
    expect(screen.getByText('Boreal')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
    expect(screen.queryByText('Entrar no mundo')).toBeNull();
  });

  it('shows text while loading, and tells no network from a server error', async () => {
    mockApiRequest.mockRejectedValueOnce(new NetworkError('offline'));
    open();
    expect(screen.getByText('Buscando mundos...')).toBeTruthy();
    expect(await screen.findByText('Não foi possível conectar')).toBeTruthy();

    mockApiRequest.mockRejectedValueOnce(apiError(500, 'SERVER_ERROR'));
    fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(
      await screen.findByText('Erro no servidor. Tente novamente em instantes.'),
    ).toBeTruthy();
  });

  it('shows the retry at work while it asks again', async () => {
    mockApiRequest.mockResolvedValueOnce({ worlds: [] });
    open();
    await screen.findByText('Nenhum mundo disponível');

    let answer: (list: object) => void = () => undefined;
    mockApiRequest.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    const asking = await screen.findByRole('button', { name: 'Buscando mundos...' });
    expect(asking).toBeBusy();
    expect(asking).toBeDisabled();

    answer({ worlds: [world('Aurora')] });
    expect(await screen.findByText('Aurora')).toBeTruthy();
  });

  it('shows the button at work on the way in, but not while something is missing', async () => {
    mockApiRequest.mockResolvedValueOnce({ worlds: [world('Aurora')] });
    open();
    await screen.findByText('Aurora');
    expect(enter()).toBeDisabled();
    expect(enter()).not.toBeBusy();

    typeName('Aureliano');
    let refuse: (error: Error) => void = () => undefined;
    mockApiRequest.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject)));
    fireEvent.press(enter());
    const entering = await screen.findByRole('button', { name: 'Fundando sua cidade...' });
    expect(entering).toBeBusy();
    expect(entering).toBeDisabled();

    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora')] });
    refuse(new NetworkError('x'));
    await waitFor(() => expect(enter()).toBeEnabled());
    expect(enter()).not.toBeBusy();
  });

  it('drops a world that filled up on the way in', async () => {
    mockApiRequest.mockResolvedValueOnce({ worlds: [world('Aurora'), world('Boreal')] });
    open();
    await screen.findByText('Aurora');
    typeName('Aureliano');
    fireEvent.press(radio('Aurora'));

    mockApiRequest.mockRejectedValueOnce(apiError(409, 'WORLD_FULL'));
    mockApiRequest.mockResolvedValueOnce({
      worlds: [world('Aurora', 'full'), world('Boreal'), world('Cinzas')],
    });
    fireEvent.press(enter());

    expect(await screen.findByText('Este mundo está lotado.')).toBeTruthy();
    await waitFor(() => expect(radio('Aurora')).toBeDisabled());
    expect(enter()).toBeDisabled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('marks no connection with the neutral cloud, and any other failure with the alert', async () => {
    const icon = (name: string) => screen.queryByTestId(`icon-${name}`, { includeHiddenElements: true });
    mockApiRequest.mockResolvedValueOnce({ worlds: [world('Aurora')] });
    open();
    await screen.findByText('Aurora');
    typeName('Aureliano');
    mockApiRequest.mockRejectedValue(new NetworkError('x'));
    setOnLine(false);
    try {
      fireEvent.press(enter());
      await screen.findByText('Sem conexão com a internet. Conecte-se e tente novamente.');
      const neutral = [palette.light, palette.dark].map((theme) => theme.text.secondary);
      expect(neutral).toContain(icon('cloud-off-outline')?.props['color']);
      expect(icon('alert-circle-outline')).toBeNull();
    } finally {
      setOnLine(undefined);
    }

    fireEvent.press(enter());
    await waitFor(() => expect(icon('alert-circle-outline')).toBeTruthy());
    expect(icon('cloud-off-outline')).toBeNull();
  });
});

describe('onboarding, phone and tablet', () => {
  const scrolled = () => within(screen.UNSAFE_getByType(ScrollView));

  beforeEach(() => {
    mockApiRequest.mockReset();
  });
  afterEach(() => {
    client.clear();
    mockWindow = PHONE;
  });

  it('keeps the button of a phone in the footer, out of what scrolls', async () => {
    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora')] });
    open();
    await screen.findByText('Aurora');
    expect(scrolled().getByText('Aurora')).toHaveStyle({ fontSize: 18 });
    expect(scrolled().queryByText('Entrar no mundo')).toBeNull();
    expect(screen.getByText('Entrar no mundo')).toHaveStyle({ fontSize: 14 });
    expect(screen.getByLabelText('Nome do governador')).toHaveStyle({ fontSize: 16 });
  });

  it.each([
    ['a phone', PHONE, 328],
    ['a tablet', TABLET, 688],
  ])('opens %s with the realm, for the eye only, until something else needs the room', async (_name, size, width) => {
    mockWindow = size;
    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora')] });
    open();
    await screen.findByText('Aurora');
    expect(screen.queryByTestId('onboarding-art')).toBeNull();
    const art = screen.getByTestId('onboarding-art', { includeHiddenElements: true });
    const leave = (height: number) =>
      fireEvent(art, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });

    leave(1000);
    const whole = screen.UNSAFE_getByType(Image).props['style'].height;
    leave(120);
    expect(screen.UNSAFE_getByType(Image).props['style'].height).toBeLessThan(whole);
    // The keyboard is open, or the text is large.
    leave(0);
    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
  });

  it('puts the worlds, what is missing and the button of a tablet in one group', async () => {
    mockWindow = TABLET;
    mockApiRequest.mockResolvedValue({ worlds: [world('Aurora'), world('Boreal', 'full')] });
    open();
    await screen.findByText('Aurora');
    expect(scrolled().getByText('Aurora')).toHaveStyle({ fontSize: 24, fontWeight: '600' });
    expect(scrolled().getByText('Entrar no mundo')).toHaveStyle({ fontSize: 18 });
    expect(scrolled().getByText('Digite o nome do governador.')).toHaveStyle({ fontSize: 18 });
    expect(scrolled().getByText('Lotado')).toHaveStyle({ fontSize: 16 });
    expect(JSON.stringify(screen.toJSON())).not.toContain('borderTopWidth');

    typeName('Aureliano');
    expect(screen.queryByText('Digite o nome do governador.')).toBeNull();
    // Its line stays, so the button does not move.
    expect(JSON.stringify(screen.toJSON())).toContain('"minHeight":32,"justifyContent":"flex-end"');

    mockApiRequest.mockRejectedValue(apiError(500, 'SERVER_ERROR'));
    fireEvent.press(enter());
    expect(
      await scrolled().findByText('Erro no servidor. Tente novamente em instantes.'),
    ).toBeTruthy();
  });

  it('keeps the retry of a tablet in the group when no world is open', async () => {
    mockWindow = TABLET;
    mockApiRequest.mockResolvedValue({ worlds: [world('Boreal', 'full')] });
    open();
    await screen.findByText('Nenhum mundo aberto no momento.');
    expect(scrolled().getByText('Nenhum mundo aberto no momento.')).toBeTruthy();
    expect(scrolled().getByText('Tentar novamente')).toHaveStyle({ fontSize: 18 });
  });

  it.each([
    ['a phone', PHONE, 14],
    ['a tablet', TABLET, 18],
  ])('sizes the retry of %s when there is no world at all', async (_name, size, fontSize) => {
    mockWindow = size;
    mockApiRequest.mockResolvedValue({ worlds: [] });
    open();
    expect(await screen.findByText('Tentar novamente')).toHaveStyle({ fontSize });
  });
});
