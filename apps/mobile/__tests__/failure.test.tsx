import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { CATALOGUES, SUPPORTED_LOCALES } from '@castleroyale/localization';
import { palette } from '@castleroyale/tooling/design-tokens';
import type { ErrorCode } from '@castleroyale/contracts';

import {
  ApiError,
  apiRequest,
  NetworkError,
  UnexpectedResponseError,
} from '../src/api/client';
import { FailureMessage } from '../src/shared/components/FailureMessage';
import { StaleDataNotice } from '../src/shared/components/StaleDataNotice';
import { describeFailure, errorKey } from '../src/shared/utils/failure';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => 'dark',
}));
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { MaterialCommunityIcons: (props: object) => <View testID="icon" {...props} /> };
});

const apiError = (status: number, code: ErrorCode) =>
  new ApiError(status, { error: { code, message: 'x', retryable: true } });
const icon = () => screen.getByTestId('icon', { includeHiddenElements: true }).props;

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const reportOnLine = (onLine: boolean | undefined) =>
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine } });
afterEach(() => {
  if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
});

describe('what the client throws', () => {
  const realFetch = global.fetch;
  const answer = (body: string, status: number) => {
    global.fetch = jest.fn(async () => ({
      ok: status < 400,
      status,
      json: async () => JSON.parse(body) as unknown,
    })) as unknown as typeof fetch;
  };
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('reads a gateway page as an answer from the server, not as a missing connection', async () => {
    answer('<html><h1>502 Bad Gateway</h1></html>', 502);
    const error: unknown = await apiRequest('/game/city').catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(UnexpectedResponseError);
    expect(error).toMatchObject({ status: 502 });
    expect(describeFailure(error).cause).toBe('server');
  });

  it("keeps the server's own code when it sends one", async () => {
    answer('{"error":{"code":"SERVICE_UNAVAILABLE","message":"x","retryable":true}}', 503);
    const error: unknown = await apiRequest('/game/city').catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);
    expect(errorKey(error)).toBe('errors.SERVICE_UNAVAILABLE');
  });

  it('reads a request without an answer as unreachable', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    const error: unknown = await apiRequest('/game/city').catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(NetworkError);
    expect(describeFailure(error).cause).toBe('unreachable');
  });
});

describe('the cause of a failure', () => {
  it('is the device only when the query is paused or the browser says so', () => {
    const error = new NetworkError('x');

    reportOnLine(undefined);
    expect(describeFailure(error).cause).toBe('unreachable');
    expect(describeFailure(null, true).cause).toBe('offline');
    reportOnLine(true);
    expect(describeFailure(error).cause).toBe('unreachable');
    reportOnLine(false);
    expect(describeFailure(error).cause).toBe('offline');
    expect(errorKey(error)).toBe('errors.offline');
  });

  it('stays with the server when it answered, whatever the browser says', () => {
    reportOnLine(false);
    expect(describeFailure(new UnexpectedResponseError(502)).cause).toBe('server');
    expect(describeFailure(apiError(500, 'SERVER_ERROR')).cause).toBe('server');
  });
});

describe('how it is shown', () => {
  const common = { isRetrying: false, onRetry: jest.fn(), staleMessage: 'Dados antigos.' };

  it('never tells the player to check the connection when the server answered', () => {
    render(<FailureMessage error={new UnexpectedResponseError(502)} onRetry={jest.fn()} />);

    expect(screen.getByText('Não foi possível carregar')).toBeTruthy();
    expect(screen.getByText('Erro no servidor. Tente novamente em instantes.')).toBeTruthy();
    expect(screen.queryByText(/conexão/)).toBeNull();
    expect(icon()).toMatchObject({ name: 'alert-circle-outline', color: palette.dark.danger });
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it.each([
    ['a phone', 412, 915, 14],
    ['a phone on its side', 915, 412, 14],
    ['a tablet', 820, 1180, 18],
  ])('sizes the retry for %s', (_name, width, height, fontSize) => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const size = { width, height, scale: 1, fontScale: 1 };
    Dimensions.set({ window: size, screen: size });
    render(<FailureMessage error={new UnexpectedResponseError(502)} onRetry={jest.fn()} />);

    const label = screen.getByText('Tentar novamente');
    expect(StyleSheet.flatten(label.props['style']).fontSize).toBe(fontSize);
    act(() => Dimensions.set(initial));
  });

  it('offers the retry as the main action of the scene', () => {
    const onRetry = jest.fn();
    render(<FailureMessage error={new UnexpectedResponseError(502)} onRetry={onRetry} />);

    const label = screen.getByText('Tentar novamente');
    expect(StyleSheet.flatten(label.props['style']).color).toBe(palette.dark.text.inverse);
    fireEvent.press(label);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('uses the same neutral icon for no connection on a scene and on a notice', () => {
    const scene = render(<FailureMessage error={null} isPaused onRetry={jest.fn()} />);
    const neutral = { name: 'cloud-off-outline', color: palette.dark.text.secondary };
    expect(screen.getByText('Sem conexão')).toBeTruthy();
    expect(icon()).toMatchObject(neutral);
    scene.unmount();

    render(<StaleDataNotice error={null} isPaused {...common} />);
    expect(screen.getByText('Sem conexão')).toBeTruthy();
    expect(icon()).toMatchObject(neutral);
  });

  const words = () => screen.getAllByText(/./).map((node) => node.props['children'] as unknown);

  it.each([
    ['a gateway page', new UnexpectedResponseError(502)],
    ['a server error', apiError(500, 'SERVER_ERROR')],
  ])('names the server in a few words on a notice about %s, above what may be old', (_case, error) => {
    render(<StaleDataNotice error={error} isPaused={false} {...common} />);

    expect(icon()['name']).toBe('alert-circle-outline');
    expect(words()).toEqual(['Erro no servidor', 'Dados antigos.', 'Atualizar']);
  });

  it("never shortens the server's own reason on a notice", () => {
    render(
      <StaleDataNotice error={apiError(503, 'SERVICE_UNAVAILABLE')} isPaused={false} {...common} />,
    );
    expect(words()).toContain(
      'O jogo está temporariamente indisponível. Tente mais tarde.',
    );
    expect(words()).toContain('Dados antigos.');
  });

  it('says what takes a connection only while the device is known to have none', () => {
    const notice = { ...common, offlineMessage: 'Conecte-se.' };
    // React Native reports nothing: a paused refresh alone keeps what may be old.
    const { rerender } = render(<StaleDataNotice error={null} isPaused {...notice} />);
    expect(words()).toEqual(['Sem conexão', 'Dados antigos.', 'Atualizar']);

    reportOnLine(false);
    rerender(<StaleDataNotice error={null} isPaused={false} {...notice} />);
    expect(words()).toEqual(['Sem conexão', 'Conecte-se.', 'Atualizar']);

    // The missing connection comes before an older answer of the server, which is back with it.
    const failed = <StaleDataNotice error={new UnexpectedResponseError(502)} isPaused={false} {...notice} />;
    rerender(failed);
    expect(words()).toEqual(['Sem conexão', 'Conecte-se.', 'Atualizar']);

    reportOnLine(true);
    rerender(React.cloneElement(failed));
    expect(words()).toEqual(['Erro no servidor', 'Dados antigos.', 'Atualizar']);
  });

  // The detail is a size smaller: "A pesquisa pode ter mudado." has 27 and fits.
  it.each(SUPPORTED_LOCALES)('keeps what takes a connection on one line in %s', (locale) => {
    const { building, technology } = CATALOGUES[locale];
    for (const sentence of [building.upgrade_offline_short, technology.research_offline_short]) {
      expect(sentence.length).toBeGreaterThan(0);
      expect(sentence.length).toBeLessThanOrEqual(27);
    }
  });

  // At 360 pt the text has some 180 pt: about 25 characters of the first line's size.
  it.each(SUPPORTED_LOCALES)('keeps the cause on one line of the notice in %s', (locale) => {
    const { common: shared, failure } = CATALOGUES[locale];
    for (const cause of [shared.offline, failure.unreachable_title, failure.server_notice]) {
      expect(cause.length).toBeGreaterThan(0);
      expect(cause.length).toBeLessThanOrEqual(25);
    }
  });

  it.each([
    [360, 800, [14, 12, 14]],
    [800, 360, [14, 12, 14]],
    [820, 1180, [18, 16, 18]],
  ])('writes the notice one size up only on a tablet: %d x %d', (width, height, sizes) => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const size = { width, height, scale: 1, fontScale: 1 };
    act(() => Dimensions.set({ window: size, screen: size }));
    render(<StaleDataNotice error={null} isPaused {...common} />);
    const written = screen
      .getAllByText(/./)
      .map((node) => StyleSheet.flatten(node.props['style']).fontSize);
    act(() => Dimensions.set(initial));
    expect(written).toEqual(sizes);
  });

  it('takes the margin of the screen it is on', () => {
    const margin = () =>
      StyleSheet.flatten(screen.getByTestId('stale-data-notice').props['style']).paddingHorizontal;
    render(<StaleDataNotice error={null} isPaused {...common} />);
    expect(margin()).toBe(8);
    screen.rerender(<StaleDataNotice error={null} isPaused {...common} margin="lg" />);
    expect(margin()).toBe(16);
  });

  it('keeps the same words on a notice while it retries, with the button busy', () => {
    const onRetry = jest.fn();
    const notice = (isRetrying: boolean) => (
      <StaleDataNotice error={null} isPaused {...common} isRetrying={isRetrying} onRetry={onRetry} />
    );
    render(notice(false));
    const atRest = words();
    expect(atRest).toContain('Atualizar');

    screen.rerender(notice(true));
    expect(words()).toEqual(atRest);
    fireEvent.press(
      screen.getByRole('button', { name: 'Atualizar', busy: true, disabled: true }),
    );
    expect(onRetry).not.toHaveBeenCalled();
  });
});
