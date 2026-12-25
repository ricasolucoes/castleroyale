import React from 'react';
import { act, render, screen, within } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { apiRequest, UnexpectedResponseError } from '../src/api/client';
import { ResourceBar } from '../src/features/economy/components/ResourceBar';
import CityScreen from '../app/(tabs)/city';
import MilitaryScreen from '../app/(tabs)/military';
import WorldScreen from '../app/(tabs)/world';
import TechnologyTreeScreen from '../app/technology';

// The connection goes with the screen already loaded, and comes back.

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'pt-BR' }] }));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require('react');
  return {
    router: { navigate: jest.fn(), canGoBack: () => true, back: jest.fn() },
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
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
jest.mock('../src/features/city/components/CityScene', () => ({
  CityScene: ({ notice }: { notice: (says: boolean) => React.ReactNode }) => notice(true),
}));
jest.mock('../src/features/military/components/Garrison', () => ({ Garrison: () => null }));
jest.mock('../src/features/world/components/WorldMap', () => ({ WorldMap: () => null }));
jest.mock('../src/features/world/components/CastleFigure', () => ({ CastleFigure: () => null }));
jest.mock('../src/features/world/components/WorldArtGallery', () => ({ WorldArtGallery: () => null }));
jest.mock('../src/features/world/components/WorldTileDetailSheet', () => ({
  WorldTileDetailSheet: () => null,
}));
jest.mock('../src/features/technology/components/TechnologyDetailSheet', () => ({
  TechnologyDetailSheet: () => null,
}));

const NONE = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
const cityWith = (food: number) => ({
  city: { id: 'c' },
  realtime: null,
  resources: {
    current: { ...NONE, food },
    capacity: { food: 9000, wood: 9000, stone: 9000, iron: 9000, gold: 9000 },
    // Two a second.
    rate: { ...NONE, food: 7200 },
  },
});
const WORLD = {
  world: { id: 'w', name: 'Aurora' },
  center: { x: 0, y: 0 },
  radius: 4,
  cities: [{ id: 'c', x: 0, y: 0, is_player_city: true }],
};
const NO_TERRAIN = { world: { id: 'w' }, tiles: [] };
const TREE = { technologies: [], research: null, server_time: new Date(0).toISOString() };

const OFFLINE = 'Sem conexão';
const SERVER = 'Erro no servidor';
const UNREACHABLE = 'Não foi possível conectar';

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const never = () => new Promise<never>(() => undefined);
let answers: Record<string, () => Promise<unknown>>;
const attempts = (path: string) => request.mock.calls.filter(([asked]) => asked === path).length;
const pass = (ms = 1) => act(() => jest.advanceTimersByTimeAsync(ms));
const has = (text: string) => screen.queryAllByText(text).length > 0;
const notice = () => screen.queryByTestId('stale-data-notice');

let client: QueryClient;
async function open(element: React.ReactElement) {
  // As the app has them.
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, staleTime: 30_000, retry: 2, retryDelay: 20 } },
  });
  render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  await pass();
  await pass();
}

const stubs = ['addEventListener', 'removeEventListener'] as const;
const real = stubs.map((key) => Object.getOwnPropertyDescriptor(globalThis.window, key));
const realOnLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');
const listeners = new Map<string, Set<() => void>>();
function put(target: object, key: string, descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(target, key, descriptor);
  else Reflect.deleteProperty(target, key);
}
/** The browser's event reaches the app and TanStack Query, in either order. */
function report(onLine: boolean, isQueryFirst = true) {
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });
  const tellQuery = () => act(() => onlineManager.setOnline(onLine));
  if (isQueryFirst) tellQuery();
  act(() => [...(listeners.get(onLine ? 'online' : 'offline') ?? [])].forEach((listener) => listener()));
  if (!isQueryFirst) tellQuery();
}

/** As in the browser: the reread is already running when the screen first draws the connection back. */
async function reconnectWithRereadRunning() {
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: true });
  await act(async () => {
    onlineManager.setOnline(true);
    for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
    [...(listeners.get('online') ?? [])].forEach((listener) => listener());
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  onlineManager.setEventListener(() => undefined);
  listeners.clear();
  put(globalThis.window, 'addEventListener', {
    configurable: true,
    value: (type: string, listener: () => void) =>
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
  });
  put(globalThis.window, 'removeEventListener', {
    configurable: true,
    value: (type: string, listener: () => void) => listeners.get(type)?.delete(listener),
  });
  answers = {
    '/game/city': async () => cityWith(762),
    '/game/world': async () => WORLD,
    '/game/military': async () => ({}),
    '/game/technologies': async () => TREE,
  };
  request.mockReset();
  request.mockImplementation((path) =>
    path.startsWith('/game/world/viewport') ? Promise.resolve(NO_TERRAIN) : answers[path]!(),
  );
});
afterEach(() => {
  client.clear();
  stubs.forEach((key, index) => put(globalThis.window, key, real[index]));
  put(globalThis.navigator, 'onLine', realOnLine);
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe.each([
  ['the city', <CityScreen key="c" />, '/game/city', 'Conecte-se para melhorar.'],
  ['the world', <WorldScreen key="w" />, '/game/world', 'O mapa pode ter mudado.'],
  ['research', <TechnologyTreeScreen key="t" />, '/game/technologies', 'A pesquisa pode ter mudado.'],
  ['a tab', <MilitaryScreen key="m" />, '/game/military', null],
])('%s', (_name, element, path, detail) => {
  it.each([true, false])('says it at once, and stops with the connection (query told first: %s)', async (first) => {
    await open(element);
    expect(notice()).toBeNull();
    const before = request.mock.calls.length;

    report(false, first);
    expect(within(notice()!).getByText(OFFLINE)).toBeTruthy();
    if (detail) expect(within(notice()!).getByText(detail)).toBeTruthy();
    expect(screen.getAllByText(OFFLINE)).toHaveLength(1);
    expect(request.mock.calls).toHaveLength(before);

    // Nothing failed, so there is no failure to tell while the reread runs either.
    answers[path] = never;
    report(true, first);
    expect(notice()).toBeNull();
    await pass(100);
    expect(notice()).toBeNull();
  });

  it('says it over a failure of the server, which comes back until a reading succeeds', async () => {
    await open(element);
    answers[path] = () => Promise.reject(new UnexpectedResponseError(500));
    act(() => void client.refetchQueries());
    await pass(100);
    expect(has(SERVER)).toBe(true);

    report(false);
    expect(has(OFFLINE)).toBe(true);
    expect(has(SERVER)).toBe(false);

    report(true);
    await pass(100);
    expect(has(SERVER)).toBe(true);
    expect(has(OFFLINE)).toBe(false);

    answers[path] = async () => ({ '/game/city': cityWith(1), '/game/world': WORLD })[path] ?? TREE;
    act(() => void client.refetchQueries());
    await pass(100);
    expect(notice()).toBeNull();
  });

  it.each([
    ['a short outage', false],
    ['a refresh that waited for the connection', true],
  ])('names the failure of the server from the moment the connection is back, after %s', async (_case, waits) => {
    await open(element);
    answers[path] = () => Promise.reject(new UnexpectedResponseError(500));
    act(() => void client.refetchQueries());
    await pass(100);
    expect(has(SERVER)).toBe(true);

    report(false);
    if (waits) {
      answers[path] = () => Promise.reject(new TypeError('Network request failed'));
      act(() => void client.refetchQueries());
      await pass(100);
    }
    expect(has(OFFLINE)).toBe(true);

    answers[path] = never;
    const before = attempts(path);
    await reconnectWithRereadRunning();
    expect(attempts(path)).toBe(before + 1);
    expect(has(OFFLINE)).toBe(false);
    expect(has(SERVER)).toBe(true);
    await pass(100);
    expect(attempts(path)).toBe(before + 1);
    expect(has(OFFLINE)).toBe(false);
    expect(has(SERVER)).toBe(true);
  });

  it('goes with the outage when only the connection was missing, without waiting for the reread', async () => {
    await open(element);
    report(false);
    answers[path] = () => Promise.reject(new TypeError('Network request failed'));
    act(() => void client.refetchQueries());
    await pass(100);
    expect(has(OFFLINE)).toBe(true);

    answers[path] = never;
    await reconnectWithRereadRunning();
    expect(notice()).toBeNull();
    await pass(100);
    expect(notice()).toBeNull();
  });

  it('keeps the reason through a new attempt while the connection is still missing', async () => {
    await open(element);
    // Only TanStack Query knows it, so the pause is all there is to go by.
    act(() => onlineManager.setOnline(false));
    answers[path] = () => Promise.reject(new TypeError('Network request failed'));
    act(() => void client.refetchQueries());
    await pass(100);
    expect(has(OFFLINE)).toBe(true);

    answers[path] = never;
    const before = attempts(path);
    act(() => void client.refetchQueries());
    await pass(100);
    expect(attempts(path)).toBe(before + 1);
    expect(has(OFFLINE)).toBe(true);
    expect(has(UNREACHABLE)).toBe(false);
  });

  it('never names another cause when the refresh was waiting for the connection', async () => {
    await open(element);
    report(false);
    const answer = answers[path]!;
    answers[path] = () => Promise.reject(new TypeError('Network request failed'));
    act(() => void client.refetchQueries());
    await pass(100);
    expect(has(OFFLINE)).toBe(true);

    answers[path] = () => new Promise((resolve) => setTimeout(() => resolve(answer()), 50));
    report(true, false);
    for (let ms = 0; ms < 100; ms += 10) {
      expect(has(UNREACHABLE)).toBe(false);
      await pass(10);
    }
    expect(notice()).toBeNull();
  });

  it('leaves a first load without data as it was', async () => {
    answers[path] = never;
    await open(element);
    report(false);
    expect(notice()).toBeNull();
    expect(has(OFFLINE)).toBe(false);
  });
});

it('keeps an empty map as it is, under the notice', async () => {
  await open(<WorldScreen />);
  const EMPTY = 'Nenhum território por aqui ainda.';
  expect(has(EMPTY)).toBe(true);
  report(false);
  expect(has(OFFLINE)).toBe(true);
  expect(has(EMPTY)).toBe(true);
  expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull();
});

describe.each([
  ['the city', <CityScreen key="c" />],
  ['research', <TechnologyTreeScreen key="t" />],
  // Opened by its address: the bar is the only one to read the city.
  ['a tab without the city', <MilitaryScreen key="m" />],
])('the resource bar, with %s', (name, element) => {
  const food = () => Number(screen.getByLabelText(/^Comida/).props['accessibilityLabel'].match(/\d+/)[0]);
  // The research screen brings its own.
  const both = name === 'research' ? element : <><ResourceBar />{element}</>;

  // Shorter than the poll, when the last reading is still recent; and past it, when a poll
  // has failed and waits for the connection.
  it.each([5000, 40_000])('stops for the %d ms without a connection, and moves again with one new reading', async (outage) => {
    await open(both);
    await pass(2000);
    const last = food();
    expect(last).toBeGreaterThan(762);

    answers['/game/city'] = () => Promise.reject(new TypeError('Network request failed'));
    report(false);
    const frozen = food();
    await pass(outage);
    expect(food()).toBe(frozen);
    expect(frozen - last).toBeLessThanOrEqual(2);

    const before = attempts('/game/city');
    answers['/game/city'] = () =>
      new Promise((resolve) => setTimeout(() => resolve(cityWith(frozen + 10)), 50));
    report(true);
    expect(food()).toBe(frozen);
    await pass(60);
    expect(attempts('/game/city')).toBe(before + 1);
    expect(food()).toBeGreaterThanOrEqual(frozen + 10);
    const reread = food();
    await pass(2000);
    expect(food()).toBeGreaterThan(reread);
    expect(attempts('/game/city')).toBe(before + 1);
  });
});
