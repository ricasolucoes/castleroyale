import React from 'react';
import { StyleSheet } from 'react-native';
import { act, configure, fireEvent, render } from '@testing-library/react-native';
import type {
  ActiveResearch,
  CitySlot,
  Technology,
  TechnologyTreeData,
} from '@castleroyale/contracts';

import TechnologyTreeScreen from '../app/technology';
import { CitySlotDetailSheet } from '../src/features/city/components/CitySlotDetailSheet';
import { CATEGORY_ORDER } from '../src/features/technology/components/CategoryJumpStrip';
import { technologyCardWidth } from '../src/features/technology/components/TechnologyCategorySection';
import { useTechnologySelectionStore } from '../src/features/technology/state/technologySelectionStore';

// Same mock artifact as city-scene.test.tsx and building-upgrade.test.tsx: the
// stand-in BottomSheet always carries `accessibilityViewIsModal`, so queries
// must opt back into the tree.
configure({ defaultIncludeHiddenElements: true });

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) =>
      params ? `${key} ${JSON.stringify(params)}` : key,
  }),
}));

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

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactNativeMock = require('react-native');
  return {
    MaterialCommunityIcons: (props: { name: string }) => (
      <ReactNativeMock.View testID={`icon-${props.name}`} />
    ),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// `mock`-prefixed per the Jest hoisting rule a factory must respect.
let mockTechnologyQueryState: {
  data: TechnologyTreeData | undefined;
  dataUpdatedAt: number;
  isPending: boolean;
  error: unknown;
  refetch: jest.Mock;
} = {
  data: undefined,
  dataUpdatedAt: 0,
  isPending: true,
  error: null,
  refetch: jest.fn(),
};

jest.mock('../src/features/technology/api/useTechnologyQuery', () => ({
  useTechnologyQuery: () => mockTechnologyQueryState,
}));

jest.mock('../src/features/city/api/useCityQuery', () => ({
  useCityQuery: () => ({
    data: {
      resources: {
        current: { food: 500, wood: 500, stone: 500, iron: 500, gold: 500 },
      },
    },
  }),
}));

jest.mock('../src/features/technology/api/useResearchTechnology', () => ({
  useResearchTechnology: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

jest.mock('../src/features/city/api/useUpgradeBuilding', () => ({
  useUpgradeBuilding: () => ({ mutate: jest.fn(), isPending: false, error: null }),
}));

function buildTechnology(overrides: Partial<Technology> = {}): Technology {
  const code = overrides.code ?? 'agriculture';

  return {
    code,
    name_key: `technologies.${code}`,
    description_key: `technologies.${code}_desc`,
    category: 'economy',
    tier: 0,
    prerequisites: [],
    level: 0,
    max_level: 3,
    state: 'available',
    next_level: {
      cost: { food: 0, wood: 100, stone: 0, iron: 0, gold: 0 },
      research_time_seconds: 30,
      effects: [],
    },
    ...overrides,
  } as unknown as Technology;
}

function buildTreeData(): TechnologyTreeData {
  const now = Date.now();

  const technologies: Technology[] = [
    buildTechnology({
      code: 'economy_tech',
      category: 'economy',
      state: 'locked',
      prerequisites: [{ code: 'gate', level: 1 }],
    }),
    buildTechnology({ code: 'military_tech', category: 'military', state: 'available' }),
    buildTechnology({ code: 'defense_tech', category: 'defense', state: 'in_progress' }),
    buildTechnology({
      code: 'logistics_tech',
      category: 'logistics',
      state: 'completed',
      level: 3,
      max_level: 3,
    }),
    buildTechnology({ code: 'construction_tech', category: 'construction', state: 'available' }),
    buildTechnology({ code: 'exploration_tech', category: 'exploration', state: 'available' }),
    buildTechnology({ code: 'alliance_tech', category: 'alliance', state: 'available' }),
    buildTechnology({ code: 'siege_tech', category: 'siege', state: 'available' }),
  ];

  const research: ActiveResearch = {
    technology_code: 'defense_tech',
    target_level: 1,
    started_at: new Date(now - 5_000).toISOString(),
    finishes_at: new Date(now + 20_000).toISOString(),
  } as unknown as ActiveResearch;

  return {
    technologies,
    research,
    server_time: new Date(now).toISOString(),
  } as unknown as TechnologyTreeData;
}

describe('TechnologyTreeScreen', () => {
  beforeEach(() => {
    useTechnologySelectionStore.setState({ selectedTechnology: null });
    mockTechnologyQueryState = {
      data: buildTreeData(),
      dataUpdatedAt: Date.now(),
      isPending: false,
      error: null,
      refetch: jest.fn(),
    };
  });

  it('renders every category section', () => {
    const { getAllByText } = render(<TechnologyTreeScreen />);

    for (const category of CATEGORY_ORDER) {
      // Once in the jump strip, once as the section header.
      expect(getAllByText(`technology.category_${category}`).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('renders the four node states distinctly', () => {
    const { getAllByTestId, getAllByText } = render(<TechnologyTreeScreen />);

    expect(getAllByTestId('icon-lock-outline')).toHaveLength(1);
    expect(getAllByTestId('icon-progress-clock')).toHaveLength(1);
    expect(getAllByTestId('icon-check-circle')).toHaveLength(1);
    expect(getAllByText(/^\d{2}:\d{2}:\d{2}$/)).toHaveLength(1);
  });

  it('gives every jump chip a 44pt touch target', () => {
    const { getAllByText } = render(<TechnologyTreeScreen />);

    for (const category of CATEGORY_ORDER) {
      // The jump strip renders before the category sections, so the first of
      // the two matches (chip label, then section header label) is the chip.
      const [chipLabel] = getAllByText(`technology.category_${category}`);

      // Walk up from the label to the nearest `accessibilityRole="button"`
      // ancestor — the Pressable itself — and read its resolved style.
      let chip = chipLabel ?? null;
      while (chip && chip.props?.['accessibilityRole'] !== 'button') chip = chip.parent;

      const style = Array.isArray(chip?.props['style'])
        ? Object.assign({}, ...chip!.props['style'].flat(Infinity))
        : chip?.props['style'];
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
    }
  });

  it('keeps the jump strip at its own height', () => {
    const stripStyle = () => {
      const { getAllByText, unmount } = render(<TechnologyTreeScreen />);
      let node = getAllByText('technology.category_economy')[0] ?? null;
      while (node && node.props?.['horizontal'] !== true) node = node.parent;
      const style = StyleSheet.flatten(node?.props['style']);
      unmount();
      return style;
    };

    expect(stripStyle()).toMatchObject({ flexGrow: 0, flexShrink: 0 });
  });

  it('says there is nothing to research, without a strip that leads nowhere', () => {
    mockTechnologyQueryState.data = { ...buildTreeData(), technologies: [], research: null };
    const { getByText, getByTestId, queryByText } = render(<TechnologyTreeScreen />);

    expect(getByText('technology.tree_empty')).toBeTruthy();
    expect(getByText('technology.tree_empty_hint')).toBeTruthy();
    expect(getByTestId('icon-information-outline')).toBeTruthy();
    expect(queryByText('technology.category_economy')).toBeNull();
  });

  it.each([
    { screen: 360, card: 328 },
    { screen: 412, card: 380 },
    { screen: 820, card: 386 },
  ])('fills the measured width with whole names at $screen pt', ({ screen, card }) => {
    const { getByTestId, getByText } = render(<TechnologyTreeScreen />);
    fireEvent(getByTestId('technology-tree'), 'layout', {
      nativeEvent: { layout: { width: screen - 32, height: 600, x: 0, y: 0 } },
    });

    const name = getByText('technologies.economy_tech');
    expect(name.props['numberOfLines']).toBeUndefined();
    expect(getByText('gate').props['numberOfLines']).toBeUndefined();

    let node = name.parent;
    while (node && node.props?.['accessibilityRole'] !== 'button') node = node.parent;
    const style = StyleSheet.flatten(node?.props['style']);
    expect(style.width).toBe(card);
    expect(style.height).toBeUndefined();
  });

  it('shares a lane between its cards and leaves half a card showing when it scrolls', () => {
    expect(technologyCardWidth(328, 2, 144, 8)).toBe(160);

    for (const lane of [328, 380, 386]) {
      const width = technologyCardWidth(lane, 5, 144, 8)!;
      expect(width).toBeGreaterThanOrEqual(144);
      const visible = (lane + 8) / (width + 8);
      expect(visible % 1).toBeGreaterThan(0.4);
      expect(visible % 1).toBeLessThan(0.6);
    }
  });

  it('counts down on the card between reads, and the sheet opens on the same time', () => {
    jest.useFakeTimers();
    try {
      // The server clock runs an hour behind the device.
      const receivedAt = Date.now();
      const serverNow = receivedAt - 3_600_000;
      const data = buildTreeData();
      data.server_time = new Date(serverNow).toISOString();
      data.research!.started_at = new Date(serverNow - 5_000).toISOString();
      data.research!.finishes_at = new Date(serverNow + 20_000).toISOString();
      mockTechnologyQueryState = { ...mockTechnologyQueryState, data, dataUpdatedAt: receivedAt };

      const { getAllByText, getByText, toJSON } = render(<TechnologyTreeScreen />);
      expect(getByText('00:00:20')).toBeTruthy();
      expect(JSON.stringify(toJSON())).toContain('"width":"20%"');

      act(() => {
        jest.advanceTimersByTime(10_000);
      });
      expect(getByText('00:00:10')).toBeTruthy();
      expect(JSON.stringify(toJSON())).toContain('"width":"60%"');

      // Once on the card, once in the sheet.
      fireEvent.press(getByText('technologies.defense_tech'));
      expect(getAllByText('00:00:10')).toHaveLength(2);

      // Another sheet: the time the queue frees up is the same countdown.
      fireEvent.press(getByText('technologies.military_tech'));
      expect(getAllByText('00:00:10')).toHaveLength(2);

      act(() => {
        jest.advanceTimersByTime(5_000);
      });
      expect(getAllByText('00:00:05')).toHaveLength(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('opens the detail sheet for the tapped technology', () => {
    const { getByText } = render(<TechnologyTreeScreen />);

    fireEvent.press(getByText('technologies.military_tech'));

    expect(useTechnologySelectionStore.getState().selectedTechnology).toBe('military_tech');
  });
});

describe('the Academy entry point', () => {
  function buildAcademySlot(): CitySlot {
    return {
      slot: 'plot_06',
      status: 'occupied',
      building: {
        slot: 'plot_06',
        code: 'academy',
        name_key: 'buildings.academy',
        category: 'core',
        level: 1,
        max_level: 5,
        next_level_cost: { food: 0, wood: 100, stone: 0, iron: 0, gold: 0 },
        build_time_seconds: 30,
      },
    } as unknown as CitySlot;
  }

  function buildFarmSlot(): CitySlot {
    return {
      slot: 'plot_02',
      status: 'occupied',
      building: {
        slot: 'plot_02',
        code: 'farm',
        name_key: 'buildings.farm',
        category: 'economy',
        level: 1,
        max_level: 3,
        next_level_cost: { food: 0, wood: 120, stone: 60, iron: 0, gold: 0 },
        build_time_seconds: 20,
      },
    } as unknown as CitySlot;
  }

  const AFFORDABLE = { food: 500, wood: 500, stone: 500, iron: 500, gold: 500 };

  it('offers Open Research only on the Academy', () => {
    const { getByText } = render(
      <CitySlotDetailSheet
        slot={buildAcademySlot()}
        construction={null}
        clockSkewMs={0}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        resources={AFFORDABLE as any}
        activeConstructions={0}
        queueLimit={4}
        open
        onClose={jest.fn()}
        onConstructionFinish={jest.fn()}
      />,
    );

    expect(getByText('city.open_research')).toBeTruthy();
  });

  it('does not offer Open Research on a non-Academy building', () => {
    const { queryByText } = render(
      <CitySlotDetailSheet
        slot={buildFarmSlot()}
        construction={null}
        clockSkewMs={0}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        resources={AFFORDABLE as any}
        activeConstructions={0}
        queueLimit={4}
        open
        onClose={jest.fn()}
        onConstructionFinish={jest.fn()}
      />,
    );

    expect(queryByText('city.open_research')).toBeNull();
  });
});
