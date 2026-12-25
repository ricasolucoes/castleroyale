import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import type { WorldMapCity } from '@castleroyale/contracts';
import { act, render, fireEvent, within } from '@testing-library/react-native';
import { WorldTileDetailSheet } from '../src/features/world/components/WorldTileDetailSheet';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Mock translation
jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (params) {
        return `${key} ${JSON.stringify(params)}`;
      }
      return key;
    },
  }),
}));

jest.mock('../src/features/world/components/CastleFigure', () => ({
  CastleFigure: ({ marker }: { marker: string }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { View } = require('react-native');
    return <View testID={`castle-${marker}`} />;
  },
}));

// Mock bottom sheet
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactMock = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactNativeMock = require('react-native');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const BottomSheetMock = ReactMock.forwardRef((props: any, _ref: any) => (
    <ReactNativeMock.View testID="gorhom-bottom-sheet" {...props} />
  ));
  return {
    __esModule: true,
    default: BottomSheetMock,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    BottomSheetScrollView: (props: any) => (
      <ReactNativeMock.View testID="gorhom-scroll-view" {...props} />
    ),
  };
});

describe('WorldTileDetailSheet', () => {
  const mockTile = {
    id: '123',
    region_id: 'region-456',
    x: 10,
    y: 20,
    terrain: 'forest' as const,
  };

  it('renders server terrain and coordinate values when ready', () => {
    const { getByText, queryByText } = render(
      <WorldTileDetailSheet
        tile={mockTile}
        status="ready"
        open={true}
        distance={3}
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />,
    );

    expect(getByText('world.terrain_name_forest')).toBeTruthy();
    expect(getByText('world.coordinates {"x":10,"y":20}')).toBeTruthy();
    expect(getByText('world.terrain_desc_forest')).toBeTruthy();
    expect(getByText('world.distance_from_city {"tiles":3}')).toBeTruthy();
    // Neither the raw terrain value nor the region's id is for the player.
    expect(queryByText(/region-456/)).toBeNull();
    expect(queryByText('world.selected_tile')).toBeNull();
  });

  it('is titled by whose city it is, and offers a way in only to your own', () => {
    const onEnterCity = jest.fn();
    const props = {
      tile: mockTile,
      status: 'ready' as const,
      open: true,
      onClose: jest.fn(),
      onRetry: jest.fn(),
      onReset: jest.fn(),
      onEnterCity,
    };
    // The server gives every city the same name, so another player's is not shown.
    const city = { id: 'c', name_key: 'city.starter_name', x: 10, y: 20, is_player_city: false };
    const { getByRole, getByTestId, getByText, queryByText, rerender } = render(
      <WorldTileDetailSheet {...props} city={city} distance={4} />,
    );
    expect(getByRole('header')).toHaveTextContent('world.other_city');
    expect(getByTestId('castle-city')).toBeTruthy();
    expect(queryByText('city.starter_name')).toBeNull();
    expect(queryByText('world.enter_city')).toBeNull();

    rerender(
      <WorldTileDetailSheet {...props} city={{ ...city, is_player_city: true }} distance={0} />,
    );
    expect(getByRole('header')).toHaveTextContent('world.your_city');
    expect(getByTestId('castle-player')).toBeTruthy();
    expect(getByText('city.starter_name')).toBeTruthy();
    expect(queryByText(/world\.distance_from_city/)).toBeNull();
    fireEvent.press(getByText('world.enter_city'));
    expect(onEnterCity).toHaveBeenCalledTimes(1);
  });

  describe("the city's owner", () => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    afterEach(() => act(() => Dimensions.set(initial)));

    const theirs: WorldMapCity = {
      id: 'c',
      name_key: 'city.starter_name',
      x: 10,
      y: 20,
      is_player_city: false,
    };
    const yours = { ...theirs, is_player_city: true };
    const LEONOR = 'world.city_of {"player":"Leonor"}';
    const LOBO = 'world.city_alliance {"tag":"LOBO"}';
    const NONE = 'world.city_no_alliance';

    describe.each([
      ['a phone', 320, 693],
      ['a tablet', 820, 1180],
    ])('on %s', (device, width, height) => {
      it.each<[string, WorldMapCity, string, string | null]>([
        ['name and tag', { ...theirs, player_name: 'Leonor', alliance_tag: 'LOBO' }, LEONOR, LOBO],
        ['no alliance', { ...theirs, player_name: 'Leonor', alliance_tag: null }, LEONOR, NONE],
        ['a name and no tag field', { ...theirs, player_name: 'Leonor' }, LEONOR, null],
        ['neither field, as older servers', theirs, 'world.other_city', null],
        ['both null', { ...theirs, player_name: null, alliance_tag: null }, 'world.other_city', null],
        ['your own, with a tag', { ...yours, player_name: 'Eu', alliance_tag: 'LOBO' }, 'world.your_city', LOBO],
        ['your own, with none', { ...yours, player_name: 'Eu', alliance_tag: null }, 'world.your_city', null],
      ])('says what is known with %s', (_case, city, title, alliance) => {
        const size = { width, height, scale: 1, fontScale: 1 };
        act(() => Dimensions.set({ window: size, screen: size }));
        const { getAllByText, getByLabelText, getByRole, getByTestId, queryAllByText } = render(
          <WorldTileDetailSheet
            tile={mockTile}
            status="ready"
            open
            city={city}
            onClose={jest.fn()}
            onRetry={jest.fn()}
            onReset={jest.fn()}
            onEnterCity={jest.fn()}
          />,
        );
        // Right under the title, on both.
        if (alliance) {
          const texts = getAllByText(/./).map((text) => text.props['children']);
          expect(texts.slice(0, 2)).toEqual([title, alliance]);
        }
        // The castle right before the title, in the same row.
        let row = getByTestId(city.is_player_city ? 'castle-player' : 'castle-city').parent;
        while (row && StyleSheet.flatten(row.props['style'])?.flexDirection !== 'row') row = row.parent;
        const beside = within(row!);
        expect(beside.getByRole('header')).toBeTruthy();
        // On a tablet the way out stands beside both columns, not in the first.
        expect(beside.queryByLabelText('common.close') !== null).toBe(device === 'a phone');
        expect(getByLabelText('common.close')).toBeTruthy();
        expect(beside.queryByText(/^world\.coordinates/)).toBeNull();
        // Never cut: the title wraps.
        expect(getByRole('header')).toHaveTextContent(title);
        expect(getByRole('header').props['numberOfLines']).toBeUndefined();
        expect(
          queryAllByText(/^world\.city_(alliance|no_alliance)/).map((text) => text.props['children']),
        ).toEqual(alliance ? [alliance] : []);
      });
    });
  });

  it("says an alliance is the player's own, with the same castle as the map", () => {
    const props = {
      tile: mockTile,
      status: 'ready' as const,
      open: true,
      playerTag: 'AUR',
      onClose: jest.fn(),
      onRetry: jest.fn(),
      onReset: jest.fn(),
      onEnterCity: jest.fn(),
    };
    const city = { id: 'c', name_key: 'n', x: 10, y: 20, is_player_city: false, player_name: 'Leonor' };
    const view = render(<WorldTileDetailSheet {...props} city={{ ...city, alliance_tag: 'AUR' }} />);
    expect(view.getByText('world.your_alliance {"tag":"AUR"}')).toBeTruthy();
    expect(view.getByTestId('castle-ally')).toBeTruthy();

    view.rerender(<WorldTileDetailSheet {...props} city={{ ...city, alliance_tag: 'LOBO' }} />);
    expect(view.getByText('world.city_alliance {"tag":"LOBO"}')).toBeTruthy();
    expect(view.getByTestId('castle-city')).toBeTruthy();

    view.rerender(
      <WorldTileDetailSheet {...props} city={{ ...city, is_player_city: true, alliance_tag: 'AUR' }} />,
    );
    expect(view.getByText('world.city_alliance {"tag":"AUR"}')).toBeTruthy();
    expect(view.getByTestId('castle-player')).toBeTruthy();
  });

  it('reports the height of the whole sheet, handle included, and none once closed', () => {
    const onHeightChange = jest.fn();
    const props = {
      tile: mockTile,
      status: 'ready' as const,
      onHeightChange,
      onClose: jest.fn(),
      onRetry: jest.fn(),
      onReset: jest.fn(),
      onEnterCity: jest.fn(),
    };
    const view = render(<WorldTileDetailSheet {...props} open />);
    const { height } = view.getByTestId('gorhom-bottom-sheet').props['handleStyle'];
    fireEvent(view.getByText('world.terrain_name_forest'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 200 } },
    });
    expect(onHeightChange).toHaveBeenLastCalledWith(200 + height);
    view.rerender(<WorldTileDetailSheet {...props} open={false} />);
    expect(onHeightChange).toHaveBeenLastCalledWith(0);
  });

  describe('the note that there is nothing to do there', () => {
    const NOTE = 'world.city_no_actions';
    const city = { id: 'c', name_key: 'n', x: 10, y: 20, is_player_city: false };
    const show = (shown: WorldMapCity | null, status: 'ready' | 'error' = 'ready') =>
      render(
        <WorldTileDetailSheet
          tile={status === 'ready' ? mockTile : null}
          status={status}
          open
          city={shown}
          playerTag="AUR"
          onClose={jest.fn()}
          onRetry={jest.fn()}
          onReset={jest.fn()}
          onEnterCity={jest.fn()}
        />,
      );

    it.each<[string, WorldMapCity]>([
      ['of another alliance', { ...city, player_name: 'Leonor', alliance_tag: 'LOBO' }],
      ['of no alliance', { ...city, player_name: 'Leonor', alliance_tag: null }],
      ["of the player's alliance", { ...city, player_name: 'Leonor', alliance_tag: 'AUR' }],
      ['from a server that does not name its owner', city],
    ])('closes the sheet of a city %s, within reach of a screen reader', (_whose, shown) => {
      const texts = show(shown).getAllByText(/^world\./, { includeHiddenElements: false });
      expect(texts.at(-1)).toHaveTextContent(NOTE);
    });

    it.each<[string, WorldMapCity | null, 'ready' | 'error']>([
      ["the player's own city", { ...city, is_player_city: true }, 'ready'],
      ['a terrain without a city', null, 'ready'],
      ['a tile that failed to load, which has a button', city, 'error'],
    ])('is not on %s', (_what, shown, status) => {
      expect(show(shown, status).queryByText(NOTE)).toBeNull();
    });
  });

  describe('the terrain under a city', () => {
    const props = {
      open: true,
      onClose: jest.fn(),
      onRetry: jest.fn(),
      onReset: jest.fn(),
      onEnterCity: jest.fn(),
    };
    const city = { id: 'c', name_key: 'city.starter_name', x: 10, y: 20 };

    it.each([
      ['your own', true, 'world.your_city'],
      ["another player's", false, 'world.other_city'],
    ])('is named right before its description in %s', (_whose, isPlayerCity, title) => {
      const { getAllByText, getByRole } = render(
        <WorldTileDetailSheet
          {...props}
          tile={mockTile}
          status="ready"
          city={{ ...city, is_player_city: isPlayerCity }}
        />,
      );
      expect(getByRole('header')).toHaveTextContent(title);
      expect(getAllByText(/^world\.terrain_/).map((text) => text.props['children'])).toEqual([
        'world.terrain_name_forest',
        'world.terrain_desc_forest',
      ]);
    });

    it('is named once, in the title, where there is no city', () => {
      const { getAllByText, getByRole } = render(
        <WorldTileDetailSheet {...props} tile={mockTile} status="ready" />,
      );
      expect(getAllByText('world.terrain_name_forest')).toHaveLength(1);
      expect(getByRole('header')).toHaveTextContent('world.terrain_name_forest');
    });

    it.each(['loading', 'error', 'stale'] as const)('is not guessed while %s', (status) => {
      const { getByText, queryByText } = render(
        <WorldTileDetailSheet
          {...props}
          tile={null}
          status={status}
          city={{ ...city, is_player_city: true }}
        />,
      );
      expect(getByText(`world.tile_${status}`)).toBeTruthy();
      expect(queryByText(/world\.terrain_/)).toBeNull();
    });
  });

  describe("the line of the terrain's name, under a city", () => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    afterEach(() => act(() => Dimensions.set(initial)));

    const NAME = 'world.terrain_name_forest';
    const EFFECT = 'world.terrain_desc_forest';
    const COORDINATES = 'world.coordinates {"x":10,"y":20}';
    const away = (tiles: number) => `world.distance_from_city {"tiles":${tiles}}`;
    const sheet = (distance: number) => (
      <WorldTileDetailSheet
        tile={mockTile}
        status="ready"
        open
        city={{ id: 'c', name_key: 'n', x: 10, y: 20, is_player_city: false }}
        distance={distance}
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />
    );
    const open = (width: number, height: number) => {
      const size = { width, height, scale: 1, fontScale: 1 };
      act(() => Dimensions.set({ window: size, screen: size }));
      return render(sheet(2));
    };
    type View = ReturnType<typeof open>;
    const measure = (view: View, row: number, coordinates: number, distance: number, tiles = 2) => {
      const layout = (width: number) => ({
        nativeEvent: { layout: { x: 0, y: 0, width, height: 20 } },
      });
      fireEvent(view.getByTestId('tile-place'), 'layout', layout(row));
      fireEvent(view.getByText(COORDINATES), 'layout', layout(coordinates));
      fireEvent(view.getByText(away(tiles)), 'layout', layout(distance));
    };
    const isInRow = (view: View) => within(view.getByTestId('tile-place')).queryByText(NAME) !== null;
    const order = (view: View) =>
      view.getAllByText(/^world\.(coord|dist|terrain)/).map((text) => text.props['children']);

    it('opens the line of the effect where the distance fits beside the coordinates', () => {
      const view = open(360, 800);
      measure(view, 328, 132, 159);
      expect(isInRow(view)).toBe(false);
      const { root } = view;
      expect(root).toHaveTextContent(new RegExp(`${NAME}\\. ${EFFECT}`));
      expect(order(view)).toEqual([COORDINATES, away(2), NAME, EFFECT]);
    });

    it('follows a distance that went below them, and comes back once it fits', () => {
      const view = open(320, 693);
      measure(view, 288, 132, 159);
      expect(isInRow(view)).toBe(true);
      expect(order(view)).toEqual([COORDINATES, away(2), NAME, EFFECT]);

      // The gap between the two counts.
      measure(view, 306, 132, 159);
      expect(isInRow(view)).toBe(true);
      measure(view, 307, 132, 159);
      expect(isInRow(view)).toBe(false);
    });

    it('stays above the effect on a tablet, whatever the widths', () => {
      const view = open(820, 1180);
      measure(view, 288, 132, 159);
      expect(isInRow(view)).toBe(false);
      expect(order(view)).toEqual([COORDINATES, away(2), NAME, EFFECT]);
    });
  });

  it('closes from a labelled 44pt button', () => {
    const onClose = jest.fn();
    const { getByLabelText } = render(
      <WorldTileDetailSheet
        tile={mockTile}
        status="ready"
        open
        onClose={onClose}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />,
    );
    const button = getByLabelText('common.close');
    expect(button).toHaveStyle({ width: 44, height: 44 });
    fireEvent.press(button);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mounts the sheet only while open, with its content in a measured container', () => {
    const props = {
      tile: mockTile,
      status: 'ready' as const,
      onClose: jest.fn(),
      onRetry: jest.fn(),
      onReset: jest.fn(),
      onEnterCity: jest.fn(),
    };
    const { getByTestId, queryByTestId, rerender } = render(
      <WorldTileDetailSheet {...props} open={false} />,
    );
    expect(queryByTestId('gorhom-bottom-sheet')).toBeNull();

    rerender(<WorldTileDetailSheet {...props} open={true} />);
    const content = within(getByTestId('gorhom-bottom-sheet')).getByTestId('gorhom-scroll-view');
    expect(within(content).getByText('world.terrain_name_forest')).toBeTruthy();
  });

  it('renders error state and localized text without guessing terrain', () => {
    const { getByText, queryByText } = render(
      <WorldTileDetailSheet
        tile={null}
        status="error"
        open={true}
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />,
    );

    expect(getByText('world.tile_error')).toBeTruthy();
    expect(getByText('common.retry')).toBeTruthy();
    expect(queryByText(/world\.terrain_/)).toBeNull();
  });

  it('renders empty state and reset action', () => {
    const onReset = jest.fn();
    const { getByText, queryByText } = render(
      <WorldTileDetailSheet
        tile={null}
        status="empty"
        open={true}
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={onReset}
        onEnterCity={jest.fn()}
      />,
    );

    expect(getByText('world.no_tiles')).toBeTruthy();
    // In Button component, title uses inner Text component
    const resetButton = getByText('world.reset_to_city');
    expect(resetButton).toBeTruthy();
    expect(queryByText(/world\.terrain_/)).toBeNull();

    fireEvent.press(resetButton);
    expect(onReset).toHaveBeenCalled();
  });

  it('renders stale and loading states', () => {
    const { getByText, rerender } = render(
      <WorldTileDetailSheet
        tile={null}
        status="loading"
        open={true}
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />,
    );

    expect(getByText('world.tile_loading')).toBeTruthy();

    rerender(
      <WorldTileDetailSheet
        tile={null}
        status="stale"
        open={true}
        onClose={jest.fn()}
        onRetry={jest.fn()}
        onReset={jest.fn()}
        onEnterCity={jest.fn()}
      />,
    );

    expect(getByText('world.tile_stale')).toBeTruthy();
  });

  it('prevents direct API calls from the detail sheet', () => {
    const source = readFileSync(
      join(__dirname, '../src/features/world/components/WorldTileDetailSheet.tsx'),
      'utf8',
    );

    expect(source).not.toContain('fetch');
    expect(source).not.toContain('apiRequest');
    expect(source).not.toContain('useQuery');
  });
});
