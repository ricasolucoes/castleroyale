import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { act, configure, fireEvent, render, within } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CityData } from '@castleroyale/contracts';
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

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

// Mock translation — echoes the key plus JSON params, exactly like
// world-tile-detail-sheet.test.tsx.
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
      <ReactNativeMock.View testID={`icon-${props.name}`} />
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

  it('renders the generated city ground once and replaces the interim plus icon', () => {
    const city = buildCity();
    const { getByTestId } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    expect(getByTestId('city-ground')).toBeTruthy();

    const slotSource = readFileSync(
      join(__dirname, '../src/features/city/components/CitySlot.tsx'),
      'utf8',
    );
    expect(slotSource).toContain('slot_empty_icon.png');
    expect(slotSource).not.toContain('plus-circle-outline');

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
      const hitSlop = typeof button.props['hitSlop'] === 'number' ? button.props['hitSlop'] : 0;
      expect((style.width ?? 0) + hitSlop * 2).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    }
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

  it('renders one queue pip per configured slot', () => {
    const city = buildCity();
    const { getByLabelText, getAllByRole } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    expect(getByLabelText('city.queue_accessibility {"active":0,"max":4}')).toBeTruthy();
    // Empty pips are Views, not buttons — the strip adds no accessibility nodes
    // to an idle queue, so the one-button-per-plot count is unaffected.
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

describe('CitySlot selection', () => {
  afterEach(() => {
    mockScheme = 'dark';
  });

  /** `city_ground.png` at 256x256: 95% of it is at or below this luminance (0.29). */
  const LIGHTEST_GROUND = '#939393';
  const city = buildCity();
  const occupied = city.slots.find((slot) => slot.building !== null)!;
  const empty = city.slots.find((slot) => slot.building === null)!;

  function draw(slot: CityData['slots'][number], isSelected: boolean) {
    const view = render(
      <CitySlot
        slot={slot}
        size={96}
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
    const image = StyleSheet.flatten(view.UNSAFE_getAllByType(Image)[0]!.props['style']);
    view.unmount();
    return { outer, inner, image };
  }

  it.each([
    ['occupied', occupied],
    ['empty', empty],
  ])('outlines a selected %s plot in two strokes in the light theme', (_name, slot) => {
    mockScheme = 'light';
    const rest = draw(slot, false);
    const { outer, inner } = draw(slot, true);
    const colors = palette.light;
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
  });

  it('keeps the single gold stroke in the dark theme', () => {
    const { outer, inner } = draw(occupied, true);

    expect(outer.borderWidth).toBe(0);
    expect(inner).toMatchObject({ borderWidth: 1, borderColor: palette.dark.accent.gold });
  });

  it('marks an empty plot at 3:1 or better on the ground in the light theme', () => {
    mockScheme = 'light';
    const { image } = draw(empty, false);

    expect(image.opacity).toBe(1);
    expect(contrast(image.tintColor as string, LIGHTEST_GROUND)).toBeGreaterThanOrEqual(3);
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
