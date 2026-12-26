import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { MIN_TOUCH_TARGET, palette } from '@castleroyale/tooling/design-tokens';

import WorldScreen from '../app/(tabs)/world';
import { CASTLE_BLEED } from '../src/features/world/rendering/castle';
import { GROUND_TILES } from '../src/features/world/rendering/scenery';
import { useCameraStore } from '../src/features/world/state/cameraStore';

const PHONE = { width: 412, height: 915, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

const mockWorldQuery = jest.fn();
const mockViewportQuery = jest.fn();
const mockWorldMap = jest.fn();
const mockNavigate = jest.fn();

jest.mock('expo-router', () => ({ router: { navigate: (path: string) => mockNavigate(path) } }));
jest.mock('../src/features/world/components/CastleFigure', () => ({
  CastleFigure: ({ marker }: { marker: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { View } = require('react-native');
    return <View testID={`castle-${marker}`} />;
  },
}));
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
  WorldArtGallery: ({ open }: { open: boolean }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return open ? <Text>gallery</Text> : null;
  },
}));
jest.mock('../src/features/world/components/WorldTileDetailSheet', () => ({
  WorldTileDetailSheet: ({
    open,
    distance,
    onEnterCity,
  }: {
    open: boolean;
    distance: number | null;
    onEnterCity: () => void;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return open ? <Text onPress={onEnterCity}>{`sheet distance ${distance}`}</Text> : null;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const city = { id: 'c', name_key: 'city.starter_name', x: 24, y: 18, is_player_city: true };
const world = {
  world: { id: 'w', name: 'Aurora' },
  center: { x: 24, y: 18 },
  radius: 4,
  cities: [city],
};
const tile = { id: 't', region_id: 'r', x: 22, y: 17, terrain: 'hills' };
const retry = jest.fn();

function viewport(state: Record<string, unknown>) {
  mockViewportQuery.mockReturnValue({
    data: undefined,
    error: null,
    isPending: false,
    isError: false,
    isFetching: false,
    isRefetching: false,
    retry,
    ...state,
  });
}
const loaded = (tiles: unknown[], cacheStatus = 'fresh') => ({ data: { viewport: { tiles }, cacheStatus } });

describe('world screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWindow = PHONE;
    act(() => useCameraStore.getState().clearSelection());
    mockWorldQuery.mockReturnValue({ data: world, error: null, isPaused: false, isOutdated: false });
  });

  it('says it is loading while the terrain has not arrived', () => {
    viewport({ isPending: true });
    const { getByText } = render(<WorldScreen />);
    expect(getByText('world.loading')).toBeTruthy();
    expect(mockWorldMap).not.toHaveBeenCalled();
  });

  const layout = { x: 0, y: 0, width: 412, height: 803 };
  const measure = ({ getByTestId }: ReturnType<typeof render>) =>
    fireEvent(getByTestId('map-loading'), 'layout', { nativeEvent: { layout } });

  it('puts the city where the map will, clear of the message, while terrain loads', () => {
    viewport({ isPending: true });
    const view = render(<WorldScreen />);
    measure(view);
    const tileSize = 412 / 9;
    expect(view.getByTestId('castle-player', { includeHiddenElements: true })).toBeTruthy();
    const city = StyleSheet.flatten(
      view.getByTestId('map-loading-city', { includeHiddenElements: true }).props['style'],
    );
    const message = StyleSheet.flatten(view.getByTestId('map-loading-message').props['style']);
    expect(city.left).toBeCloseTo(206 - tileSize / 2 - tileSize * CASTLE_BLEED);
    expect(city.top).toBeCloseTo(401.5 - tileSize / 2 - tileSize * CASTLE_BLEED);
    expect(message.top).toBeGreaterThan(401.5 + tileSize / 2);
  });

  it('keeps the scale of the field when the world answers, with the radius the server sends', () => {
    const tablet = { x: 0, y: 0, width: 820, height: 1068 };
    const waiting = { data: undefined, error: null, isPaused: false, isOutdated: false };
    mockWorldQuery.mockReturnValue(waiting);
    viewport({ isPending: true });
    const view = render(<WorldScreen />);
    const spacing = () => {
      // The second wait is another instance of the field, which measures itself again.
      fireEvent(view.getByTestId('map-loading'), 'layout', { nativeEvent: { layout: tablet } });
      const field = view.getByTestId('map-loading-field', { includeHiddenElements: true });
      const repeat = StyleSheet.flatten((field.children[0] as typeof field).props['style']);
      return (repeat.width as number) / GROUND_TILES;
    };
    expect(spacing()).toBeCloseTo(820 / 17);

    mockWorldQuery.mockReturnValue({ ...waiting, data: { ...world, radius: 8 } });
    view.rerender(<WorldScreen />);
    expect(spacing()).toBeCloseTo(820 / 17);
    expect(view.getByTestId('castle-player', { includeHiddenElements: true })).toBeTruthy();
  });

  it('draws the field with no city, and says the wait without interrupting, before the world is known', () => {
    mockWorldQuery.mockReturnValue({ data: undefined, error: null, isPaused: false, isOutdated: false });
    viewport({ isPending: true });
    const view = render(<WorldScreen />);
    measure(view);
    expect(view.getByTestId('map-loading-field', { includeHiddenElements: true })).toBeTruthy();
    expect(view.queryByTestId('castle-player', { includeHiddenElements: true })).toBeNull();
    expect(view.queryByRole('alert')).toBeNull();
    expect(view.getByText('world.loading')).toBeTruthy();
  });

  it('goes from the sheet to the city tab, leaving nothing selected', () => {
    viewport(loaded([tile]));
    const { getByText } = render(<WorldScreen />);
    act(() => useCameraStore.getState().selectCoordinate(24, 18));
    fireEvent.press(getByText('sheet distance 0'));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/city');
    expect(useCameraStore.getState().selectedX).toBeNull();
  });

  it('offers a retry when only the terrain fails', () => {
    viewport({ isError: true, error: new Error('offline') });
    const { getByText } = render(<WorldScreen />);
    expect(getByText('world.map_error')).toBeTruthy();
    expect(getByText('errors.network')).toBeTruthy();
    fireEvent.press(getByText('common.retry'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('does not wait forever for terrain when the device is offline', () => {
    onlineManager.setOnline(false);
    viewport({ isPending: true, fetchStatus: 'paused' });
    const { getByText, queryByText } = render(<WorldScreen />);
    expect(getByText('common.offline')).toBeTruthy();
    expect(queryByText('world.loading')).toBeNull();
    act(() => onlineManager.setOnline(true));
  });

  it('keeps the map, with a notice, when the world cannot be refreshed', () => {
    const retryWorld = jest.fn();
    mockWorldQuery.mockReturnValue({
      data: world,
      error: new Error('offline'),
      isPaused: false,
      isOutdated: true,
      isFetching: false,
      retry: retryWorld,
    });
    viewport(loaded([tile], 'stale'));
    const { getByText } = render(<WorldScreen />);
    expect(mockWorldMap).toHaveBeenCalled();
    expect(getByText('failure.unreachable_title')).toBeTruthy();
    // Said once: `getByText` fails on a second one.
    expect(getByText('world.sync_stale')).toBeTruthy();
    fireEvent.press(getByText('common.refresh_stale'));
    expect(retryWorld).toHaveBeenCalledTimes(1);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('explains an answer without terrain, and opens no sheet over it', () => {
    act(() => useCameraStore.getState().selectCoordinate(22, 17));
    viewport(loaded([]));
    const { getByText, queryByText } = render(<WorldScreen />);
    expect(getByText('world.map_empty')).toBeTruthy();
    expect(queryByText(/^sheet/)).toBeNull();
    fireEvent.press(getByText('world.refresh'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('keeps a saved map on screen, marked as possibly out of date', () => {
    viewport(loaded([tile], 'stale'));
    const { getByText } = render(<WorldScreen />);
    expect(mockWorldMap).toHaveBeenCalled();
    expect(getByText('world.sync_stale')).toBeTruthy();
  });

  it('opens the atlas from a plate as tall as a full touch target, with legible text', () => {
    viewport(loaded([tile]));
    const { getByLabelText, getByText, queryByText } = render(<WorldScreen />);
    const link = getByLabelText('world.art_open');
    expect(link).toHaveStyle({
      minWidth: MIN_TOUCH_TARGET,
      minHeight: MIN_TOUCH_TARGET,
      backgroundColor: palette.light.hud.panel,
    });
    expect(getByText('world.art_open')).toHaveStyle({ color: palette.light.text.primary });
    expect(queryByText('gallery')).toBeNull();
    fireEvent.press(link);
    expect(getByText('gallery')).toBeTruthy();
  });

  describe('the band above the map', () => {
    const waiting = { data: undefined, error: null, isPaused: false, isOutdated: false };
    const LINES = ['name', 'sync_working', 'sync_stale'];
    /** The lines of the band a player sees. */
    const seen = (view: ReturnType<typeof render>) =>
      LINES.filter(
        (line) => view.queryByTestId(`world-band-${line}`) !== null &&
          StyleSheet.flatten(view.getByTestId(`world-band-${line}`).props['style']).opacity === 1,
      );

    it.each([
      ['nothing to say', loaded([tile]), 'name'],
      ['a refresh under way', { ...loaded([tile]), isRefetching: true }, 'sync_working'],
      ['a saved map', loaded([tile], 'stale'), 'sync_stale'],
      ['a saved map being refreshed', { ...loaded([tile], 'stale'), isRefetching: true }, 'sync_stale'],
      ['no map yet', { isPending: true }, 'name'],
      ['no terrain', loaded([]), 'name'],
    ])('says one thing beside the city with %s', (_case, state, line) => {
      viewport(state);
      const view = render(<WorldScreen />);
      expect(seen(view)).toEqual([line]);
      const home = within(view.getByTestId('world-band')).getByTestId('world-home-coordinates');
      expect(within(home).getByText('world.your_city_at')).toBeTruthy();
    });

    it('keeps every line laid out, uncut, so its height never depends on which one is seen', () => {
      viewport(loaded([tile]));
      const view = render(<WorldScreen />);
      for (const line of LINES) {
        const box = view.getByTestId(`world-band-${line}`, { includeHiddenElements: true });
        const style = StyleSheet.flatten(box.props['style']);
        expect(style.width).toBe('100%');
        expect(style.position).toBeUndefined();
        expect(style.marginLeft).toBe(line === 'name' ? undefined : '-100%');
        const text = within(box).getByText(/./, { includeHiddenElements: true });
        expect(text.props['numberOfLines']).toBeUndefined();
      }
    });

    it('is in the flow, opaque, and wraps once enlarged text needs the width', () => {
      viewport(loaded([tile]));
      const basis = () => {
        const { getByTestId, unmount } = render(<WorldScreen />);
        const band = getByTestId('world-band');
        expect(band).toHaveStyle({ flexWrap: 'wrap', backgroundColor: palette.light.hud.panel });
        expect(StyleSheet.flatten(band.props['style']).position).toBeUndefined();
        const width = StyleSheet.flatten(getByTestId('world-band-name').parent!.parent!.props['style'])
          .flexBasis as number;
        unmount();
        return width;
      };
      const normal = basis();
      mockWindow = { ...PHONE, fontScale: 2 };
      expect(basis()).toBe(normal * 2);
    });

    it('holds its place before the world is known, with nothing in it', () => {
      mockWorldQuery.mockReturnValue(waiting);
      viewport({ isPending: true });
      const view = render(<WorldScreen />);
      const style = () => StyleSheet.flatten(view.getByTestId('world-band').props['style']);
      const { backgroundColor, borderBottomColor, ...empty } = style();
      // The colour of the scene behind it: an empty bar would read as a fault.
      expect([backgroundColor, borderBottomColor]).toEqual(Array(2).fill(palette.light.bg.sunken));
      expect(seen(view)).toEqual(['name']);
      expect(view.queryByText('world.your_city_at')).toBeNull();
      expect(view.queryByTestId('world-home-coordinates')).toBeNull();

      mockWorldQuery.mockReturnValue({ ...waiting, data: world });
      view.rerender(<WorldScreen />);
      const { hud } = palette.light;
      expect(style()).toEqual({ ...empty, backgroundColor: hud.panel, borderBottomColor: hud.edge });
    });
  });

  it.each([
    ['a phone', PHONE, 14, 12],
    ['a phone on its side', { ...PHONE, width: 915, height: 412 }, 14, 12],
    ['a tablet', TABLET, 18, 16],
  ])('sizes the band and the atlas plate for %s', (_name, window, name, detail) => {
    mockWindow = window;
    viewport(loaded([tile], 'stale'));
    const { getByLabelText, getByText } = render(<WorldScreen />);

    // Laid out under the note that takes its place.
    expect(getByText('Aurora', { includeHiddenElements: true })).toHaveStyle({ fontSize: name });
    for (const text of ['world.your_city_at', 'world.sync_stale', 'world.art_open']) {
      expect(getByText(text)).toHaveStyle({ fontSize: detail });
    }
    expect(getByLabelText('world.art_open')).toHaveStyle({ minHeight: MIN_TOUCH_TARGET });
  });

  it('gives the sheet the distance and holds the map bounds stable', () => {
    viewport(loaded([tile]));
    const { getByText } = render(<WorldScreen />);
    act(() => useCameraStore.getState().selectCoordinate(22, 17));
    expect(getByText('sheet distance 2')).toBeTruthy();

    const bounds = mockWorldMap.mock.calls.map(([props]) => props.bounds);
    expect(bounds.length).toBeGreaterThan(1);
    expect(new Set(bounds).size).toBe(1);
  });
});
