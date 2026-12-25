import React from 'react';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import type { WorldMapCity } from '@castleroyale/contracts';
import { CATALOGUES, type Locale } from '@castleroyale/localization';
import { MIN_TOUCH_TARGET } from '@castleroyale/tooling/design-tokens';

import WorldScreen from '../app/(tabs)/world';
import { holdBackground } from '../src/shared/utils/background';
import { moveReaderFocus } from '../src/shared/utils/moveReaderFocus';
import { useCameraStore } from '../src/features/world/state/cameraStore';

const mockWorldQuery = jest.fn();
const mockViewportQuery = jest.fn();
const mockWorldMap = jest.fn();
let mockLocale: Locale = 'pt-BR';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockLocale }] }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('../src/features/world/components/CastleFigure', () => ({ CastleFigure: () => null }));
jest.mock('../src/shared/utils/useTabQuery', () => ({ useTabQuery: () => mockWorldQuery() }));
jest.mock('../src/features/world/data/useWorldViewport', () => ({
  useWorldViewport: () => mockViewportQuery(),
}));
jest.mock('../src/api/client', () => ({
  ...jest.requireActual('../src/api/client'),
  apiRequest: jest.fn(),
}));
jest.mock('../src/features/world/components/WorldMap', () => ({
  WorldMap: (props: Record<string, unknown>) => {
    mockWorldMap(props);
    return props['actions'];
  },
}));
jest.mock('../src/features/world/components/WorldArtGallery', () => ({
  WorldArtGallery: ({ open, onClose }: { open: boolean; onClose: () => void }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return open ? <Text onPress={onClose}>gallery</Text> : null;
  },
}));
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    default: ({ children, onChange, onClose }: any) => (
      <View testID="sheet" onChange={onChange} onClose={onClose}>
        {children}
      </View>
    ),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    BottomSheetScrollView: (props: any) => <View {...props} />,
  };
});

const own = { id: 'own', name_key: 'city.starter_name', x: 24, y: 18, is_player_city: true };
const other = (id: string, x: number, y: number, facts: Partial<WorldMapCity> = {}) => ({
  ...own,
  id,
  x,
  y,
  is_player_city: false,
  ...facts,
});
const CITIES: WorldMapCity[] = [
  other('far', 21, 23, { player_name: 'Baltasar', alliance_tag: null }),
  other('two', 26, 16, { player_name: 'Leonor', alliance_tag: 'LOBO' }),
  { ...own, player_name: 'Rui', alliance_tag: 'AUR' },
  other('one', 25, 19, { player_name: 'Beatriz', alliance_tag: 'AUR' }),
];

function serve(cities: WorldMapCity[], viewport: Record<string, unknown> = {}) {
  mockWorldQuery.mockReturnValue({
    data: {
      world: { id: 'w', name: 'Aurora' },
      center: { x: 24, y: 18 },
      radius: 8,
      cities,
    },
    error: null,
    isPaused: false,
    isOutdated: false,
    retry: jest.fn(),
  });
  mockViewportQuery.mockReturnValue({
    data: {
      viewport: {
        tiles: cities.map(({ id, x, y }) => ({ id, region_id: 'r', x, y, terrain: 'plains' })),
      },
      cacheStatus: 'fresh',
    },
    error: null,
    isPending: false,
    isError: false,
    isFetching: false,
    isRefetching: false,
    retry: jest.fn(),
    ...viewport,
  });
}

/** The screen once the system has said whether the reader is on. */
async function open(isReaderOn = true) {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(isReaderOn);
  const view = render(<WorldScreen />);
  await act(async () => {});
  return view;
}
type View = Awaited<ReturnType<typeof open>>;
const items = (view: View) => within(view.getByTestId('city-list')).getAllByRole('button');
const labels = (view: View) => items(view).map((item) => item.props['accessibilityLabel']);

describe('the cities of the map, for a screen reader', () => {
  let change: (isEnabled: boolean) => void;

  beforeEach(() => {
    mockLocale = 'pt-BR';
    mockWorldMap.mockClear();
    act(() => useCameraStore.getState().clearSelection());
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _name: string,
      listener: (isEnabled: boolean) => void,
    ) => {
      change = listener;
      return { remove: jest.fn() };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
    serve(CITIES);
  });
  afterEach(() => jest.restoreAllMocks());

  it('is absent without a reader, and the map keeps its own label', async () => {
    const view = await open(false);
    expect(view.queryByTestId('city-list')).toBeNull();
    expect(mockWorldMap).toHaveBeenLastCalledWith(expect.objectContaining({ imageLabel: null }));
  });

  it('comes and goes with the reader while the screen is open', async () => {
    const view = await open(false);
    act(() => change(true));
    expect(items(view)).toHaveLength(4);
    expect(mockWorldMap).toHaveBeenLastCalledWith(
      expect.objectContaining({ imageLabel: CATALOGUES['pt-BR'].world.map_image }),
    );
    act(() => change(false));
    expect(view.queryByTestId('city-list')).toBeNull();
  });

  it('puts the player first and the rest by distance, each with owner, alliance and place', async () => {
    expect(labels(await open())).toEqual([
      'Sua cidade. Aliança AUR. Coordenadas 24, 18',
      'Cidade de Beatriz. Sua aliança: AUR. Coordenadas 25, 19. A 1 casa da sua cidade',
      'Cidade de Leonor. Aliança LOBO. Coordenadas 26, 16. A 2 casas da sua cidade',
      'Cidade de Baltasar. Sem aliança. Coordenadas 21, 23. A 5 casas da sua cidade',
    ]);
  });

  it.each<[Locale, string, string]>([
    ['en', "Beatriz's city. Your alliance: AUR. Coordinates 25, 19. 1 tile from your city", '2 tiles from'],
    ['es', 'Ciudad de Beatriz. Tu alianza: AUR. Coordenadas 25, 19. A 1 casilla de tu ciudad', 'A 2 casillas de'],
  ])('counts one and many in %s', async (locale, one, many) => {
    mockLocale = locale;
    const [, nearest, next] = labels(await open());
    expect(nearest).toBe(one);
    expect(next).toContain(many);
  });

  it('claims no owner or alliance when the server does not send them', async () => {
    serve([own, other('two', 26, 16)]);
    expect(labels(await open())).toEqual([
      'Sua cidade. Coordenadas 24, 18',
      'Cidade de outro jogador. Coordenadas 26, 16. A 2 casas da sua cidade',
    ]);
  });

  it('orders cities at the same distance the same way, whatever the order of the answer', async () => {
    const ring = [other('a', 25, 19), other('b', 23, 17), other('c', 25, 17)];
    serve([own, ...ring]);
    const first = await open();
    const before = labels(first);
    first.unmount();
    serve([...ring.reverse(), own]);
    expect(labels(await open())).toEqual(before);
  });

  it('opens the sheet of the city pressed, ahead of the list, and tells which one it is', async () => {
    const view = await open();
    expect(view.queryByTestId('sheet')).toBeNull();
    fireEvent.press(items(view)[2]!);
    expect(useCameraStore.getState()).toMatchObject({ selectedX: 26, selectedY: 16 });
    expect(within(view.getByTestId('sheet')).getByRole('header')).toHaveTextContent('Cidade de Leonor');
    expect(items(view).map((item) => item.props['accessibilityState'].selected)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    const order = JSON.stringify(view.toJSON());
    expect(order.indexOf('"sheet"')).toBeLessThan(order.indexOf('"city-list"'));
  });

  it('says so when there is no city but the player\'s', async () => {
    serve([own]);
    const view = await open();
    expect(items(view)).toHaveLength(1);
    expect(view.getByText(CATALOGUES['pt-BR'].world.city_list_alone)).toBeTruthy();
  });

  it('does not say it when there are others', async () => {
    const view = await open();
    expect(view.queryByText(CATALOGUES['pt-BR'].world.city_list_alone)).toBeNull();
  });

  it.each([
    ['loading', { data: undefined, isPending: true }, 'loading'],
    ['a failure', { data: undefined, isError: true, error: new Error('x') }, 'map_error'],
    ['no terrain', { data: { viewport: { tiles: [] }, cacheStatus: 'fresh' } }, 'map_empty'],
  ] as const)('leaves the word to the message of the map with %s', async (_case, state, message) => {
    serve(CITIES, state);
    const view = await open();
    expect(view.queryByTestId('city-list')).toBeNull();
    expect(view.getByText(CATALOGUES['pt-BR'].world[message])).toBeTruthy();
  });

  it('stays with a saved map, under its notice', async () => {
    serve(CITIES);
    mockWorldQuery.mockReturnValue({
      ...mockWorldQuery(),
      isOutdated: true,
      isPaused: true,
      isFetching: false,
    });
    const view = await open();
    expect(view.getByTestId('stale-data-notice')).toBeTruthy();
    expect(items(view)).toHaveLength(4);
  });

  it('leaves the height to the atlas while it is open', async () => {
    const view = await open();
    fireEvent.press(view.getByLabelText(CATALOGUES['pt-BR'].world.art_open));
    expect(view.queryByTestId('city-list')).toBeNull();
    fireEvent.press(view.getByText('gallery'));
    expect(items(view)).toHaveLength(4);
  });

  it('has a title, full touch targets, and a height of its own that scrolls', async () => {
    const view = await open();
    expect(
      view.getByRole('header', { name: CATALOGUES['pt-BR'].world.city_list }),
    ).toBeTruthy();
    for (const item of items(view)) expect(item).toHaveStyle({ minHeight: MIN_TOUCH_TARGET });
    const style = StyleSheet.flatten(view.getByTestId('city-list').props['style']);
    expect(style).toMatchObject({ flexGrow: 0, maxHeight: '35%' });
    expect(style.position).toBeUndefined();
  });
});

describe('the focus of the screen reader around the sheet', () => {
  const system = Platform.OS;
  let focus: jest.SpyInstance;
  let change: (isEnabled: boolean) => void;

  beforeEach(() => {
    mockLocale = 'pt-BR';
    act(() => useCameraStore.getState().clearSelection());
    focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockClear();
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      _name: string,
      listener: (isEnabled: boolean) => void,
    ) => {
      change = listener;
      return { remove: jest.fn() };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
    serve(CITIES);
  });
  afterEach(() => {
    Platform.OS = system;
    jest.restoreAllMocks();
  });

  /** What took the focus, in order: the label of a row, or 'title'. */
  const focused = () =>
    focus.mock.calls.map(([target, event]) => {
      expect(event).toBe('focus');
      return target.props.accessibilityRole === 'header' ? 'title' : target.props.accessibilityLabel;
    });
  const rise = (view: View) => fireEvent(view.getByTestId('sheet'), 'change', 0);
  const close = (view: View) =>
    fireEvent.press(view.getByLabelText(CATALOGUES['pt-BR'].common.close));
  const LEONOR = expect.stringContaining('Cidade de Leonor');

  it('goes to the title once the sheet is up, and only once', async () => {
    const view = await open();
    fireEvent.press(items(view)[2]!);
    expect(focused()).toEqual([]);
    rise(view);
    expect(focused()).toEqual(['title']);
    rise(view);
    expect(focused()).toEqual(['title']);
  });

  it('goes to the title again for another city, but waits for a sheet still rising', async () => {
    const view = await open();
    fireEvent.press(items(view)[2]!);
    fireEvent.press(items(view)[1]!);
    expect(focused()).toEqual([]);
    rise(view);
    fireEvent.press(items(view)[2]!);
    expect(focused()).toEqual(['title', 'title']);
  });

  it('stays where it is when the data is read again', async () => {
    const view = await open();
    fireEvent.press(items(view)[2]!);
    rise(view);
    focus.mockClear();
    serve(
      CITIES.map((city) => ({ ...city, alliance_tag: 'NOVA' })),
      { isRefetching: true },
    );
    view.rerender(<WorldScreen />);
    expect(within(view.getByTestId('sheet')).getByText('Sua aliança: NOVA')).toBeTruthy();
    expect(focused()).toEqual([]);
  });

  it.each([
    ['the button', close],
    ['a drag', (view: View) => fireEvent(view.getByTestId('sheet'), 'close')],
  ])('returns to the row when the sheet is closed by %s', async (_how, closeIt) => {
    const view = await open();
    fireEvent.press(items(view)[2]!);
    rise(view);
    focus.mockClear();
    closeIt(view);
    expect(view.queryByTestId('sheet')).toBeNull();
    expect(focused()).toEqual([LEONOR]);

    // And the next opening waits for its own rise.
    fireEvent.press(items(view)[2]!);
    expect(focused()).toEqual([LEONOR]);
    rise(view);
    expect(focused()).toEqual([LEONOR, 'title']);
  });

  it('returns to the row of the last city chosen', async () => {
    const view = await open();
    fireEvent.press(items(view)[1]!);
    rise(view);
    fireEvent.press(items(view)[2]!);
    focus.mockClear();
    close(view);
    expect(focused()).toEqual([LEONOR]);
  });

  it('returns nowhere when the city has left the list', async () => {
    const view = await open();
    fireEvent.press(items(view)[2]!);
    rise(view);
    focus.mockClear();
    serve(CITIES.filter((city) => city.id !== 'two'));
    view.rerender(<WorldScreen />);
    close(view);
    expect(items(view)).toHaveLength(3);
    expect(focused()).toEqual([]);
  });

  it('goes to the title of a place touched on the map, and returns nowhere', async () => {
    const view = await open();
    // From the list first: the map's choice replaces it.
    fireEvent.press(items(view)[2]!);
    rise(view);
    act(() => useCameraStore.getState().selectCoordinate(25, 19));
    act(() => useCameraStore.getState().selectCoordinate(26, 16));
    expect(focused()).toEqual(['title', 'title', 'title']);
    focus.mockClear();
    close(view);
    expect(focused()).toEqual([]);
  });

  it('does not return to the list on the way into the city', async () => {
    const view = await open();
    fireEvent.press(items(view)[0]!);
    rise(view);
    focus.mockClear();
    fireEvent.press(view.getByText(CATALOGUES['pt-BR'].world.enter_city));
    expect(view.queryByTestId('sheet')).toBeNull();
    expect(focused()).toEqual([]);
  });

  it('is left alone without a reader, and when the reader is turned on with the sheet up', async () => {
    const view = await open(false);
    act(() => useCameraStore.getState().selectCoordinate(26, 16));
    rise(view);
    act(() => useCameraStore.getState().selectCoordinate(25, 19));
    close(view);
    act(() => useCameraStore.getState().selectCoordinate(26, 16));
    rise(view);
    act(() => change(true));
    expect(focused()).toEqual([]);
    fireEvent.press(items(view)[1]!);
    expect(focused()).toEqual(['title']);
  });

  it('goes back to the button of the illustrations', async () => {
    const view = await open();
    const { art_open } = CATALOGUES['pt-BR'].world;
    fireEvent.press(view.getByLabelText(art_open));
    expect(focused()).toEqual([]);
    fireEvent.press(view.getByText('gallery'));
    expect(focused()).toEqual([art_open]);
  });

  it('has nothing of the screen in reach while its background is held', async () => {
    mockWorldQuery.mockReturnValue({ ...mockWorldQuery(), isOutdated: true, isFetching: false });
    const view = await open(false);
    const { art_open } = CATALOGUES['pt-BR'].world;
    expect(view.getAllByRole('button')).toHaveLength(2);
    let release: () => void = () => undefined;
    act(() => {
      release = holdBackground();
    });
    expect(view.queryAllByRole('button')).toEqual([]);
    expect(view.queryByText('Aurora')).toBeNull();
    act(() => release());
    expect(view.getByLabelText(art_open)).toBeTruthy();
    expect(view.getByText('Aurora')).toBeTruthy();
  });

  it('never scrolls the page in the browser', () => {
    Platform.OS = 'web';
    const element = { focus: jest.fn() };
    moveReaderFocus(element as unknown as Parameters<typeof moveReaderFocus>[0]);
    expect(element.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(focus).not.toHaveBeenCalled();
  });
});
