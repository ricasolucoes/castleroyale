import React from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { act, configure, fireEvent, render, within } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CityData } from '@castleroyale/contracts';
import { CATALOGUES, SUPPORTED_LOCALES } from '@castleroyale/localization';
import { MIN_TOUCH_TARGET, palette, type ThemeName } from '@castleroyale/tooling/design-tokens';

import { CitySlot, CitySlotArt } from '../src/features/city/components/CitySlot';
import { CityScene } from '../src/features/city/components/CityScene';
import { LOT, type CityPlot } from '../src/features/city/rendering/grid';
import { useCitySelectionStore } from '../src/features/city/state/citySelectionStore';
import {
  idleHintFor,
  isUpgradeInvited,
  needsUpgradeNotice,
  type UpgradeState,
} from '../src/features/city/upgradeState';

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

/** A plot on its own, with the picture as wide as its cell or a little smaller. */
function plotOf(size: number, picture = size): CityPlot {
  const base = picture * LOT.base;
  return {
    x: size / 2,
    base,
    picture: { left: (size - picture) / 2, top: 0, width: picture, height: picture },
    plateX: size / 2,
    plateTop: base - picture * 0.12,
    arrowSide: 'right',
    areas: [{ left: 0, top: 0, width: size, height: base }],
  };
}

/** What a finger meets on a plot: the button itself lets touches through. */
const touchable = (plot: ReturnType<ReturnType<typeof render>['getByRole']>) =>
  within(plot).getAllByTestId('city-slot-area')[0]!;

/**
 * `fireEvent.press` skips a `box-none` view even for a touch on what is inside it, so the
 * press comes as the click a screen reader and a keyboard send.
 */
const press = (plot: Parameters<typeof fireEvent>[0]) => fireEvent(plot, 'click', {});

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
    expect(sceneSource.match(/city_ground_3d\.jpg/g)).toHaveLength(1);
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
      // The box crosses its neighbours': only the areas in it are touched.
      expect(button.props['pointerEvents']).toBe('box-none');
      const areas = within(button).getAllByTestId('city-slot-area');
      const { width } = StyleSheet.flatten(areas[0]!.props['style']) as Record<string, number>;
      const { height } = StyleSheet.flatten(button.props['style']) as Record<string, number>;
      expect(width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      for (const area of areas) expect(area.props['collapsable']).toBe(false);
    }
  });

  describe('layout', () => {
    afterEach(() => {
      mockWindow = PHONE;
    });

    function sceneIn(width: number, height: number, city = buildCity()) {
      const view = render(
        <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
      );
      fireEvent(view.getByTestId('city-scroll'), 'layout', {
        nativeEvent: { layout: { width, height, x: 0, y: 0 } },
      });
      return view;
    }
    const styleOf = (node: { props: Record<string, unknown> }) =>
      StyleSheet.flatten(node.props['style'] as object) as Record<string, number>;
    const sceneHeight = (view: ReturnType<typeof render>) =>
      styleOf(view.getByLabelText('city.scene_accessibility'))['height'];

    it('draws no plot until the scrolling area is measured', () => {
      for (const [width, height] of [
        [0, 0],
        [360, 0],
        [0, 580],
      ] as const) {
        const view = sceneIn(width, height);
        expect(within(view.getByTestId('city-scroll')).queryAllByRole('button')).toHaveLength(0);
        expect(view.queryByTestId('city-art')).toBeNull();
        view.unmount();
      }
    });

    // The scrolling area of each screen, with and without the notice.
    it.each([
      [360, 581, PHONE, 1.05],
      [360, 526, PHONE, 1.05],
      [412, 697, PHONE, 1.05],
      [820, 964, TABLET, 0.9],
      [820, 909, TABLET, 0.84],
    ])('shows the five rows and the whole wall in %d x %d', (width, height, window, share) => {
      mockWindow = window;
      const view = sceneIn(width, height);
      expect(sceneHeight(view)).toBe(height);
      const wall = styleOf(view.getByTestId('city-wall'));
      expect(wall['top']! + wall['height']!).toBeCloseTo(height);
      const pictures = view.getAllByTestId('city-slot-picture').map(styleOf);
      expect(pictures).toHaveLength(18);
      expect(pictures[0]!['width']).toBeGreaterThanOrEqual(Math.floor((width / 4) * share));
      for (const { top, height: side } of pictures) {
        expect(top! + side! * LOT.base).toBeLessThanOrEqual(wall['top']!);
      }
    });

    it('scrolls to the wall when the city outgrows the screen', () => {
      const city = buildCity();
      const empty = city.slots.at(-1)!;
      city.slots = [
        ...city.slots,
        ...Array.from({ length: 42 }, (_, index) => ({ ...empty, slot: `plot_${index + 19}` })),
      ];
      const view = sceneIn(360, 581, city);
      expect(sceneHeight(view)).toBeGreaterThan(581);
      const wall = styleOf(view.getByTestId('city-wall'));
      expect(wall['top']! + wall['height']!).toBeCloseTo(sceneHeight(view)!);
      expect(styleOf(view.getAllByTestId('city-slot-picture')[0]!)['width']).toBe(95);
    });

    it('ends with the wall, with nothing past it to scroll to', () => {
      const ground = sceneIn(820, 966).getByLabelText('city.scene_accessibility');
      expect(StyleSheet.flatten(ground.props['style']).overflow).toBe('hidden');
    });

    it('draws the scenery and every building under all the plates, out of touch and of the screen reader', () => {
      const view = sceneIn(412, 697);
      const art = view.getByTestId('city-art');
      expect(art.props['aria-hidden']).toBe(true);
      expect(art.props['importantForAccessibility']).toBe('no-hide-descendants');
      expect(art.props['pointerEvents']).toBe('none');
      const layers = view
        .getAllByTestId(
          /^city-(ground|street|gate-road|plaza|wall|edge|slot-art|grove|slot-caption)$/,
        )
        .map((node) => String(node.props['testID']));
      expect(layers.filter((id, index) => id !== layers[index - 1])).toEqual([
        'city-ground',
        'city-street',
        'city-gate-road',
        'city-plaza',
        'city-wall',
        'city-edge',
        'city-slot-art',
        'city-slot-caption',
      ]);
      expect(within(art).queryAllByTestId('city-slot-caption')).toHaveLength(0);
      // From the back to the front.
      const bases = view
        .getAllByTestId('city-slot-picture')
        .map(styleOf)
        .map(({ top, height }) => Math.round(top! + height! * LOT.base));
      expect(bases).toEqual([...bases].sort((a, b) => a - b));
    });

    it('moves its pictures without mounting them again when a notice takes height', () => {
      const city = buildCity();
      city.slots = city.slots.slice(0, 16);
      const view = sceneIn(360, 581, city);
      const pieces = () => view.getAllByTestId(/^city-(street|edge|grove|gate-road|plaza|wall|slot-art)$/);
      const tops = () => view.getAllByTestId('city-street').map((street) => styleOf(street)['top']);
      const [before, topsBefore] = [pieces(), tops()];
      fireEvent(view.getByTestId('city-scroll'), 'layout', {
        nativeEvent: { layout: { width: 360, height: 526, x: 0, y: 0 } },
      });
      const after = pieces();
      expect(tops()).not.toEqual(topsBefore);
      expect(after).toHaveLength(before.length);
      // A picture mounted again is another instance.
      expect(after.filter((piece, index) => piece !== before[index])).toHaveLength(0);
    });

    it('plants trees in the cells the last row has over', () => {
      expect(sceneIn(360, 581).queryAllByTestId('city-grove')).toHaveLength(0);
      const city = buildCity();
      city.slots = city.slots.slice(0, 16);
      expect(sceneIn(360, 581, city).getAllByTestId('city-grove')).toHaveLength(2);
    });

    it('reads the plots as they stand, with the palace in the middle of the second row', () => {
      const view = sceneIn(360, 581);
      const buttons = within(view.getByTestId('city-scroll')).getAllByRole('button');
      expect(buttons[5]!.props['accessibilityLabel']).toContain('buildings.palace');
      expect(buttons[1]!.props['accessibilityLabel']).toContain('buildings.farm');
      const palace = styleOf(view.getAllByTestId('city-slot-picture')[5]!);
      expect(palace['left']! + palace['width']! / 2).toBeCloseTo(180);
      expect(palace['width']).toBe(95 * 1.25);
      // Only its place on the screen changes: the plot keeps its number.
      press(buttons[5]!);
      expect(useCitySelectionStore.getState().selectedSlot).toBe('plot_01');
      const kerb = within(view.getAllByTestId('city-slot-picture')[5]!);
      expect(kerb.getAllByTestId('city-slot-selection')).toHaveLength(2);
      expect(view.getAllByTestId('city-slot-selection')).toHaveLength(2);
    });

    it('answers in the picture while a finger is on the plot', () => {
      const view = sceneIn(360, 581);
      const farm = touchable(within(view.getByTestId('city-scroll')).getAllByRole('button')[1]!);
      const opacity = () => styleOf(view.getAllByTestId('city-slot-picture')[1]!)['opacity'];
      expect(opacity()).toBe(1);
      fireEvent(farm, 'pressIn');
      expect(opacity()).toBe(0.75);
      fireEvent(farm, 'pressOut');
      expect(opacity()).toBe(1);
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
    press(getAllByRole('button')[emptyPlotIndex]!);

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
    city.server_time = new Date(now).toISOString();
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
    expect(within(pips[0]!).getByText('50%')).toBeTruthy();
    expect(pips[0]!.props['accessibilityValue']).toEqual({ text: '50%' });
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
      const { progression } = CATALOGUES[locale];
      expect(progression.closest).toContain('{name}');
      expect(progression.missing_one.trim()).toBeTruthy();
      expect(progression.missing.trim()).toBeTruthy();
      for (const hint of [
        city.queue_idle_ready,
        city.queue_idle_cannot_afford,
        city.queue_idle_max_level,
        city.queue_idle_no_buildings,
      ]) {
        expect(hint.trim()).toBeTruthy();
        // Two lines at most on a 360pt row, which is what a pip's height holds.
        expect(hint.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it('opens the sheet with building details and the upgrade CTA when an occupied plot is pressed', () => {
    const city = buildCity();
    const { getByLabelText, getByText } = render(
      <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
    );

    const sceneFrame = getByLabelText('city.scene_accessibility');
    fireEvent(sceneFrame, 'layout', {
      nativeEvent: { layout: { width: 390, height: 600, x: 0, y: 0 } },
    });

    press(getByLabelText(/^city\.slot_accessible_.*"buildings\.palace"/));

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

  it('puts a scaffold on the buildings the server has under construction, and only on them', () => {
    const now = Date.now();
    const city = buildCity();
    city.server_time = new Date(now).toISOString();
    const scene = (constructions: CityData['constructions']) => (
      <CityScene
        city={{ ...city, constructions }}
        receivedAt={now}
        isRefreshing={false}
        onRefresh={jest.fn()}
      />
    );
    const view = render(scene([]));
    fireEvent(view.getByTestId('city-scroll'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 581, x: 0, y: 0 } },
    });
    expect(view.queryAllByTestId(/^scaffold-/)).toHaveLength(0);

    // Its time is up, but the server has not said so yet.
    view.rerender(
      scene([
        {
          id: 'construction-farm',
          building_code: 'farm',
          from_level: 1,
          target_level: 2,
          started_at: new Date(now - 60_000).toISOString(),
          finishes_at: new Date(now - 1_000).toISOString(),
        },
      ]),
    );
    expect(view.getAllByTestId(/^scaffold-/)).toHaveLength(2);
    const farm = within(view.getAllByTestId('city-slot-picture')[1]!);
    // Around the building, in its own square.
    const pieces = farm.getAllByTestId(/^(scaffold-.*|city-slot-art)$/);
    expect(pieces.map((piece) => piece.props['testID'])).toEqual([
      'scaffold-back',
      'city-slot-art',
      'scaffold-front',
    ]);
    const [back, art, front] = pieces.map((piece) => StyleSheet.flatten(piece.props['style']));
    for (const piece of [back, front]) {
      expect(piece).toEqual({ ...art, position: 'absolute', top: 0, left: 0 });
    }
    // Said by the plot's own button too.
    expect(
      view.getByLabelText('city.slot_accessible_building {"building":"buildings.farm","level":1}'),
    ).toBeTruthy();

    view.rerender(scene([]));
    expect(view.queryAllByTestId(/^scaffold-/)).toHaveLength(0);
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
    const text = hint.getByText(/^(city\.queue_idle_|progression\.closest )/).props['children'];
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
    expect(hintOf(broke)).toEqual([
      'progression.closest {"name":"buildings.farm"}',
      false,
    ]);
    expect(hintOf(finished)).toEqual(['city.queue_idle_max_level', false]);
    const bare = newCity((next) => {
      for (const slot of next.slots) slot.building = null;
    });
    expect(hintOf(bare)).toEqual(['city.queue_idle_no_buildings', false]);
  });

  it('names the closest upgrade, with the number its sheet gives', () => {
    const city = newCity((next) => {
      next.resources.current.wood = 0;
      const warehouse = next.slots.find(({ building }) => building?.code === 'warehouse')!;
      warehouse.building!.next_level_cost = { ...COST, wood: 1 };
    });
    const view = open(city);
    const band = view.getByTestId('city-queue-hint');
    expect(band.props['accessibilityLabel']).toBe(
      'progression.closest {"name":"buildings.warehouse"} progression.missing_one: resources.wood 1',
    );
    const { slot } = city.slots.find(({ building }) => building?.code === 'warehouse')!;
    expect(band.props['accessibilityRole']).toBe('button');
    expect(StyleSheet.flatten(band.props['style']).minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(within(band).getByTestId('icon-chevron-right')).toBeTruthy();

    fireEvent.press(band);
    expect(useCitySelectionStore.getState().selectedSlot).toBe(slot);
    expect(view.getByText('resources.wood 1')).toBeTruthy();
    act(() => useCitySelectionStore.setState({ selectedSlot: null }));
  });

  it('is no button when it names no upgrade', () => {
    const finished = newCity((next) => {
      for (const { building } of next.slots) if (building) building.level = building.max_level;
    });
    for (const city of [newCity(), finished]) {
      const view = open(city);
      const queue = within(view.getByTestId('city-queue'));
      expect(queue.queryByRole('button')).toBeNull();
      expect(queue.queryByTestId('icon-chevron-right')).toBeNull();
      view.unmount();
    }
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

describe('who says that upgrading takes a connection', () => {
  const states = (...list: UpgradeState[]) => list;

  it.each([
    ['nothing in the queue and something to order', states('ready', 'max_level'), 0, false],
    ['work in the queue and something to order', states('under_construction', 'ready'), 1, true],
    ['work in the queue and nothing paid for', states('under_construction', 'cannot_afford'), 1, false],
    ['a full queue', states('under_construction', 'queue_full'), 4, false],
    ['nothing in the queue and nothing paid for', states('cannot_afford', 'max_level'), 0, false],
    ['everything at its last level', states('max_level'), 0, false],
    ['the last upgrade under way', states('under_construction', 'max_level'), 1, false],
    ['no building', states(), 0, false],
  ])('with %s', (_case, list, active, expected) => {
    expect(needsUpgradeNotice(list, active)).toBe(expected);
    // Never both.
    expect(expected && isUpgradeInvited(idleHintFor(list), active)).toBe(false);
  });

  it('tells the notice from the city on screen', () => {
    const notice = jest.fn(() => null);
    const city = buildCity();
    const scene = () => (
      <CityScene
        city={{ ...city }}
        receivedAt={Date.now()}
        notice={notice}
        isRefreshing={false}
        onRefresh={jest.fn()}
      />
    );
    const view = render(scene());
    expect(notice).toHaveBeenLastCalledWith(false);
    city.constructions = [
      {
        building_code: 'farm',
        started_at: city.server_time,
        finishes_at: new Date(Date.now() + 60_000).toISOString(),
      },
    ] as unknown as CityData['constructions'];
    view.rerender(scene());
    expect(notice).toHaveBeenLastCalledWith(true);
  });
});

describe('CitySlot selection', () => {
  afterEach(() => {
    mockScheme = 'dark';
  });

  /** `city_ground_3d.jpg` at 256x256: 95% of it is at or below this luminance. */
  const LIGHTEST_GROUND = '#787878';
  const city = buildCity();
  const occupied = city.slots.find((slot) => slot.building !== null)!;
  const empty = city.slots.find((slot) => slot.building === null)!;

  function draw(slot: CityData['slots'][number], isSelected: boolean, size = 96) {
    const view = render(
      <>
        <CitySlotArt slot={slot} plot={plotOf(size)} isSelected={isSelected} />
        <CitySlot
          slot={slot}
          plot={plotOf(size)}
          size={size}
          isBuilding={false}
          constructionFinishTimestamp={null}
          isSelected={isSelected}
          onPress={jest.fn()}
        />
      </>,
    );
    const strokes = view
      .queryAllByTestId('city-slot-selection')
      .map(
        (node) =>
          StyleSheet.flatten(node.props['style']) as {
            width: number;
            top: number;
            borderColor: string;
          },
      );
    return { view, strokes };
  }

  /** The caption's ink and the plate it is written on. */
  function captionColors(view: ReturnType<typeof render>) {
    const ink = StyleSheet.flatten(view.getByTestId('city-slot-name').props['style'])
      .color as string;
    const plate = StyleSheet.flatten(view.getByTestId('city-slot-plate').props['style'])
      .backgroundColor as string;
    return { ink, plate };
  }

  const cases = (['light', 'dark'] as const).flatMap((scheme) => [
    { scheme, name: 'occupied', slot: occupied },
    { scheme, name: 'empty', slot: empty },
  ]);

  it.each(cases)(
    'outlines the lot of a selected $name plot in two strokes in the $scheme theme',
    ({ scheme, slot }) => {
      mockScheme = scheme;
      expect(draw(slot, false).strokes).toHaveLength(0);
      const { view, strokes } = draw(slot, true);
      const [outer, inner] = strokes as [(typeof strokes)[0], (typeof strokes)[0]];

      expect(contrast(outer.borderColor, LIGHTEST_GROUND)).toBeGreaterThanOrEqual(3);
      expect(contrast(inner.borderColor, outer.borderColor)).toBeGreaterThanOrEqual(3);
      // Both reach past the lot, one past the other.
      expect(outer.width).toBeGreaterThan(inner.width);
      expect(inner.width / Math.SQRT2).toBeGreaterThan(96 * LOT.halfWidth);
      // On the lot's own centre, and under the picture.
      for (const { top, width } of strokes) expect(top + width / 2).toBeCloseTo(96 * LOT.middle);
      expect(
        view.getAllByTestId(/^city-slot-(selection|art)$/).map((node) => node.props['testID']),
      ).toEqual(['city-slot-selection', 'city-slot-selection', 'city-slot-art']);
    },
  );

  it.each(['light', 'dark'] as const)(
    'keeps the caption at AA in the %s theme and flips its plate when selected',
    (scheme) => {
      mockScheme = scheme;
      const rest = captionColors(draw(occupied, false).view);
      const selected = captionColors(draw(occupied, true).view);

      expect(contrast(rest.ink, rest.plate)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(selected.ink, selected.plate)).toBeGreaterThanOrEqual(4.5);
      // Lightness, not hue, tells the two plates apart.
      expect(contrast(rest.plate, selected.plate)).toBeGreaterThanOrEqual(3);
    },
  );

  it('frames the selected plate in the light theme, off the ground and off the plate', () => {
    const framesOf = (scheme: 'light' | 'dark', isSelected: boolean) => {
      mockScheme = scheme;
      const { view } = draw(occupied, isSelected);
      const frames = view
        .queryAllByTestId('city-slot-frame')
        .map((node) => StyleSheet.flatten(node.props['style']) as { borderColor: string });
      const { plate } = captionColors(view);
      view.unmount();
      return { frames, plate };
    };
    expect(framesOf('light', false).frames).toHaveLength(0);
    expect(framesOf('dark', true).frames).toHaveLength(0);
    const { frames, plate } = framesOf('light', true);
    expect(frames.length).toBeGreaterThan(0);
    for (const { borderColor } of frames) {
      expect(contrast(borderColor, LIGHTEST_GROUND)).toBeGreaterThanOrEqual(3);
      expect(contrast(borderColor, plate)).toBeGreaterThanOrEqual(3);
    }
  });

  // Plot sizes on 320, 360 and 820pt screens, with the picture whole or a little smaller.
  it.each([
    [80, 71],
    [90, 90],
    [205, 200],
  ])('draws a square, whole picture on a %ipt plot, and holds still when selected', (size, side) => {
    const plot = plotOf(size, side);
    const place = (isSelected: boolean) => {
      const view = render(<CitySlotArt slot={occupied} plot={plot} isSelected={isSelected} />);
      const art = view.getByTestId('city-slot-art');
      expect(art.props['resizeMode']).toBe('contain');
      expect(StyleSheet.flatten(art.props['style'])).toEqual({ width: side, height: side });
      const box = StyleSheet.flatten(view.getByTestId('city-slot-picture').props['style']);
      view.unmount();
      return box;
    };
    expect(place(false)).toEqual({ position: 'absolute', opacity: 1, ...plot.picture });
    expect(place(true)).toEqual(place(false));
  });

  it('keeps the button around everything that answers to a touch', () => {
    const plot = {
      ...plotOf(90),
      areas: [
        { left: -5, top: 30, width: 100, height: 70 },
        { left: 20, top: 4, width: 50, height: 26 },
      ],
    };
    const view = render(
      <CitySlot
        slot={occupied}
        plot={plot}
        size={90}
        isBuilding={false}
        constructionFinishTimestamp={null}
        onPress={jest.fn()}
      />,
    );
    expect(StyleSheet.flatten(view.getByRole('button').props['style'])).toMatchObject({
      left: -5,
      top: 4,
      width: 100,
      height: 96,
    });
    const areas = view
      .getAllByTestId('city-slot-area')
      .map((area) => StyleSheet.flatten(area.props['style']));
    expect(areas).toEqual([
      { position: 'absolute', left: 0, top: 26, width: 100, height: 70 },
      { position: 'absolute', left: 25, top: 0, width: 50, height: 26 },
    ]);
  });

  /** The plot with a timer or an arrow. */
  function drawAction(
    kind: 'timer' | 'upgrade',
    { size = 96, isSelected = false }: { size?: number; isSelected?: boolean } = {},
  ) {
    const view = render(
      <CitySlot
        slot={occupied}
        plot={plotOf(size)}
        size={size}
        isBuilding={kind === 'timer'}
        canUpgrade={kind === 'upgrade'}
        constructionFinishTimestamp={kind === 'timer' ? Date.now() + 60_000 : null}
        isSelected={isSelected}
        onPress={jest.fn()}
      />,
    );
    const plate = StyleSheet.flatten(view.getByTestId(`city-slot-${kind}`).props['style']);
    return { view, plate };
  }

  it.each([false, true])(
    'keeps the arrow at the side of the lot and the timer in the plate (selected: %s)',
    (isSelected) => {
      const upgrade = drawAction('upgrade', { isSelected });
      // Above the plate whatever its height, so it never covers the name.
      expect(
        within(upgrade.view.getByTestId('city-slot-plate')).queryByTestId('city-slot-upgrade'),
      ).toBeNull();
      expect(upgrade.plate).toMatchObject({ position: 'absolute', right: 4, bottom: '100%' });
      expect(upgrade.view.queryByTestId('city-slot-timer')).toBeNull();
      upgrade.view.unmount();

      const timer = drawAction('timer', { isSelected });
      const caption = timer.view.getByTestId('city-slot-plate');
      expect(within(caption).getByTestId('city-slot-timer')).toBeTruthy();
      expect(StyleSheet.flatten(caption.props['style']).flexDirection).toBe('column');
      expect(timer.view.queryByTestId('city-slot-upgrade')).toBeNull();
    },
  );

  it('keeps the arrow at the corner of the lot when the plate stands aside from the tower', () => {
    const plot = { ...plotOf(90), plateX: 35, arrowSide: 'left' as const };
    const { getByTestId } = render(
      <CitySlot
        slot={occupied}
        plot={plot}
        size={90}
        isBuilding={false}
        canUpgrade
        constructionFinishTimestamp={null}
        onPress={jest.fn()}
      />,
    );
    const caption = StyleSheet.flatten(getByTestId('city-slot-caption').props['style']);
    const arrow = StyleSheet.flatten(getByTestId('city-slot-upgrade').props['style']);
    expect(caption.left).toBe(-10);
    expect(Number(caption.left) + Number(arrow.left)).toBe(4);
  });

  it.each([
    ['light', false],
    ['light', true],
    ['dark', false],
    ['dark', true],
  ] as const)('writes the timer on the one plate at AA in the %s theme (selected: %s)', (scheme, isSelected) => {
    mockScheme = scheme;
    const { view, plate } = drawAction('timer', { isSelected });
    expect(plate.backgroundColor).toBeUndefined();
    const { backgroundColor } = StyleSheet.flatten(
      view.getByTestId('city-slot-plate').props['style'],
    );
    const { color } = StyleSheet.flatten(view.getByText(/^\d\d:\d\d:\d\d$/).props['style']);
    const level = StyleSheet.flatten(view.getByTestId('city-slot-level').props['style']);
    expect(color === level.color).toBe(isSelected);
    expect(contrast(color as string, backgroundColor as string)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([80, 90, 103])('leaves ground between the plates of neighbours on %ipt plots', (size) => {
    const { view } = drawAction('timer', { size });
    fireEvent(view.getByTestId('city-slot-timer'), 'layout', {
      nativeEvent: { layout: { width: 85, height: 20, x: 0, y: 0 } },
    });
    const { maxWidth, minWidth } = StyleSheet.flatten(
      view.getByTestId('city-slot-plate').props['style'],
    );
    expect(maxWidth).toBe(size - 4);
    expect(minWidth).toBeLessThanOrEqual(size - 4);
  });

  it('puts the timer beside the name on a tablet', () => {
    mockWindow = TABLET;
    try {
      const { view } = drawAction('timer', { size: 260 });
      expect(
        StyleSheet.flatten(view.getByTestId('city-slot-plate').props['style']).flexDirection,
      ).toBe('row');
    } finally {
      mockWindow = PHONE;
    }
  });

  it.each([
    [80, false],
    [80, true],
    [90, false],
    [90, true],
  ])('keeps the timer inside a %ipt plot (selected: %s)', (size, isSelected) => {
    const { view } = drawAction('timer', { size, isSelected });
    // Less the ground between two plates, and the plate's padding.
    const room = size - 4 - 8;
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

  it.each([60, 96])('leaves an empty plot of %ipt to its lot', (size) => {
    const { view } = draw(empty, false, size);

    // No word, no plate, no offer to build and no frame: only the picture.
    expect(view.queryByTestId('city-slot-caption')).toBeNull();
    expect(view.queryByTestId('city-slot-upgrade')).toBeNull();
    expect(view.queryAllByText(/./)).toHaveLength(0);
    expect(StyleSheet.flatten(view.getByTestId('city-slot-art').props['style'])).toMatchObject({
      width: size,
      height: size,
    });
    expect(StyleSheet.flatten(view.getByRole('button').props['style']).borderWidth).toBeUndefined();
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
      'takes the arrow away, and the offer with it, without moving the plate in the %s theme',
      (scheme) => {
        mockScheme = scheme;
        const { view } = drawAction('upgrade', { size: 90 });
        const styles = () =>
          ['city-slot-caption', 'city-slot-plate'].map((id) =>
            StyleSheet.flatten(view.getByTestId(id).props['style']),
          );
        const before = styles();
        // Out of the flow, so it takes no room with it.
        expect(StyleSheet.flatten(view.getByTestId('city-slot-upgrade').props['style']).position).toBe(
          'absolute',
        );

        report(false);

        expect(view.queryByTestId('city-slot-upgrade')).toBeNull();
        expect(view.queryByTestId(/^icon-arrow-up/)).toBeNull();
        expect(styles()).toEqual(before);
        expect(
          view.getByLabelText(
            'city.slot_accessible_occupied {"building":"buildings.palace","level":1}',
          ),
        ).toBeTruthy();

        report(true);

        expect(view.getByTestId('icon-arrow-up-bold')).toBeTruthy();
        expect(view.getByLabelText(/^city\.slot_accessible_upgradable/)).toBeTruthy();
      },
    );

    it('says in the idle queue that upgrading needs a connection, at the same height', () => {
      const view = render(
        <CityScene city={city} receivedAt={Date.now()} isRefreshing={false} onRefresh={jest.fn()} />,
      );
      const hint = within(view.getByTestId('city-queue-hint'));
      const shape = () => StyleSheet.flatten(view.getByTestId('city-queue-hint').props['style']);
      const online = shape();
      expect(hint.getByTestId('icon-arrow-up-bold')).toBeTruthy();

      report(false);

      expect(hint.getByText('building.upgrade_offline')).toBeTruthy();
      expect(hint.queryByText('city.queue_idle_ready')).toBeNull();
      expect(hint.getByTestId('icon-cloud-off-outline')).toBeTruthy();
      expect(hint.queryByTestId(/^icon-arrow-up/)).toBeNull();
      expect(shape()).toEqual(online);
    });
  });
});

describe('City text size', () => {
  afterEach(() => {
    mockWindow = PHONE;
    mockNames = null;
  });

  function sizes(window: typeof PHONE) {
    mockWindow = window;
    mockNames = CATALOGUES['pt-BR'] as unknown as typeof mockNames;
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
      building: fontSize(scene.getByText('Fazenda 1')),
      level: fontSize(scene.getAllByText('1')[0]!),
      timer: fontSize(scene.getByText(/^00:0[01]:\d\d$/)),
      queueTitle: fontSize(queue.getByText('city.queue_title')),
      queueSlots: fontSize(queue.getByText(/^city\.queue_slots/)),
      queueName: fontSize(queue.getByText('Fazenda')),
      pip: StyleSheet.flatten(queue.getByRole('button').props['style']).minHeight,
    };
  }

  it('goes up on a tablet', () => {
    expect(sizes(TABLET)).toEqual({
      city: 18,
      territory: 16,
      building: 18,
      level: 18,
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

  const occupiedBy = ({ code, name_key }: { code: string; name_key: string }) => ({
    ...template,
    building: { ...template.building!, code, name_key },
  });

  it('covers the whole building catalogue', () => {
    expect(buildings).toHaveLength(18);
  });

  /** The caption written on a plot of this size, in this language. */
  function captionOf(
    building: { code: string; name_key: string },
    locale: string,
    size: number,
    { isShort = false, isBuilding = false } = {},
  ) {
    mockNames = CATALOGUES[locale as keyof typeof CATALOGUES] as unknown as typeof mockNames;
    const view = render(
      <CitySlot
        slot={occupiedBy(building)}
        plot={plotOf(size)}
        size={size}
        usesShortName={isShort}
        isBuilding={isBuilding}
        constructionFinishTimestamp={isBuilding ? Date.now() + 60_000 : null}
        onPress={jest.fn()}
      />,
    );
    const full = mockNames!['buildings']![building.code]!;
    const short = mockNames!['building_captions']![building.code];
    const text = view.getByTestId('city-slot-name');
    // The full name is what a screen reader says at every size.
    expect(view.getByRole('button').props['accessibilityLabel']).toContain(full);
    const { numberOfLines, minimumFontScale } = text.props as {
      numberOfLines: number;
      minimumFontScale: number;
    };
    const written = [full, short].find(
      (name) => name && (view.queryByText(new RegExp(`^${name.replaceAll(' ', '\\s')} 1$`)) ?? view.queryByText(name)) !== null,
    );
    const isLevelApart = view.queryByTestId('city-slot-level-tab') !== null;
    // Never alone on a line of the name.
    expect(view.queryByText(/\n1$/)).toBeNull();
    const { fontSize } = StyleSheet.flatten(text.props['style']) as { fontSize: number };
    // Once, wherever it is written.
    expect(view.getAllByTestId('city-slot-level')).toHaveLength(1);
    view.unmount();
    return { full, short, written, numberOfLines, minimumFontScale, fontSize, isLevelApart };
  }

  // Plots are a quarter of the screen: 320, 360, 412, 600 and 820pt wide.
  it.each(SUPPORTED_LOCALES)('writes every name whole, with its level, in two lines at most in %s', (locale) => {
    for (const building of buildings) {
      for (const [size, window] of [
        [80, PHONE],
        [90, PHONE],
        [103, PHONE],
        [150, TABLET],
        [205, TABLET],
      ] as const) {
        mockWindow = window;
        const { full, short, written, numberOfLines, fontSize, isLevelApart } = captionOf(
          building,
          locale,
          size,
        );
        // The two longest words leave no room for the level on the narrowest phone.
        const isShortened =
          locale === 'en' && size === 80 && ['marketplace', 'watchtower'].includes(building.code);
        expect(written).toBe(isShortened ? short : full);
        expect(numberOfLines).toBe(2);
        expect(fontSize).toBeGreaterThanOrEqual(11 - 1e-6);
        expect(isLevelApart).toBe(false);
      }
    }
  });

  it.each(SUPPORTED_LOCALES)('uses the short name where the scene has no second line in %s', (locale) => {
    for (const building of buildings) {
      const { full, short, written } = captionOf(building, locale, 80, { isShort: true });
      // The catalogue has a short name for each one that needs it, but "Lumber mill".
      expect(written).toBe(short ?? full);
    }
  });

  it('puts the level above the name only when the short one has no room for it either', () => {
    const marketplace = buildings.find(({ code }) => code === 'marketplace')!;
    expect(captionOf(marketplace, 'en', 80, { isBuilding: true })).toMatchObject({
      written: 'Market',
      isLevelApart: false,
    });
    expect(captionOf(marketplace, 'en', 90)).toMatchObject({ written: 'Marketplace' });
    // Narrower than any phone.
    expect(captionOf(marketplace, 'en', 56)).toMatchObject({ written: 'Market', isLevelApart: true });
  });

  it('shrinks no letter under 11pt on the screen, enlarged or not', () => {
    for (const fontScale of [1, 1.5, 2]) {
      mockWindow = { ...PHONE, fontScale };
      for (const building of buildings) {
        const { fontSize, minimumFontScale } = captionOf(building, 'pt-BR', 80);
        expect(fontSize * fontScale).toBeGreaterThanOrEqual(11 - 1e-6);
        expect(fontSize * fontScale * minimumFontScale).toBeGreaterThanOrEqual(11 - 1e-6);
      }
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

describe('the screen reader around the sheet of a plot', () => {
  const FARM = 'city.slot_accessible_occupied {"building":"buildings.farm","level":1}';
  const FARM_WORK = 'city.slot_accessible_building {"building":"buildings.farm","level":1}';
  const PIP = 'city.queue_slot_accessible {"building":"buildings.farm"}';
  const focus: jest.SpyInstance = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');

  const scene = (isBuilding: boolean) => {
    const city = buildCity();
    const now = Date.now();
    if (isBuilding) {
      city.constructions = [
        {
          building_code: 'farm',
          target_level: 2,
          started_at: new Date(now - 10_000).toISOString(),
          finishes_at: new Date(now + 500).toISOString(),
        },
      ] as unknown as CityData['constructions'];
    }
    // No upgrade on offer, so the label of a plot is the same in both.
    city.resources.current = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
    for (const { building } of city.slots) if (building) building.next_level_cost.food = 1;
    return <CityScene city={city} receivedAt={now} isRefreshing={false} onRefresh={jest.fn()} />;
  };
  async function open(isBuilding = false, isReaderOn = true) {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(isReaderOn);
    const view = render(scene(isBuilding));
    await act(async () => {});
    fireEvent(view.getByTestId('city-scroll'), 'layout', {
      nativeEvent: { layout: { width: 360, height: 640, x: 0, y: 0 } },
    });
    return view;
  }
  type Open = Awaited<ReturnType<typeof open>>;
  const rise = (view: Open) => fireEvent(view.getByTestId('gorhom-bottom-sheet'), 'change', 0);
  const close = (view: Open) => fireEvent.press(view.getByLabelText('common.close'));
  const focused = () =>
    focus.mock.calls.map(([{ props }]) => props.accessibilityLabel ?? props.accessibilityRole);

  beforeEach(() => {
    focus.mockClear();
    act(() => useCitySelectionStore.setState({ selectedSlot: null }));
  });

  it('goes to the title, again for another plot, and back to the plot that was open', async () => {
    const view = await open();
    press(view.getAllByLabelText('city.slot_accessible_empty')[0]!);
    expect(focused()).toEqual([]);
    rise(view);
    press(view.getByLabelText(FARM));
    expect(focused()).toEqual(['header', 'header']);
    close(view);
    expect(focused()).toEqual(['header', 'header', FARM]);
  });

  it('goes back to the queue, or to the plot once the work has left it', async () => {
    const view = await open(true);
    fireEvent.press(view.getByLabelText(PIP));
    close(view);
    expect(focused()).toEqual([PIP]);

    fireEvent.press(view.getByLabelText(PIP));
    view.rerender(scene(false));
    close(view);
    expect(focused()).toEqual([PIP, FARM]);
    expect(view.queryByLabelText(FARM_WORK)).toBeNull();
  });

  it('is left alone while it is off', async () => {
    const view = await open(false, false);
    press(view.getByLabelText(FARM));
    rise(view);
    close(view);
    expect(focused()).toEqual([]);
  });
});
