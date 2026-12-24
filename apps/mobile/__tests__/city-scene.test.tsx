import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { act, configure, fireEvent, render, within } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CityData } from '@castleroyale/contracts';
import { CATALOGUES, SUPPORTED_LOCALES } from '@castleroyale/localization';
import { MIN_TOUCH_TARGET, palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { CitySlot } from '../src/features/city/components/CitySlot';
import { CityScene } from '../src/features/city/components/CityScene';
import { useCitySelectionStore } from '../src/features/city/state/citySelectionStore';

// The mocked BottomSheet always renders with `accessibilityViewIsModal`
// regardless of `index` (it does not simulate open/close visibility), which
// makes React Native Testing Library treat every OTHER sibling in the tree
// (the whole scene grid) as hidden-behind-a-modal by default. The real
// gorhom sheet does not have this artifact; this is a mock-only interaction,
// so queries opt back into the full tree.
configure({ defaultIncludeHiddenElements: true });

let mockScheme: ThemeName = 'dark';

const PHONE = { width: 360, height: 800, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

// Mock translation — echoes the key plus JSON params, exactly like
// world-tile-detail-sheet.test.tsx.
// `mockNames`, when set, answers for the building names with a real catalogue.
let mockNames: Record<string, Record<string, string>> | null = null;
jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const [group, code] = key.split('.') as [string, string];
      if (mockNames !== null && /^building(s|_captions)$/.test(group)) {
        return mockNames[group]?.[code] ?? key;
      }
      if (params) {
        return `${key} ${JSON.stringify(params)}`;
      }
      return key;
    },
  }),
}));

// Mock bottom sheet — a forwardRef View, exactly like world-tile-detail-sheet.test.tsx.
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
    BottomSheetScrollView: ReactNativeMock.View,
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// Stub the upgrade mutation rather than wrapping this suite in a
// QueryClientProvider — the same hook-stubbing pattern resource-bar.test.tsx
// uses. What the mutation does is building-upgrade.test.tsx's subject; here it
// only needs to not demand a query client.
jest.mock('../src/features/city/api/useUpgradeBuilding', () => ({
  useUpgradeBuilding: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

// `@expo/vector-icons` pulls in `expo-font` -> `expo-asset`, which is not
// resolvable from Jest's plain Node resolution in this workspace (a pre-existing
// hoisting gap, not something this plan's code introduces). Mock it the same
// way `@gorhom/bottom-sheet` is mocked project-wide: a trivial View standing
// in for a native-backed component the test does not need to render for real.
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactNativeMock = require('react-native');
  return {
    MaterialCommunityIcons: (props: { name: string }) => (
      <ReactNativeMock.View {...props} testID={`icon-${props.name}`} />
    ),
  };
});

/** WCAG 2.x contrast ratio between two `#RRGGBB` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
      const channel = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
      const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      return sum + weight * linear;
    }, 0);
  const [first, second] = [luminance(a), luminance(b)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function buildCity(): CityData {
  const occupied: Record<string, { code: string; category: string }> = {
    plot_01: { code: 'palace', category: 'core' },
    plot_02: { code: 'farm', category: 'economy' },
    plot_03: { code: 'lumber_mill', category: 'economy' },
    plot_04: { code: 'quarry', category: 'economy' },
    plot_05: { code: 'warehouse', category: 'economy' },
  };

  const slots = Array.from({ length: 18 }, (_, index) => {
    const slot = `plot_${String(index + 1).padStart(2, '0')}`;
    const occupant = occupied[slot];

    if (!occupant) {
      return { slot, status: 'empty' as const, building: null };
    }

    return {
      slot,
      status: 'occupied' as const,
      building: {
        slot,
        code: occupant.code,
        name_key: `buildings.${occupant.code}`,
        category: occupant.category,
        level: 1,
        max_level: 10,
        next_level_cost: { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 },
        build_time_seconds: 60,
      },
    };
  });

  return {
    player: { id: 'player-1', name: 'Governor', world_id: 'world-1' },
    world: { id: 'world-1', code: 'W1', name: 'World One' },
    city: { id: 'city-1', name_key: 'city.starter_name', x: 10, y: 20 },
    resources: {
      current: { food: 100, wood: 100, stone: 100, iron: 100, gold: 100 },
      capacity: { food: 1000, wood: 1000, stone: 1000, iron: 1000, gold: 1000 },
      rate: { food: 3600, wood: 3600, stone: 3600, iron: 0, gold: 0 },
    },
    slots,
    constructions: [],
    queue_limit: 4,
    realtime: {
      key: 'k',
      host: 'realtime.test',
      port: 443,
      scheme: 'https',
      auth_endpoint: 'https://realtime.test/auth',
    },
    server_time: new Date().toISOString(),
  } as unknown as CityData;
}

describe('CityScene', () => {
  beforeEach(() => {
    useCitySelectionStore.setState({ selectedSlot: null });
  });

  it('renders exactly one accessible button per server slot, none hardcoded', () => {
    const city = buildCity();
    const { getByLabelText, getAllByRole } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    const buttons = getAllByRole('button');
    expect(buttons).toHaveLength(city.slots.length);
    expect(buttons).toHaveLength(18);
  });

  it('renders the generated city ground once', () => {
    const city = buildCity();
    const { getByTestId } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    expect(getByTestId('city-ground')).toBeTruthy();

    const sceneSource = readFileSync(
      join(__dirname, '../src/features/city/components/CityScene.tsx'),
      'utf8',
    );
    expect(sceneSource.match(/city_ground\.png/g)).toHaveLength(1);
  });

  it('keeps every plot at or above the 44pt touch target regardless of visual size', () => {
    const city = buildCity();
    const { getByLabelText, getAllByRole } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    for (const button of getAllByRole('button')) {
      const style = Array.isArray(button.props['style'])
        ? Object.assign({}, ...button.props['style'].flat(Infinity))
        : button.props['style'];
      const { left, right, top, bottom } = button.props['hitSlop'];
      expect(style.width + left + right).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(style.height + top + bottom).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    }
  });

  describe('plot height', () => {
    afterEach(() => {
      mockWindow = PHONE;
    });

    function plotsIn(width: number, height: number, city = buildCity()) {
      const view = render(
        <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
      );
      fireEvent(view.getByTestId('city-scroll'), 'layout', {
        nativeEvent: { layout: { width, height, x: 0, y: 0 } },
      });
      const scene = within(view.getByTestId('city-scroll'));
      const plots = scene
        .queryAllByRole('button')
        .map((plot) => StyleSheet.flatten(plot.props['style']) as { width: number; height: number });
      view.unmount();
      return plots;
    }

    it('draws no plot until the scrolling area is measured', () => {
      const view = render(
        <CityScene
          city={buildCity()}
          receivedAt={Date.now()}
          isRefreshing={false}
          onRefresh={jest.fn()}
        />,
      );
      expect(within(view.getByTestId('city-scroll')).queryAllByRole('button')).toHaveLength(0);
      expect(plotsIn(360, 0)).toHaveLength(0);
      expect(plotsIn(0, 580)).toHaveLength(0);
    });

    // The scrolling area of each screen, with and without the notice.
    it.each([
      [320, 421.5, PHONE],
      [360, 581, PHONE],
      [360, 526, PHONE],
      [412, 695, PHONE],
      [820, 966, TABLET],
      [820, 911, TABLET],
    ])('shows all five rows at once in %d x %d', (width, height, window) => {
      mockWindow = window;
      const plots = plotsIn(width, height);
      expect(plots).toHaveLength(18);
      expect(new Set(plots.map((plot) => plot.height)).size).toBe(1);
      expect(plots[0]!.width).toBe(width / 4);
      expect(plots[0]!.height * 5).toBeLessThanOrEqual(height);
    });

    it('scrolls square plots when the city outgrows the screen', () => {
      const city = buildCity();
      const empty = city.slots.at(-1)!;
      city.slots = [
        ...city.slots,
        ...Array.from({ length: 22 }, (_, index) => ({ ...empty, slot: `plot_${index + 19}` })),
      ];
      expect(plotsIn(360, 581, city)[0]).toMatchObject({ width: 90, height: 90 });
    });
  });

  it('opens the sheet with the empty-plot copy when an empty plot is pressed', () => {
    const city = buildCity();
    const { getByLabelText, getAllByRole, getByText } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    const emptyPlotIndex = city.slots.findIndex((slot) => slot.slot === 'plot_07');
    fireEvent.press(getAllByRole('button')[emptyPlotIndex]!);

    expect(useCitySelectionStore.getState().selectedSlot).toBe('plot_07');
    expect(getByText('city.slot_empty')).toBeTruthy();
    expect(getByText('city.slot_empty_hint')).toBeTruthy();
    expect(getByText('city.slot_empty_next')).toBeTruthy();
    // A picture of a finished house contradicted the title above it.
    const sheet = readFileSync(
      join(__dirname, '../src/features/city/components/CitySlotDetailSheet.tsx'),
      'utf8',
    );
    expect(sheet).not.toContain('village-house');
  });

  it('names what each queue pip holds, and marks the vacancies without making them buttons', () => {
    const now = Date.now();
    const city = buildCity();
    city.constructions = [
      {
        id: 'order-1',
        building_code: 'farm',
        from_level: 1,
        target_level: 2,
        started_at: new Date(now - 10_000).toISOString(),
        finishes_at: new Date(now + 10_000).toISOString(),
      },
    ];
    const { getByTestId } = render(
      <CityScene city={city} receivedAt={now} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const queue = within(getByTestId('city-queue'));
    const pips = queue.getAllByRole('button');
    expect(pips).toHaveLength(1);
    expect(within(pips[0]!).getByText('buildings.farm')).toBeTruthy();
    expect(within(pips[0]!).getByTestId('icon-chevron-right')).toBeTruthy();
    expect(StyleSheet.flatten(pips[0]!.props['style']).minHeight).toBeGreaterThanOrEqual(
      MIN_TOUCH_TARGET,
    );
    expect(queue.getAllByText('city.queue_slot_free_caption')).toHaveLength(3);
  });

  it('has the queue captions and hints in every language', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const { city } = CATALOGUES[locale];
      expect(city.slot_empty_next.trim()).toBeTruthy();
      expect(city.queue_slot_free_caption.trim()).toBeTruthy();
      // One line on a quarter of a 360pt row.
      expect(city.queue_slot_free_caption.length).toBeLessThanOrEqual(8);
      for (const hint of [
        city.queue_idle_ready,
        city.queue_idle_cannot_afford,
        city.queue_idle_max_level,
      ]) {
        expect(hint.trim()).toBeTruthy();
        // Two lines at most on a 360pt row, which is what a pip's height holds.
        expect(hint.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it('opens the sheet with building details and the upgrade CTA when an occupied plot is pressed', () => {
    const city = buildCity();
    const { getByLabelText, getAllByRole, getByText } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    const palaceIndex = city.slots.findIndex((slot) => slot.slot === 'plot_01');
    fireEvent.press(getAllByRole('button')[palaceIndex]!);

    expect(useCitySelectionStore.getState().selectedSlot).toBe('plot_01');
    expect(getByText('progression.level_of {"level":1,"max":10}')).toBeTruthy();
    // Phase 07 removed this CTA client-side and promised Phase 09 would restore
    // it. This assertion is that promise, reversed.
    expect(getByText('building.upgrade')).toBeTruthy();
  });

  it('adds no button to an idle queue', () => {
    const city = buildCity();
    const { getByLabelText, getAllByRole } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    expect(getByLabelText('city.queue_accessibility {"active":0,"max":4}')).toBeTruthy();
    expect(getAllByRole('button')).toHaveLength(18);
  });

  it('keeps identity and queue in opaque bands outside the scrolling scene', () => {
    const { getByTestId, getByLabelText } = render(
      <CityScene city={buildCity()} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const scene = getByLabelText('city.scene_accessibility');
    const hudPanels = Object.values(palette).map((colors) => colors.hud.panel);

    for (const id of ['city-identity', 'city-queue']) {
      const band = getByTestId(id);
      const style = StyleSheet.flatten(band.props['style']);
      // In flow, so no plot can sit underneath at any scroll position.
      expect(style.position).not.toBe('absolute');
      expect(hudPanels).toContain(style.backgroundColor);
      expect(within(scene).queryByTestId(id)).toBeNull();
    }
  });

  it('sizes the ground art to the scene, never to the image file', () => {
    const { getByTestId } = render(
      <CityScene city={buildCity()} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const ground = getByTestId('city-ground');
    expect(ground.props['resizeMode']).toBe('cover');
    // Insets alone lose to the asset's intrinsic 1024x1024 and add empty scroll.
    expect(StyleSheet.flatten(ground.props['style'])).toMatchObject({
      position: 'absolute',
      width: '100%',
      height: '100%',
    });
  });

  it('jumps to the building a filled queue pip stands for', () => {
    const now = Date.now();
    const city = buildCity();
    city.server_time = new Date(now).toISOString();
    city.constructions = [
      {
        id: 'order-1',
        building_code: 'farm',
        target_level: 2,
        started_at: new Date(now - 10_000).toISOString(),
        finishes_at: new Date(now + 10_000).toISOString(),
      },
    ] as unknown as CityData['constructions'];

    const { getByLabelText } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    expect(getByLabelText('city.queue_accessibility {"active":1,"max":4}')).toBeTruthy();

    fireEvent.press(getByLabelText('city.queue_slot_accessible {"building":"buildings.farm"}'));

    // plot_02 is the farm in buildCity()'s roster.
    expect(useCitySelectionStore.getState().selectedSlot).toBe('plot_02');
  });

  it('ticks a timer on every plot with an open order, not just the soonest', () => {
    const now = Date.now();
    const city = buildCity();
    city.server_time = new Date(now).toISOString();
    city.constructions = [
      {
        id: 'construction-farm',
        building_code: 'farm',
        from_level: 1,
        target_level: 2,
        started_at: new Date(now - 10_000).toISOString(),
        finishes_at: new Date(now + 30_000).toISOString(),
      },
      {
        id: 'construction-quarry',
        building_code: 'quarry',
        from_level: 1,
        target_level: 2,
        started_at: new Date(now - 10_000).toISOString(),
        finishes_at: new Date(now + 90_000).toISOString(),
      },
    ];

    const { getByLabelText, getAllByText } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    expect(getAllByText(/^\d{2}:\d{2}:\d{2}$/)).toHaveLength(2);
  });

  it('advances the queue progress between reads', () => {
    jest.useFakeTimers();
    try {
      const receivedAt = Date.now();
      const serverNow = receivedAt - 3_600_000;
      const city = buildCity();
      city.server_time = new Date(serverNow).toISOString();
      city.constructions = [
        {
          id: 'construction-farm',
          building_code: 'farm',
          from_level: 1,
          target_level: 2,
          started_at: new Date(serverNow).toISOString(),
          finishes_at: new Date(serverNow + 100_000).toISOString(),
        },
      ];
      const { getByLabelText } = render(
        <CityScene city={city} receivedAt={receivedAt} isRefreshing={false} onRefresh={jest.fn()} />,
      );
      const filled = () =>
        within(getByLabelText('city.queue_slot_accessible {"building":"buildings.farm"}'))
          .UNSAFE_getAllByType(View)
          .map((view) => StyleSheet.flatten(view.props['style'])?.width)
          .find((width) => typeof width === 'string');
      expect(filled()).toBe('0%');

      act(() => {
        jest.advanceTimersByTime(25_000);
      });

      expect(filled()).toBe('25%');
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps counting down from the original read while the same city is re-rendered', () => {
    jest.useFakeTimers();
    try {
      const receivedAt = Date.now();
      const city = buildCity();
      // The server clock runs an hour behind the device.
      const serverNow = receivedAt - 3_600_000;
      city.server_time = new Date(serverNow).toISOString();
      city.constructions = [
        {
          id: 'construction-farm',
          building_code: 'farm',
          from_level: 1,
          target_level: 2,
          started_at: new Date(serverNow).toISOString(),
          finishes_at: new Date(serverNow + 600_000).toISOString(),
        },
      ];
      const scene = () => (
        <CityScene city={city} receivedAt={receivedAt} isRefreshing={false} onRefresh={jest.fn()} />
      );
      const { getByLabelText, getByText, rerender } = render(scene());
      fireEvent(getByLabelText('city.scene_accessibility'), 'layout', {
        nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
      });
      expect(getByText('00:10:00')).toBeTruthy();

      act(() => {
        jest.advanceTimersByTime(60_000);
      });
      rerender(scene());

      expect(getByText('00:09:00')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('what can be upgraded now', () => {
  beforeEach(() => useCitySelectionStore.setState({ selectedSlot: null }));

  const COST = { food: 0, wood: 50, stone: 0, iron: 0, gold: 0 };
  const order = (building_code: string) =>
    ({
      id: `order-${building_code}`,
      building_code,
      from_level: 1,
      target_level: 2,
      started_at: new Date(Date.now() - 10_000).toISOString(),
      finishes_at: new Date(Date.now() + 60_000).toISOString(),
    }) as CityData['constructions'][number];

  /** The palace is at its last level, as in a new city; the other four cost 50 wood. */
  function newCity(change: (city: CityData) => void = () => undefined): CityData {
    const city = buildCity();
    for (const { building } of city.slots) {
      if (building === null) continue;
      building.next_level_cost = { ...COST };
      if (building.code === 'palace') building.level = building.max_level;
    }
    change(city);
    return city;
  }

  function open(city: CityData) {
    const view = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );
    fireEvent(view.getByLabelText('city.scene_accessibility'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 600, x: 0, y: 0 } },
    });
    return view;
  }

  /** Codes of the buildings with the arrow, each checked against its own sheet. */
  function marked(city: CityData): string[] {
    const view = open(city);
    const codes = city.slots.flatMap(({ slot, building }) => {
      if (building === null) return [];
      const label = new RegExp(`^city\\.slot_accessible_.*"buildings\\.${building.code}"`);
      const hasMark =
        within(view.getByLabelText(label)).queryByTestId('city-slot-upgrade') !== null;
      act(() => useCitySelectionStore.setState({ selectedSlot: slot }));
      expect(view.queryByText('building.upgrade') !== null).toBe(hasMark);
      act(() => useCitySelectionStore.setState({ selectedSlot: null }));
      return hasMark ? [building.code] : [];
    });
    view.unmount();
    return codes;
  }

  it('marks every building of a new city but the finished palace', () => {
    expect(marked(newCity())).toEqual(['farm', 'lumber_mill', 'quarry', 'warehouse']);
  });

  it('drops the mark of a building under construction, and only that one', () => {
    const city = newCity((next) => {
      next.constructions = [order('farm')];
    });
    expect(marked(city)).toEqual(['lumber_mill', 'quarry', 'warehouse']);
  });

  it('drops the mark of a building the last read cannot pay for', () => {
    const city = newCity((next) => {
      next.slots[1]!.building!.next_level_cost = { ...COST, wood: 101 };
      // Would be covered at once if the ticking bar were asked.
      next.resources.rate.wood = 3_600_000;
      next.server_time = new Date(Date.now() - 60_000).toISOString();
    });
    expect(marked(city)).toEqual(['lumber_mill', 'quarry', 'warehouse']);
  });

  it('marks nothing while the queue is full', () => {
    const city = newCity((next) => {
      next.constructions = [order('farm')];
      next.queue_limit = 1;
    });
    expect(marked(city)).toEqual([]);
  });

  const hintOf = (city: CityData) => {
    const view = open(city);
    const hint = within(view.getByTestId('city-queue-hint'));
    const text = hint.getByText(/^city\.queue_idle_/).props['children'];
    const hasArrow = hint.queryByTestId('icon-arrow-up-bold') !== null;
    expect(view.queryByText('city.queue_slot_free_caption')).toBeNull();
    view.unmount();
    return [text, hasArrow];
  };

  it('says what to do, or what is in the way, while nothing is being built', () => {
    const broke = newCity((next) => {
      next.resources.current.wood = 0;
    });
    const finished = newCity((next) => {
      for (const { building } of next.slots) if (building) building.level = building.max_level;
    });
    expect(hintOf(newCity())).toEqual(['city.queue_idle_ready', true]);
    expect(hintOf(broke)).toEqual(['city.queue_idle_cannot_afford', false]);
    expect(hintOf(finished)).toEqual(['city.queue_idle_max_level', false]);
  });

  it('gives the row back to the pips, at the same height, with the first order', () => {
    const idle = open(newCity());
    const hint = StyleSheet.flatten(idle.getByTestId('city-queue-hint').props['style']);
    idle.unmount();
    const busy = open(
      newCity((next) => {
        next.constructions = [order('farm')];
      }),
    );
    expect(busy.queryByTestId('city-queue-hint')).toBeNull();
    const pip = within(busy.getByTestId('city-queue')).getByRole('button');
    expect(StyleSheet.flatten(pip.props['style']).minHeight).toBe(hint.minHeight);
    expect(busy.getAllByText('city.queue_slot_free_caption')).toHaveLength(3);
  });
});

describe('CitySlot selection', () => {
  afterEach(() => {
    mockScheme = 'dark';
  });

  /** `city_ground.png` at 256x256: 95% of it is at or below this luminance (0.29). */
  const LIGHTEST_GROUND = '#939393';
  const city = buildCity();
  const occupied = city.slots.find((slot) => slot.building !== null)!;
  const empty = city.slots.find((slot) => slot.building === null)!;

  function draw(slot: CityData['slots'][number], isSelected: boolean, size = 96) {
    const view = render(
      <CitySlot
        slot={slot}
        size={size}
        isBuilding={false}
        constructionFinishTimestamp={null}
        isSelected={isSelected}
        onPress={jest.fn()}
      />,
    );
    const button = view.getByRole('button');
    const outer = StyleSheet.flatten(button.props['style']);
    const card = button.children[0] as unknown as { props: { style: object } };
    const inner = StyleSheet.flatten(card.props.style) as Record<string, unknown>;
    return { view, outer, inner };
  }

  /** The caption's ink and the plate it is written on. */
  function captionColors(view: ReturnType<typeof render>, key: string) {
    const ink = StyleSheet.flatten(view.getByText(key).props['style']).color as string;
    const plate = view
      .UNSAFE_getAllByType(View)
      .filter((node) => within(node).queryByText(key) !== null)
      .map((node) => StyleSheet.flatten(node.props['style'])?.backgroundColor)
      .filter((color) => typeof color === 'string')
      .at(-1) as string;
    return { ink, plate };
  }

  const cases = (['light', 'dark'] as const).flatMap((scheme) => [
    { scheme, name: 'occupied', slot: occupied },
    { scheme, name: 'empty', slot: empty },
  ]);

  it.each(cases)(
    'outlines a selected $name plot in two strokes in the $scheme theme',
    ({ scheme, slot }) => {
      mockScheme = scheme;
      const rest = draw(slot, false);
      const { outer, inner } = draw(slot, true);
      const colors = palette[scheme];
      const outerColor = outer.borderColor as string;
      const innerColor = inner['borderColor'] as string;

      expect(outer.borderWidth).toBeGreaterThanOrEqual(2);
      expect(inner['borderWidth']).toBeGreaterThanOrEqual(2);
      expect(inner['borderStyle']).toBe('solid');
      expect(contrast(outerColor, LIGHTEST_GROUND)).toBeGreaterThanOrEqual(3);
      for (const against of [outerColor, colors.bg.sunken, colors.hud.panel]) {
        expect(contrast(innerColor, against)).toBeGreaterThanOrEqual(3);
      }

      // The outer stroke replaces the padding: same plot, same card.
      expect(outer.width).toBe(rest.outer.width);
      expect(Number(outer.borderWidth) + Number(outer.padding)).toBe(
        Number(rest.outer.borderWidth) + Number(rest.outer.padding),
      );
    },
  );

  it.each(['light', 'dark'] as const)(
    'keeps the caption at AA in the %s theme and flips its plate when selected',
    (scheme) => {
      mockScheme = scheme;
      const key = occupied.building!.name_key;
      const rest = captionColors(draw(occupied, false).view, key);
      const selected = captionColors(draw(occupied, true).view, key);

      expect(contrast(rest.ink, rest.plate)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(selected.ink, selected.plate)).toBeGreaterThanOrEqual(4.5);
      // Lightness, not hue, tells the two plates apart.
      expect(contrast(rest.plate, selected.plate)).toBeGreaterThanOrEqual(3);
    },
  );

  it('keeps the level badge and the caption in place when the plot is selected', () => {
    // Distance from the plot's outer edge: both borders, the padding and the offset.
    const place = (isSelected: boolean) => {
      const { view, outer, inner } = draw(occupied, isSelected);
      const footer = StyleSheet.flatten(view.getByTestId('city-slot-footer').props['style']);
      const level = StyleSheet.flatten(view.getByTestId('city-slot-level').props['style']);
      const key = occupied.building!.name_key;
      const plate = view
        .UNSAFE_getAllByType(View)
        .filter((node) => within(node).queryByText(key) !== null)
        .map((node) => StyleSheet.flatten(node.props['style']))
        .at(-1)!;
      const edge =
        Number(outer.borderWidth) + Number(outer.padding) + Number(inner['borderWidth']);
      return {
        left: edge + Number(footer.left),
        right: edge + Number(footer.right),
        bottom: edge + Number(footer.bottom),
        captionPadding: plate.paddingHorizontal,
        levelTop: edge + Number(level.top),
        levelLeft: edge + Number(level.left),
      };
    };

    expect(place(true)).toEqual(place(false));
  });

  // Plot sizes on a 360pt phone and on an 820pt tablet, and a square one.
  it.each([
    [90, 114, PHONE],
    [205, 193, TABLET],
    [90, 90, PHONE],
  ])('fills a %i x %i plot from its top, and holds still when selected', (size, height, window) => {
    mockWindow = window;
    try {
      const place = (isSelected: boolean) => {
        const view = render(
          <CitySlot
            slot={occupied}
            size={size}
            height={height}
            isBuilding={false}
            constructionFinishTimestamp={null}
            isSelected={isSelected}
            onPress={jest.fn()}
          />,
        );
        const card = view.getByRole('button').children[0] as unknown as {
          props: { style: object };
        };
        const { borderWidth } = StyleSheet.flatten(card.props.style) as { borderWidth: number };
        const art = StyleSheet.flatten(
          view.getByLabelText(/^city\.building_image_accessibility/).props['style'],
        ) as { top: number; left: number; width: number; height: number };
        view.unmount();
        return { ...art, top: art.top + borderWidth, left: art.left + borderWidth };
      };

      const art = place(false);
      const name = window === TABLET ? 28 : 20;
      expect(art.top).toBe(0);
      expect(art.height).toBeGreaterThanOrEqual(height - 4 - name);
      // Centred, with no gap at either side.
      expect(art.left).toBeLessThanOrEqual(0);
      expect(art.left * 2 + art.width).toBeCloseTo(size - 4);
      expect(place(true)).toEqual(art);
    } finally {
      mockWindow = PHONE;
    }
  });

  // On an 820pt tablet the room above the name is 161pt, for a picture 201pt wide.
  it.each([
    ['barracks', 205, 193, TABLET, 0.173, 0.831],
    ['marketplace', 205, 193, TABLET, 0.301, 0.833],
    ['tavern', 205, 182, TABLET, 0.237, 0.811],
    ['palace', 205, 193, TABLET, 0, 1],
    ['barracks', 90, 114, PHONE, 0.173, 0.831],
    ['marketplace', 90, 114, PHONE, 0.301, 0.833],
  ] as const)(
    'spends the air above %s before its base on a %i x %i plot',
    (code, size, height, window, top, base) => {
      mockWindow = window;
      try {
        const place = (isSelected: boolean) => {
          const view = render(
            <CitySlot
              slot={{ ...occupied, building: { ...occupied.building!, code } }}
              size={size}
              height={height}
              isBuilding={false}
              constructionFinishTimestamp={null}
              isSelected={isSelected}
              onPress={jest.fn()}
            />,
          );
          const art = StyleSheet.flatten(
            view.getByLabelText(/^city\.building_image_accessibility/).props['style'],
          ) as { top: number; height: number };
          view.unmount();
          return { top: art.top + (isSelected ? 2 : 0), height: art.height };
        };

        const art = place(false);
        const room = height - 4 - (window === TABLET ? 28 : 20);
        const firstRow = art.top + art.height * top;
        const lastRow = art.top + art.height * base;
        if (window === PHONE || code === 'palace') expect(art.top).toBeCloseTo(0);
        else {
          expect(art.top).toBeLessThan(0);
          // Either the whole building shows, or there is no air left to give.
          expect(Math.min(Math.abs(lastRow - room), Math.abs(firstRow - 4))).toBeLessThan(0.01);
          expect(firstRow).toBeGreaterThanOrEqual(3.99);
        }
        // No gap between the art and the name.
        expect(art.top + art.height).toBeGreaterThanOrEqual(room - 0.01);
        const selected = place(true);
        expect(selected.top).toBeCloseTo(art.top);
        expect(selected.height).toBe(art.height);
      } finally {
        mockWindow = PHONE;
      }
    },
  );

  /** The plot with a timer or an arrow, and where its parts are, from the card's edge. */
  function drawAction(
    kind: 'timer' | 'upgrade',
    { size = 96, isSelected = false }: { size?: number; isSelected?: boolean } = {},
  ) {
    const view = render(
      <CitySlot
        slot={occupied}
        size={size}
        isBuilding={kind === 'timer'}
        canUpgrade={kind === 'upgrade'}
        constructionFinishTimestamp={kind === 'timer' ? Date.now() + 60_000 : null}
        isSelected={isSelected}
        onPress={jest.fn()}
      />,
    );
    const styleOf = (id: string) => StyleSheet.flatten(view.getByTestId(id).props['style']);
    const card = view.getByRole('button').children[0] as unknown as { props: { style: object } };
    const border = Number(
      (StyleSheet.flatten(card.props.style) as { borderWidth: number }).borderWidth,
    );
    const footer = styleOf('city-slot-footer');
    const level = styleOf('city-slot-level');
    const plate = styleOf(`city-slot-${kind}`);
    const at = {
      levelTop: border + Number(level.top),
      levelLeft: border + Number(level.left),
      right: border + Number(footer.right) + Number(plate.marginRight),
      bottom: border + Number(footer.bottom) + Number(plate.marginBottom),
    };
    return { view, plate, at };
  }

  it.each(['timer', 'upgrade'] as const)(
    'keeps the level on top and the %s at the bottom, selected or not',
    (kind) => {
      const rest = drawAction(kind);
      expect(rest.at).toEqual({ levelTop: 2, levelLeft: 2, right: 2, bottom: 2 });
      expect(drawAction(kind, { isSelected: true }).at).toEqual(rest.at);
    },
  );

  // 320, 360, 412 and 820pt wide, and a plot too small for its name.
  it.each([
    [60, PHONE],
    [80, PHONE],
    [90, PHONE],
    [103, PHONE],
    [205, TABLET],
  ])('stacks level, action and name without overlap on a plot of %ipt', (size, window) => {
    mockWindow = window;
    try {
      const isTablet = window === TABLET;
      const { level, timer, name } = isTablet
        ? { level: 20 + 2, timer: 24, name: 24 + 4 }
        : { level: 16 + 2, timer: 20, name: 16 + 4 };
      for (const kind of ['timer', 'upgrade'] as const) {
        const { view, plate, at } = drawAction(kind, { size });
        // In the footer's flow and before the caption, so it can never cover the name.
        const footer = within(view.getByTestId('city-slot-footer'));
        expect(footer.getByTestId(`city-slot-${kind}`)).toBeTruthy();
        expect(plate.position).not.toBe('absolute');
        const caption = footer.queryByText(occupied.building!.name_key);
        expect(caption !== null).toBe(size >= 76);

        const height = kind === 'timer' ? timer : Number(plate.height);
        const card = size - 4;
        const top = card - (caption ? name : 0) - at.bottom - height;
        expect(top).toBeGreaterThanOrEqual(at.levelTop + level);
        view.unmount();
      }
    } finally {
      mockWindow = PHONE;
    }
  });

  it.each([
    [80, false],
    [80, true],
    [90, false],
    [90, true],
  ])('keeps the timer inside the strokes of a %ipt plot (selected: %s)', (size, isSelected) => {
    const { view } = drawAction('timer', { size, isSelected });
    const room = size - 8;
    const scaleAt = (width: number) => {
      fireEvent(view.getByTestId('city-slot-timer'), 'layout', {
        nativeEvent: { layout: { width, height: 20, x: 0, y: 0 } },
      });
      const { transform } = StyleSheet.flatten(view.getByTestId('city-slot-timer').props['style']);
      return (transform as unknown as { scale: number }[])[0]!.scale;
    };

    expect(scaleAt(room)).toBe(1);
    // "00:18:50" and "100:18:50" at 16pt.
    for (const width of [75.13, 85]) {
      expect(scaleAt(width) * width).toBeCloseTo(Math.min(width, room));
    }
    expect(scaleAt(room)).toBe(1);
  });

  it.each([60, 96])('leaves an empty plot of %ipt to a dashed outline', (size) => {
    const { view, inner } = draw(empty, false, size);

    expect(inner['borderStyle']).toBe('dashed');
    expect(inner['borderWidth']).toBe(1);
    // Under full strength it falls below 3:1 against the ground.
    expect(inner['opacity']).toBe(1);
    // No word, no plate and no offer to build.
    const card = view.getByRole('button').children[0] as unknown as {
      props: { children: unknown };
    };
    expect(card.props.children).toBe(false);
    expect(view.getByLabelText('city.slot_accessible_empty')).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)(
    'marks a building that can be upgraded with an arrow at AA in the %s theme',
    (scheme) => {
      mockScheme = scheme;
      const { view, plate } = drawAction('upgrade', { size: 90 });
      const arrow = within(view.getByTestId('city-slot-upgrade')).getByTestId('icon-arrow-up-bold');
      expect(arrow.props['size']).toBeGreaterThanOrEqual(20);
      // The plate is no taller than the arrow on it.
      expect(plate.height).toBe(arrow.props['size']);
      expect(contrast(arrow.props['color'], plate.backgroundColor as string)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        view.getByLabelText(
          'city.slot_accessible_upgradable {"building":"buildings.palace","level":1}',
        ),
      ).toBeTruthy();
    },
  );

  describe('without a connection', () => {
    const realOnLine = Object.getOwnPropertyDescriptor(globalThis.navigator, 'onLine');
    const realWindow = {
      add: Object.getOwnPropertyDescriptor(globalThis.window, 'addEventListener'),
      remove: Object.getOwnPropertyDescriptor(globalThis.window, 'removeEventListener'),
    };
    const listeners = new Map<string, Set<() => void>>();
    const report = (onLine: boolean) =>
      act(() => {
        Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value: onLine });
        listeners.get(onLine ? 'online' : 'offline')?.forEach((listener) => listener());
      });
    const put = (target: object, key: string, real: PropertyDescriptor | undefined) =>
      real ? Object.defineProperty(target, key, real) : Reflect.deleteProperty(target, key);

    beforeEach(() => {
      listeners.clear();
      Object.defineProperty(globalThis.window, 'addEventListener', {
        configurable: true,
        value: (type: string, listener: () => void) =>
          listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
      });
      Object.defineProperty(globalThis.window, 'removeEventListener', {
        configurable: true,
        value: (type: string, listener: () => void) => listeners.get(type)?.delete(listener),
      });
    });
    afterEach(() => {
      put(globalThis.navigator, 'onLine', realOnLine);
      put(globalThis.window, 'addEventListener', realWindow.add);
      put(globalThis.window, 'removeEventListener', realWindow.remove);
    });

    it.each(['light', 'dark'] as const)(
      'turns the arrow into a quiet outline and stops offering the upgrade in the %s theme',
      (scheme) => {
        mockScheme = scheme;
        const { view, plate } = drawAction('upgrade', { size: 90 });
        const mark = within(view.getByTestId('city-slot-upgrade'));
        const accent = mark.getByTestId('icon-arrow-up-bold').props['color'];

        report(false);

        expect(mark.queryByTestId('icon-arrow-up-bold')).toBeNull();
        const { color } = mark.getByTestId('icon-arrow-up-bold-outline').props;
        expect(color).toBe(palette[scheme].text.secondary);
        expect(color).not.toBe(accent);
        expect(contrast(color, plate.backgroundColor as string)).toBeGreaterThanOrEqual(3);
        expect(
          view.getByLabelText(
            'city.slot_accessible_occupied {"building":"buildings.palace","level":1}',
          ),
        ).toBeTruthy();

        report(true);

        expect(mark.getByTestId('icon-arrow-up-bold')).toBeTruthy();
        expect(view.getByLabelText(/^city\.slot_accessible_upgradable/)).toBeTruthy();
      },
    );

    it('quiets the arrow beside the hint of an idle queue too', () => {
      const view = render(
        <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
      );
      const hint = within(view.getByTestId('city-queue-hint'));
      expect(hint.getByTestId('icon-arrow-up-bold')).toBeTruthy();

      report(false);

      expect(hint.getByTestId('icon-arrow-up-bold-outline')).toBeTruthy();
      expect(hint.queryByTestId('icon-arrow-up-bold')).toBeNull();
    });
  });
});

describe('City text size', () => {
  afterEach(() => {
    mockWindow = PHONE;
  });

  function sizes(window: typeof PHONE) {
    mockWindow = window;
    const now = Date.now();
    const city = buildCity();
    city.server_time = new Date(now).toISOString();
    city.constructions = [
      {
        building_code: 'farm',
        target_level: 2,
        started_at: new Date(now).toISOString(),
        finishes_at: new Date(now + 60_000).toISOString(),
      },
    ] as unknown as CityData['constructions'];
    const view = render(
      <CityScene city={city} receivedAt={now} isRefreshing={false} onRefresh={jest.fn()} />,
    );
    fireEvent(view.getByLabelText('city.scene_accessibility'), 'layout', {
      nativeEvent: { layout: { width: window.width, height: 800, x: 0, y: 0 } },
    });
    const scene = within(view.getByLabelText('city.scene_accessibility'));
    const queue = within(view.getByTestId('city-queue'));
    const fontSize = (node: { props: Record<string, unknown> }) =>
      (StyleSheet.flatten(node.props['style'] as object) as { fontSize: number }).fontSize;
    return {
      city: fontSize(view.getByText('city.starter_name')),
      territory: fontSize(view.getByText(/^city\.location/)),
      building: fontSize(scene.getByText('buildings.farm')),
      level: fontSize(scene.getAllByText('1')[0]!),
      timer: fontSize(scene.getByText(/^00:0[01]:\d\d$/)),
      queueTitle: fontSize(queue.getByText('city.queue_title')),
      queueSlots: fontSize(queue.getByText(/^city\.queue_slots/)),
      queueName: fontSize(queue.getByText('buildings.farm')),
      pip: StyleSheet.flatten(queue.getByRole('button').props['style']).minHeight,
    };
  }

  it('goes up on a tablet', () => {
    expect(sizes(TABLET)).toEqual({
      city: 18,
      territory: 16,
      building: 16,
      level: 16,
      timer: 18,
      queueTitle: 18,
      queueSlots: 16,
      queueName: 16,
      pip: 56,
    });
  });

  it('stays as it was on a phone', () => {
    expect(sizes(PHONE)).toEqual({
      city: 14,
      territory: 12,
      building: 12,
      level: 12,
      timer: 16,
      queueTitle: 14,
      queueSlots: 12,
      queueName: 12,
      pip: 44,
    });
  });
});

describe('CitySlot caption', () => {
  const buildings = JSON.parse(
    readFileSync(join(__dirname, '../../../packages/game-data/data/buildings.json'), 'utf8'),
  ) as { code: string; name_key: string }[];
  const template = buildCity().slots[0]!;

  afterEach(() => {
    mockNames = null;
    mockWindow = PHONE;
  });

  function drawCaption(slot: CityData['slots'][number], isSelected = false) {
    const view = render(
      <CitySlot
        slot={slot}
        size={90}
        isBuilding={false}
        constructionFinishTimestamp={null}
        isSelected={isSelected}
        onPress={jest.fn()}
      />,
    );
    const text = view.getByText(/^(buildings|building_captions)\./);
    const plate = view
      .UNSAFE_getAllByType(View)
      .filter((node) => within(node).queryByText(text.props['children']) !== null)
      .map((node) => StyleSheet.flatten(node.props['style']))
      .at(-1)!;
    return { view, text, plate };
  }
  const occupiedBy = ({ code, name_key }: { code: string; name_key: string }) => ({
    ...template,
    building: { ...template.building!, code, name_key },
  });

  it('covers the whole building catalogue', () => {
    expect(buildings).toHaveLength(18);
  });

  /** The caption written on a plot of this size, in this language. */
  function captionOf(building: { code: string; name_key: string }, locale: string, size: number) {
    mockNames = CATALOGUES[locale as keyof typeof CATALOGUES] as unknown as typeof mockNames;
    const view = render(
      <CitySlot
        slot={occupiedBy(building)}
        size={size}
        isBuilding={false}
        constructionFinishTimestamp={null}
        onPress={jest.fn()}
      />,
    );
    const names = mockNames!['buildings']!;
    const shorts = mockNames!['building_captions']!;
    const full = names[building.code]!;
    const short = shorts[building.code];
    const written = [full, short].find((name) => name && view.queryByText(name) !== null);
    // The full name is what a screen reader says at every size.
    expect(view.getByRole('button').props['accessibilityLabel']).toContain(full);
    view.unmount();
    return { full, short, written };
  }

  // Plots are a quarter of the screen: 320, 360, 412, 600 and 820pt wide.
  it.each(SUPPORTED_LOCALES)('writes every full name on a 412pt screen or wider in %s', (locale) => {
    for (const building of buildings) {
      for (const [size, window] of [
        [103, PHONE],
        [150, TABLET],
        [205, TABLET],
      ] as const) {
        mockWindow = window;
        const { full, written } = captionOf(building, locale, size);
        expect(written).toBe(full);
      }
    }
  });

  it.each([
    ['pt-BR', ['Cerco']],
    ['en', ['Siege']],
    ['es', ['Asedio']],
  ] as const)('shortens only what does not fit a 360pt screen in %s', (locale, expected) => {
    const shortened = buildings
      .map((building) => captionOf(building, locale, 90))
      .filter(({ full, written }) => written !== full)
      .map(({ written }) => written);

    expect(shortened.sort()).toEqual([...expected].sort());
  });

  it.each(SUPPORTED_LOCALES)('keeps a short name only where a 320pt screen needs it in %s', (locale) => {
    for (const building of buildings) {
      const { full, short, written } = captionOf(building, locale, 80);
      expect(written).toBe(short ?? full);
      // "Marketplace", the longest full name there, is 70pt wide at 12pt; the plot has 72.
      expect(written!.length).toBeLessThanOrEqual(11);
    }
  });

  it('is equally tall on every building, selected or not, and never under the caption size', () => {
    const slots = buildings.map(occupiedBy);
    const drawn = slots.flatMap((slot) => [drawCaption(slot), drawCaption(slot, true)]);

    expect(new Set(drawn.map(({ plate }) => plate.height)).size).toBe(1);
    expect(drawn[0]!.plate.height).toBeGreaterThan(0);
    for (const { text } of drawn) {
      const { fontScale } = Dimensions.get('window');
      expect(text.props['minimumFontScale'] * fontScale).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('city tab screen architecture', () => {
  it('renders the CityScene and never the retired card list, mutation or upgrade route', () => {
    const source = readFileSync(join(__dirname, '../app/(tabs)/city.tsx'), 'utf8');

    expect(source).toContain('CityScene');
    expect(source).not.toContain('city.buildings');
    expect(source).not.toContain('<Card');
    expect(source).not.toContain('useMutation');
    expect(source).not.toContain('/upgrade');
  });

  it('leaves the top safe area to the resource bar and drops the duplicated resource row', () => {
    const scene = readFileSync(
      join(__dirname, '../src/features/city/components/CityScene.tsx'),
      'utf8',
    );
    expect(scene).not.toContain('insets.top');
    expect(scene).not.toContain('ResourceCounter');

    const layout = readFileSync(join(__dirname, '../app/(tabs)/_layout.tsx'), 'utf8');
    expect(layout).toContain('<ResourceBar />');
    expect(layout.indexOf('<ResourceBar />')).toBeLessThan(layout.indexOf('<Tabs'));

    const bar = readFileSync(
      join(__dirname, '../src/features/economy/components/ResourceBar.tsx'),
      'utf8',
    );
    expect(bar).toContain('insets.top');
    expect(bar).not.toMatch(/height:\s*\d/);
  });

  it('refetches on app resume rather than extrapolating across a backgrounding gap', () => {
    const root = readFileSync(join(__dirname, '../app/_layout.tsx'), 'utf8');
    expect(root).toContain('focusManager.setEventListener');
    expect(root).toContain('AppState');
  });
});

describe('when the build queue is full', () => {
  const NOW = Date.parse('2026-12-24T12:00:00Z');

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    useCitySelectionStore.setState({ selectedSlot: 'plot_02' });
  });
  afterEach(() => {
    jest.useRealTimers();
    act(() => useCitySelectionStore.setState({ selectedSlot: null }));
  });

  /** One order per number of seconds left, by the server's clock. */
  function cityBuilding(secondsLeft: number[], serverNow = NOW): CityData {
    const codes = ['palace', 'lumber_mill', 'quarry', 'warehouse'];
    return {
      ...buildCity(),
      server_time: new Date(serverNow).toISOString(),
      constructions: secondsLeft.map((seconds, index) => ({
        id: `order-${index}`,
        building_code: codes[index],
        from_level: 1,
        target_level: 2,
        started_at: new Date(serverNow - 60_000).toISOString(),
        finishes_at: new Date(serverNow + seconds * 1000).toISOString(),
      })),
    } as unknown as CityData;
  }

  function scene(city: CityData, onRefresh = jest.fn()) {
    return (
      <CityScene city={city} receivedAt={NOW} isRefreshing={false} onRefresh={onRefresh} />
    );
  }

  /** The last time on the sheet, below the one the upgrade takes. */
  const timeLeft = (view: ReturnType<typeof render>) => {
    const sheet = within(view.getByTestId('gorhom-bottom-sheet'));
    expect(sheet.getByText('technology.queue_free_in')).toBeTruthy();
    return sheet.getAllByText(/^\d\d:\d\d:\d\d$/).at(-1)?.props['children'];
  };

  it('counts down to the first order to end, whatever their sequence', () => {
    expect(timeLeft(render(scene(cityBuilding([300, 45, 7200, 90]))))).toBe('00:00:45');
  });

  it('corrects the wait for a device clock that is ahead', () => {
    const city = cityBuilding([300, 45, 7200, 90], NOW - 3_600_000);
    expect(timeLeft(render(scene(city)))).toBe('00:00:45');
  });

  it('stops at zero, asks for the city once, and gives way to the upgrade', () => {
    const onRefresh = jest.fn();
    const view = render(scene(cityBuilding([300, 3, 7200, 90]), onRefresh));
    act(() => jest.advanceTimersByTime(3000));
    expect(timeLeft(view)).toBe('00:00:00');
    expect(onRefresh).toHaveBeenCalledTimes(1);

    act(() => jest.advanceTimersByTime(60_000));
    expect(timeLeft(view)).toBe('00:00:00');
    expect(onRefresh).toHaveBeenCalledTimes(1);

    view.rerender(scene(cityBuilding([300, 7200, 90]), onRefresh));
    expect(view.queryByText('technology.queue_free_in')).toBeNull();
    expect(view.queryByText('building.queue_full')).toBeNull();
    expect(view.getByText('building.upgrade')).toBeTruthy();
  });

  it('says nothing of the queue while a place is free, or in a building under way', () => {
    const view = render(scene(cityBuilding([300, 45, 90])));
    expect(view.getByText('building.upgrade')).toBeTruthy();
    expect(view.queryByText('technology.queue_free_in')).toBeNull();

    act(() => useCitySelectionStore.setState({ selectedSlot: 'plot_03' }));
    view.rerender(scene(cityBuilding([300, 45, 90, 60])));
    expect(view.getByText('city.construction_finish')).toBeTruthy();
    expect(view.queryByText('technology.queue_free_in')).toBeNull();
  });
});
