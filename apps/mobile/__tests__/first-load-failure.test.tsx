import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { apiRequest, NetworkError, UnexpectedResponseError } from '../src/api/client';
import { ResourceBar } from '../src/features/economy/components/ResourceBar';
import { WorldMap as WorldMapWeb } from '../src/features/world/components/WorldMap.web';
import CityScreen from '../app/(tabs)/city';
import MilitaryScreen from '../app/(tabs)/military';
import WorldScreen from '../app/(tabs)/world';
import TechnologyTreeScreen from '../app/technology';

let mockFocus: () => void = () => undefined;

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    router: { navigate: jest.fn(), canGoBack: () => true, back: jest.fn() },
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      useEffect(effect, [effect]);
    },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));
jest.mock('../src/features/city/realtime/useCityRealtime', () => ({ useCityRealtime: jest.fn() }));
jest.mock('../src/features/world/data/WorldRegionCache', () => ({
  readWorldRegion: () => null,
  writeWorldRegion: jest.fn(),
}));

// What each screen draws with data has its own suite.
function mockLoaded() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return <Text>loaded</Text>;
}
jest.mock('../src/features/city/components/CityScene', () => ({ CityScene: () => mockLoaded() }));
jest.mock('../src/features/military/components/Garrison', () => ({ Garrison: () => mockLoaded() }));
jest.mock('../src/features/world/components/WorldMap', () => ({ WorldMap: () => mockLoaded() }));
jest.mock('@shopify/react-native-skia/lib/module/web', () => ({ LoadSkiaWeb: jest.fn() }));
jest.mock('../src/features/world/components/CastleFigure', () => ({ CastleFigure: () => null }));
jest.mock('../src/features/world/components/WorldArtGallery', () => ({ WorldArtGallery: () => null }));
jest.mock('../src/features/world/components/WorldTileDetailSheet', () => ({
  WorldTileDetailSheet: () => null,
}));
jest.mock('../src/features/technology/components/TechnologyDetailSheet', () => ({
  TechnologyDetailSheet: () => null,
}));

const AMOUNTS = { food: 1, wood: 1, stone: 1, iron: 1, gold: 1 };
const CITY = {
  city: { id: 'c' },
  realtime: null,
  resources: { current: AMOUNTS, capacity: AMOUNTS, rate: AMOUNTS },
};
const WORLD = {
  world: { id: 'w', name: 'Aurora' },
  center: { x: 0, y: 0 },
  radius: 4,
  cities: [{ id: 'c', x: 0, y: 0, is_player_city: true }],
};
const TERRAIN = { world: { id: 'w' }, tiles: [{ id: 't', x: 0, y: 0, terrain: 'plains' }] };
const TECHNOLOGIES = { technologies: [], research: null, server_time: new Date(0).toISOString() };

const SERVER = 'Erro no servidor. Tente novamente em instantes.';
const UNREACHABLE = 'Não foi possível conectar';
const OFFLINE = 'Sem conexão';
const serverError = () => new UnexpectedResponseError(500);
const noAnswer = () => new NetworkError('x');

const LOADING = /^(Abrindo os portões|Desenhando o mapa|Carregando)/;

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const pass = (ms = 1) => act(() => jest.advanceTimersByTimeAsync(ms));
const button = () => screen.getByRole('button', { name: 'Tentar novamente' });
const has = (text: string | RegExp) => screen.queryAllByText(text).length > 0;

/** What the server does with the request under test. The others get no answer. */
let respond: () => Promise<unknown>;
const never = () => new Promise<never>(() => undefined);
let asked: string;
const attempts = () => request.mock.calls.filter(([path]) => path.startsWith(asked)).length;

let client: QueryClient;
const tree = (element: React.ReactElement) => (
  <QueryClientProvider client={client}>{element}</QueryClientProvider>
);
async function open(element: React.ReactElement, path: string, queries: object = { retry: false }) {
  asked = path;
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, ...queries } } });
  render(tree(element));
  await pass();
}

beforeEach(() => {
  jest.useFakeTimers();
  request.mockReset();
  request.mockImplementation((path) => {
    if (path.startsWith(asked)) return respond();
    return path === '/game/world' ? Promise.resolve(WORLD) : never();
  });
});
afterEach(() => {
  client.clear();
  act(() => onlineManager.setOnline(true));
  act(() => focusManager.setFocused(undefined));
  jest.useRealTimers();
});

const wait = () => pass(30_000);
const focus = async () => {
  act(() => mockFocus());
  await pass();
};

describe.each([
  ['the city, every 30 s', <CityScreen key="c" />, '/game/city', CITY, 'loaded', wait],
  [
    'research, every 30 s',
    <TechnologyTreeScreen key="t" />,
    '/game/technologies',
    TECHNOLOGIES,
    'Nenhuma tecnologia disponível ainda.',
    wait,
  ],
  ['a tab, on focus', <MilitaryScreen key="m" />, '/game/military', {}, 'loaded', focus],
  ['the world, on focus', <WorldScreen key="w" />, '/game/world', WORLD, 'Aurora', focus],
])('%s, after a first load that failed', (_name, element, path, data, content, askAgain) => {
  beforeEach(async () => {
    respond = never;
    await open(element, path);
    expect(has(LOADING)).toBe(true);
    screen.unmount();
    client.clear();

    respond = () => Promise.reject(serverError());
    await open(element, path);
    expect(has(SERVER)).toBe(true);
  });

  it('asks again in silence, with the same message and button, until there is data', async () => {
    const first = button();
    const before = attempts();
    let answer: (value: unknown) => void = () => undefined;
    respond = () => new Promise((resolve) => (answer = resolve));
    await askAgain();

    expect(attempts()).toBe(before + 1);
    expect(has(SERVER)).toBe(true);
    expect(has(LOADING)).toBe(false);
    expect(button() === first).toBe(true);
    expect(button()).toBeEnabled();
    expect(button()).not.toBeBusy();

    answer(data);
    await pass();
    expect(has(content)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Tentar novamente' }) === null).toBe(true);
  });

  it('shows the retry on its button, once, even over a silent request', async () => {
    respond = never;
    await askAgain();
    const before = attempts();
    const pressed = button();

    let fail: (error: Error) => void = () => undefined;
    respond = () => new Promise((_resolve, reject) => (fail = reject));
    fireEvent.press(pressed);
    fireEvent.press(pressed);
    await pass();
    expect(attempts()).toBe(before + 1);
    expect(button() === pressed).toBe(true);
    expect(button()).toBeBusy();
    expect(has(SERVER)).toBe(true);
    fireEvent.press(button());
    await pass();
    expect(attempts()).toBe(before + 1);

    fail(noAnswer());
    await pass();
    expect(button()).toBeEnabled();
    expect(button()).not.toBeBusy();
    expect(has(UNREACHABLE)).toBe(true);
    expect(has(SERVER)).toBe(false);

    respond = async () => data;
    fireEvent.press(button());
    await pass();
    expect(has(content)).toBe(true);
  });
});

describe('the city after a first load that failed', () => {
  const both = (
    <>
      <ResourceBar />
      <CityScreen />
    </>
  );
  const hasBar = () => screen.queryByLabelText('Níveis de recursos') !== null;
  const slow = (error: () => Error) => () =>
    new Promise<never>((_resolve, reject) => setTimeout(() => reject(error()), 100));

  it('goes on to the cause of the newest failure', async () => {
    respond = () => Promise.reject(serverError());
    await open(both, '/game/city');
    respond = () => Promise.reject(noAnswer());
    await wait();
    expect(has(UNREACHABLE)).toBe(true);
    expect(has(SERVER)).toBe(false);
  });

  it('says there is no connection while paused, ends the progress, and recovers by itself', async () => {
    respond = () => Promise.reject(serverError());
    await open(both, '/game/city', { retry: 1, retryDelay: 20 });
    await pass(50);
    expect(has(SERVER)).toBe(true);

    act(() => onlineManager.setOnline(false));
    respond = slow(noAnswer);
    fireEvent.press(button());
    await pass(50);
    expect(button()).toBeBusy();
    expect(has(SERVER)).toBe(true);
    await pass(100);
    expect(client.getQueryState(['game', 'city'])?.fetchStatus).toBe('paused');
    expect(button()).not.toBeBusy();
    expect(has(OFFLINE)).toBe(true);

    // Pressed while paused, it asks again, and the older failure does not come back.
    fireEvent.press(button());
    await pass(50);
    expect(button()).toBeBusy();
    expect(has(OFFLINE)).toBe(true);
    await pass(100);
    expect(button()).not.toBeBusy();

    let answer: (value: unknown) => void = () => undefined;
    respond = () => new Promise((resolve) => (answer = resolve));
    act(() => onlineManager.setOnline(true));
    await pass();
    expect(has(OFFLINE)).toBe(true);
    expect(button()).not.toBeBusy();
    expect(hasBar()).toBe(false);
    answer(CITY);
    await pass();
    expect(has('loaded')).toBe(true);
    expect(hasBar()).toBe(true);
  });

  it('keeps the resource bar out, also one mounted later, until there is data', async () => {
    respond = never;
    await open(both, '/game/city');
    expect(hasBar()).toBe(true);
    screen.unmount();
    client.clear();

    respond = () => Promise.reject(serverError());
    await open(both, '/game/city');
    expect(hasBar()).toBe(false);
    respond = never;
    await wait();
    expect(client.isFetching()).toBe(1);
    expect(hasBar()).toBe(false);

    screen.rerender(
      tree(
        <>
          {both}
          <ResourceBar />
        </>,
      ),
    );
    expect(hasBar()).toBe(false);
  });

  it('starts over with the first load when the cache is cleared, even while on screen', async () => {
    respond = () => Promise.reject(serverError());
    await open(<CityScreen />, '/game/city');
    expect(has(SERVER)).toBe(true);

    respond = never;
    act(() => client.clear());
    screen.rerender(tree(<CityScreen />));
    await pass();
    expect(has(LOADING)).toBe(true);
    expect(has(SERVER)).toBe(false);
  });
});

describe('in the background, where a request is held back without being offline', () => {
  const retrying = { retry: 1, retryDelay: 20 };
  const status = () => client.getQueryState(KEY)?.fetchStatus;
  const KEY = ['game', 'military'];
  const leave = () => act(() => focusManager.setFocused(false));
  const comeBack = async () => {
    act(() => focusManager.setFocused(true));
    await pass();
  };

  it('is still loading for the first time, and goes on when the player is back', async () => {
    respond = () => Promise.reject(serverError());
    leave();
    await open(<MilitaryScreen />, '/game/military', retrying);
    await pass(50);
    expect(status()).toBe('paused');
    expect(has(LOADING)).toBe(true);
    expect(has(OFFLINE)).toBe(false);

    respond = async () => ({});
    await comeBack();
    expect(has('loaded')).toBe(true);
  });

  it('keeps the cause of a load that had already failed', async () => {
    respond = () => Promise.reject(serverError());
    await open(<MilitaryScreen />, '/game/military', retrying);
    await pass(50);
    expect(has(SERVER)).toBe(true);

    leave();
    fireEvent.press(button());
    await pass(50);
    expect(status()).toBe('paused');
    expect(has(SERVER)).toBe(true);
    expect(has(OFFLINE)).toBe(false);
    expect(button()).not.toBeBusy();

    respond = async () => ({});
    await comeBack();
    expect(has('loaded')).toBe(true);
  });

  it('says nothing over data, unless the connection is gone too', async () => {
    const notice = () => screen.queryByTestId('stale-data-notice') !== null;
    respond = async () => ({});
    await open(<MilitaryScreen />, '/game/military', retrying);
    expect(has('loaded')).toBe(true);

    respond = () => Promise.reject(noAnswer());
    leave();
    act(() => void client.refetchQueries({ queryKey: KEY }));
    await pass(50);
    expect(status()).toBe('paused');
    expect(notice()).toBe(false);

    act(() => onlineManager.setOnline(false));
    await pass();
    expect(status()).toBe('paused');
    expect(notice()).toBe(true);
    expect(has(OFFLINE)).toBe(true);

    // Connected again but still away: the last known cause stays until there is an answer.
    act(() => onlineManager.setOnline(true));
    await pass();
    expect(status()).toBe('paused');
    expect(has(OFFLINE)).toBe(true);
    expect(has(UNREACHABLE)).toBe(false);

    respond = async () => ({});
    await comeBack();
    expect(notice()).toBe(false);
  });
});

it('keeps the failure of the terrain while the terrain is asked for again', async () => {
  respond = () => Promise.reject(serverError());
  await open(<WorldScreen />, '/game/world/viewport');
  expect(has(SERVER)).toBe(true);
  const first = button();

  respond = never;
  act(() => void client.refetchQueries({ queryKey: ['game', 'world', 'w'] }));
  await pass();
  expect(client.isFetching()).toBe(1);
  expect(button() === first).toBe(true);
  expect(has(LOADING)).toBe(false);

  respond = async () => TERRAIN;
  fireEvent.press(button());
  await pass();
  expect(has('loaded')).toBe(true);
});

it('keeps the failure of the web map while its canvas is downloaded again', async () => {
  const download = jest.spyOn(globalThis, 'fetch').mockRejectedValue(noAnswer());
  try {
    const bounds = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    await open(<WorldMapWeb tiles={[]} bounds={bounds} playerX={0} playerY={0} />, 'none');
    const first = button();

    download.mockImplementation(never);
    act(() => void client.refetchQueries({ queryKey: ['client', 'map-canvas'] }));
    await pass();
    expect(client.isFetching()).toBe(1);
    expect(button() === first).toBe(true);
    expect(button()).not.toBeBusy();

    fireEvent.press(button());
    await pass();
    expect(download).toHaveBeenCalledTimes(3);
    expect(button()).toBeBusy();
    expect(has(LOADING)).toBe(false);
  } finally {
    download.mockRestore();
  }
});
