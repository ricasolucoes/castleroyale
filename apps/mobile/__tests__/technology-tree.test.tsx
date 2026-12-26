import React from 'react';
import { AccessibilityInfo, Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import { spacing } from '@castleroyale/tooling/design-tokens';
import { act, configure, fireEvent, render, within } from '@testing-library/react-native';
import type {
  ActiveResearch,
  CitySlot,
  Technology,
  TechnologyTreeData,
} from '@castleroyale/contracts';

import TechnologyTreeScreen from '../app/technology';
import { CitySlotDetailSheet } from '../src/features/city/components/CitySlotDetailSheet';
import {
  CATEGORY_ORDER,
  chipRow,
  stripOffset,
} from '../src/features/technology/components/CategoryJumpStrip';
import { technologyArt } from '../src/features/technology/technologyArt';
import { offsetToReveal } from '../src/features/technology/useCardAboveSheet';
import {
  minTechnologyCardWidth,
  technologyCardWidth,
} from '../src/features/technology/components/TechnologyCategorySection';
import {
  sheetPictureSize,
  technologyPictureSize,
} from '../src/features/technology/components/TechnologyPicture';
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
    <ReactNativeMock.View testID="gorhom-bottom-sheet" {...props}>
      {props.handleComponent && <props.handleComponent />}
      {props.children}
    </ReactNativeMock.View>
  ));
  return {
    __esModule: true,
    default: BottomSheetMock,
    BottomSheetHandle: () => <ReactNativeMock.View testID="sheet-handle" />,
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

const PLENTY = {
  resources: { current: { food: 500, wood: 500, stone: 500, iron: 500, gold: 500 } },
};
let mockCity: typeof PLENTY | undefined = PLENTY;
jest.mock('../src/features/city/api/useCityQuery', () => ({
  useCityQuery: () => ({ data: mockCity }),
}));

jest.mock('../src/features/economy/components/ResourceBar', () => ({ ResourceBar: () => null }));

jest.mock('../src/features/technology/api/useResearchTechnology', () => ({
  useResearchTechnology: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
}));

jest.mock('../src/features/city/api/useUpgradeBuilding', () => ({
  useUpgradeBuilding: () => ({ mutate: jest.fn(), reset: jest.fn(), isPending: false, error: null }),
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

const setFontScale = (fontScale: number) =>
  Dimensions.set({ window: { ...Dimensions.get('window'), fontScale } });

// Jest's React Native declares a window with the font at twice its size.
beforeEach(() => setFontScale(1));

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
    // On the card and on the row above the tree, as is the countdown.
    expect(getAllByTestId('icon-progress-clock')).toHaveLength(2);
    expect(getAllByTestId('icon-check-circle')).toHaveLength(1);
    expect(getAllByText(/^\d{2}:\d{2}:\d{2}$/)).toHaveLength(2);
  });

  it('has a header for each category, for a screen reader to jump by', () => {
    const { getByRole } = render(<TechnologyTreeScreen />);
    for (const category of CATEGORY_ORDER) {
      expect(getByRole('header', { name: `technology.category_${category}` })).toBeTruthy();
    }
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
    { screen: 360, card: 160 },
    { screen: 412, card: 186 },
    { screen: 820, card: 386 },
  ])('gives a lone card half a row, or a tablet\'s whole one, with its whole name, at $screen pt', ({ screen, card }) => {
    const { getByTestId, getByText } = render(<TechnologyTreeScreen />);
    fireEvent(getByTestId('technology-tree'), 'layout', {
      nativeEvent: { layout: { width: screen - 32, height: 600, x: 0, y: 0 } },
    });

    const name = getByText('technologies.economy_tech');
    expect(name.props['numberOfLines']).toBeUndefined();
    expect(getByText('technology.requires_level {"technology":"gate","level":1}').props['numberOfLines']).toBeUndefined();

    let node = name.parent;
    while (node && node.props?.['accessibilityRole'] !== 'button') node = node.parent;
    const style = StyleSheet.flatten(node?.props['style']);
    expect(style.width).toBe(card);
    expect(style.height).toBeUndefined();
  });

  it.each([
    [0, 3, 0, 3],
    [2, 3, 2, 1],
    [3, 3, 3, 0],
    [2, 5, 2, 3],
    [6, 10, 0, 0],
  ])('shows earned steps beside the %i/%i fraction', (level, max, earned, empty) => {
    mockTechnologyQueryState.data = {
      ...buildTreeData(),
      research: null,
      technologies: [
        buildTechnology({ level, max_level: max, state: level === max ? 'completed' : 'available' }),
      ],
    };
    const view = render(<TechnologyTreeScreen />);
    const tree = within(view.getByTestId('technology-tree'));
    expect(tree.getByText(`${level}/${max}`)).toBeTruthy();
    const options = { includeHiddenElements: true };
    expect(tree.queryAllByTestId('technology-level-earned', options)).toHaveLength(earned);
    expect(tree.queryAllByTestId('technology-level-empty', options)).toHaveLength(empty);
  });

  it('lays every category out two to a row, in tier order, without a lane that scrolls', () => {
    const tiers = [2, 0, 1];
    mockTechnologyQueryState.data = {
      ...buildTreeData(),
      research: null,
      technologies: ['economy', 'siege'].flatMap((category) =>
        tiers.map((tier) =>
          buildTechnology({ code: `${category}_${tier}`, category, tier } as Partial<Technology>),
        ),
      ),
    };
    const view = render(<TechnologyTreeScreen />);
    fireEvent(view.getByTestId('technology-tree'), 'layout', {
      nativeEvent: { layout: { width: 328, height: 600, x: 0, y: 0 } },
    });
    const tree = within(view.getByTestId('technology-tree'));

    expect(tree.UNSAFE_queryAllByType(ScrollView)).toHaveLength(0);
    // The order on screen is also the order of focus.
    expect(tree.getAllByText(/^technologies\./).map((name) => name.props['children'])).toEqual(
      ['economy', 'siege'].flatMap((category) =>
        [0, 1, 2].map((tier) => `technologies.${category}_${tier}`),
      ),
    );
    const cards = tree.getAllByRole('button');
    expect(cards.map((card) => StyleSheet.flatten(card.props['style']).width)).toEqual(
      Array(6).fill(160),
    );
    let row = cards[0]!.parent;
    while (row && StyleSheet.flatten(row.props['style'])?.flexWrap !== 'wrap') row = row.parent;
    expect(StyleSheet.flatten(row!.props['style'])).toMatchObject({
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
    });
  });

  it('falls to one card a row only when two would break the longest word', () => {
    const width = (screen: number, fontScale: number) =>
      technologyCardWidth(screen - 32, minTechnologyCardWidth(spacing, fontScale), spacing.sm);

    expect(width(360, 1)).toBe(160);
    expect(width(320, 1)).toBe(140);
    expect(width(280, 1)).toBe(248);
    expect(width(360, 1.2)).toBe(160);
    expect(width(360, 1.5)).toBe(328);
  });

  describe('the size of what is read', () => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    afterEach(() => act(() => Dimensions.set(initial)));

    function sizesAt(width: number, height: number, fontScale = 1) {
      const size = { width, height, scale: 1, fontScale };
      Dimensions.set({ window: size, screen: size });
      const view = render(<TechnologyTreeScreen />);
      fireEvent(view.getByTestId('technology-tree'), 'layout', {
        nativeEvent: { layout: { width: width - 32, height: 600, x: 0, y: 0 } },
      });
      const tree = within(view.getByTestId('technology-tree'));
      const fontSize = (text: string | RegExp) =>
        StyleSheet.flatten(tree.getAllByText(text)[0]!.props['style']).fontSize;
      return {
        heading: fontSize('technology.category_economy'),
        name: fontSize('technologies.economy_tech'),
        level: fontSize('0/3'),
        requirement: fontSize(/^technology\.requires_level/),
      };
    }

    const PHONE = { heading: 18, name: 14, level: 12, requirement: 12 };

    it.each([
      [360, 800],
      [412, 915],
      // On its side it is still a phone.
      [915, 412],
      // Two columns do not fit one size up.
      [600, 960],
    ])('is the phone one at %d x %d', (width, height) => {
      expect(sizesAt(width, height)).toEqual(PHONE);
    });

    it.each([
      [744, 1133],
      [820, 1180],
      [1180, 820],
    ])('goes one up on a tablet, at %d x %d', (width, height) => {
      expect(sizesAt(width, height)).toEqual({ heading: 24, name: 24, level: 18, requirement: 18 });
    });

    it('keeps the two columns of a tablet when the system font is enlarged', () => {
      expect(sizesAt(820, 1180, 1.3)).toEqual(PHONE);
    });

    it.each([
      [1.16, 24],
      [1.17, 14],
    ])('on a tablet of 820 pt, at font scale %d, writes a name in %d', (fontScale, name) => {
      expect(sizesAt(820, 1180, fontScale).name).toBe(name);
    });

    it.each([
      ['two to a row on a phone', 360, 800, 160, 16],
      ['one to a row on a tablet, with a larger countdown', 820, 1180, 386, 18],
    ])('stands %s', (_name, width, height, cardWidth, timer) => {
      const size = { width, height, scale: 1, fontScale: 1 };
      act(() => Dimensions.set({ window: size, screen: size }));
      const tree = within(render(<TechnologyTreeScreen />).getByTestId('technology-tree'));
      expect(
        StyleSheet.flatten(tree.getByRole('button', { name: /military_tech/ }).props['style']).width,
      ).toBe(cardWidth);
      expect(StyleSheet.flatten(tree.getByText(/^\d\d:\d\d:\d\d$/).props['style']).fontSize).toBe(timer);
    });

    it('leaves the longest word room to grow with its size', () => {
      expect(minTechnologyCardWidth(spacing, 1)).toBe(140);
      expect(minTechnologyCardWidth(spacing, 1, true)).toBe(348);
    });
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
      expect(getAllByText('00:00:20')).toHaveLength(2);
      expect(JSON.stringify(toJSON())).toContain('"width":"20%"');

      act(() => {
        jest.advanceTimersByTime(10_000);
      });
      expect(getAllByText('00:00:10')).toHaveLength(2);
      expect(JSON.stringify(toJSON())).toContain('"width":"60%"');

      // On the row above the tree, on the card and in the sheet.
      fireEvent.press(getByText('technologies.defense_tech'));
      expect(getAllByText('00:00:10')).toHaveLength(3);

      // Another sheet: the time the queue frees up is the same countdown.
      fireEvent.press(getByText('technologies.military_tech'));
      expect(getAllByText('00:00:10')).toHaveLength(3);

      act(() => {
        jest.advanceTimersByTime(5_000);
      });
      expect(getAllByText('00:00:05')).toHaveLength(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it('opens the detail sheet for the tapped technology', () => {
    const { getByText } = render(<TechnologyTreeScreen />);

    fireEvent.press(getByText('technologies.military_tech'));

    expect(useTechnologySelectionStore.getState().selectedTechnology).toBe('military_tech');
  });

  it('comes back with no sheet open', () => {
    const { getByText, unmount } = render(<TechnologyTreeScreen />);
    fireEvent.press(getByText('technologies.military_tech'));
    unmount();

    expect(render(<TechnologyTreeScreen />).queryByTestId('technology-sheet-content')).toBeNull();
  });
});

describe('the picture of a technology', () => {
  it('is 80 pt on a phone card, and 72 inside the margins of a tablet one', () => {
    expect([technologyPictureSize(spacing), technologyPictureSize(spacing, true)]).toEqual([80, 72]);
  });

  const show = (technology: Technology) => {
    useTechnologySelectionStore.setState({ selectedTechnology: null });
    mockTechnologyQueryState = {
      ...mockTechnologyQueryState,
      data: { ...buildTreeData(), technologies: [technology], research: null },
    };
    return render(<TechnologyTreeScreen />);
  };

  it.each(['available', 'locked', 'completed'] as const)(
    'is the same on a card that is %s, larger than anything else on it, and silent',
    (state) => {
      const view = show(buildTechnology({ code: 'masonry', category: 'construction', state }));
      const art = view.getByTestId('technology-art');
      expect(art.props['source']).toEqual(technologyArt('masonry'));
      expect(art.props['aria-hidden']).toBe(true);
      expect(StyleSheet.flatten(art.props['style'])).toEqual({ width: 72, height: 72 });
      const button = within(view.getByTestId('technology-tree')).getByRole('button');
      expect(StyleSheet.flatten(button.props['style']).borderStyle).toBe(
        state === 'locked' ? 'dashed' : 'solid',
      );
    },
  );

  it('is in its sheet too, beside the level', () => {
    const view = show(buildTechnology({ code: 'masonry', category: 'construction' }));
    fireEvent.press(view.getByText('technologies.masonry'));
    const sheet = within(view.getByTestId('technology-sheet-content'));
    expect(sheet.getByTestId('technology-art').props['source']).toEqual(technologyArt('masonry'));
    expect(sheet.getByText(/^progression\.level_of/)).toBeTruthy();
  });

  it.each([
    [320, 1, 80],
    [360, 1, 80],
    [360, 1.5, 60],
    [360, 2, 0],
    [412, 1.5, 80],
  ])('leaves the longest word whole beside it in a sheet of %d pt, at font scale %d', (width, fontScale, size) => {
    expect(sheetPictureSize(spacing, width, fontScale)).toBe(size);
  });

  it("gives its square to the category's glyph for a code this version does not know", () => {
    const view = show(buildTechnology({ code: 'new', category: 'siege' }));
    expect(view.queryByTestId('technology-art')).toBeNull();
    const glyph = view.getByTestId('technology-glyph');
    expect(within(glyph).getByTestId('icon-wall-fire')).toBeTruthy();
    expect(StyleSheet.flatten(glyph.props['style'])).toMatchObject({ width: 72, height: 72 });
  });
});

describe('the card open in the sheet', () => {
  it.each([
    ['locked', 'economy_tech', 'icon-lock-outline'],
    ['available', 'military_tech', null],
    ['in progress', 'defense_tech', 'icon-progress-clock'],
  ])('is marked when %s, at the same size and with its own state', (_state, code, badge) => {
    useTechnologySelectionStore.setState({ selectedTechnology: null });
    mockTechnologyQueryState = { ...mockTechnologyQueryState, data: buildTreeData() };
    const view = render(<TechnologyTreeScreen />);
    const tree = within(view.getByTestId('technology-tree'));
    const card = () => {
      let node = tree.getByText(`technologies.${code}`).parent;
      while (node && node.props?.['accessibilityRole'] !== 'button') node = node.parent;
      return node!;
    };
    const before = StyleSheet.flatten(card().props['style']);
    expect(card().props['accessibilityState']?.selected).toBe(false);
    expect(view.queryByTestId('technology-card-selection')).toBeNull();

    fireEvent.press(tree.getByText(`technologies.${code}`));
    expect(card().props['accessibilityState']?.selected).toBe(true);
    expect(tree.getAllByRole('button', { selected: true })).toHaveLength(1);
    expect(StyleSheet.flatten(card().props['style'])).toEqual(before);
    expect(StyleSheet.flatten(view.getByTestId('technology-card-selection').props['style'])).toMatchObject({
      position: 'absolute',
      borderWidth: 2,
    });
    if (badge) expect(within(card()).getByTestId(badge)).toBeTruthy();

    act(() => useTechnologySelectionStore.getState().clearSelection());
    expect(card().props['accessibilityState']?.selected).toBe(false);
  });
});

describe('the research in progress', () => {
  beforeEach(() => {
    useTechnologySelectionStore.setState({ selectedTechnology: null });
    mockTechnologyQueryState = {
      ...mockTechnologyQueryState,
      data: buildTreeData(),
      dataUpdatedAt: Date.now(),
    };
  });

  it('is one row above the tree that opens its technology', () => {
    const { getByTestId, getByText } = render(<TechnologyTreeScreen />);
    const row = getByTestId('active-research');
    const progress = within(row).getByText(/^\d{1,2}%$/);
    expect(row.props['accessibilityValue']).toEqual({ text: progress.props['children'] });

    expect(
      getByText('technology.research_target {"technology":"technologies.defense_tech","level":1}'),
    ).toBeTruthy();
    expect(row.props['accessibilityLabel']).toMatch(/busy_with .*\. technology\.finishes_in common\.minutes_one$/);
    expect(StyleSheet.flatten(row.props['style']).minHeight).toBeGreaterThanOrEqual(44);

    fireEvent.press(row);
    expect(useTechnologySelectionStore.getState().selectedTechnology).toBe('defense_tech');
  });

  it('gives its place to a band of the same shape when nothing is being researched', () => {
    const shape = (view: ReturnType<typeof render>, text: string | RegExp) => {
      let node = view.getByText(text).parent;
      while (node && !StyleSheet.flatten(node.props['style'])?.minHeight) node = node.parent;
      const { opacity: _opacity, ...style } = StyleSheet.flatten(node!.props['style']);
      return style;
    };
    const active = render(<TechnologyTreeScreen />);
    const before = shape(active, /^technology\.research_target/);
    active.unmount();

    mockTechnologyQueryState.data = { ...buildTreeData(), research: null };
    const idle = render(<TechnologyTreeScreen />);
    expect(idle.queryByTestId('active-research')).toBeNull();
    expect(before.minHeight).toBeGreaterThanOrEqual(44);
    expect(shape(idle, 'technology.idle_ready')).toEqual(before);
  });
});

describe('what can be researched now', () => {
  const show = (technologies: Technology[], research: ActiveResearch | null = null) => {
    useTechnologySelectionStore.setState({ selectedTechnology: null });
    mockTechnologyQueryState = {
      ...mockTechnologyQueryState,
      data: { ...buildTreeData(), technologies, research },
    };
    return render(<TechnologyTreeScreen />);
  };
  const cost = (wood: number, stone = 0) =>
    ({
      next_level: {
        cost: { food: 0, wood, stone, iron: 0, gold: 0 },
        research_time_seconds: 30,
        effects: [],
      },
    }) as unknown as Partial<Technology>;
  const card = (view: ReturnType<typeof render>, code: string) => {
    let node = within(view.getByTestId('technology-tree')).getByText(`technologies.${code}`).parent;
    while (node && node.props?.['accessibilityRole'] !== 'button') node = node.parent;
    return node!;
  };
  const hasArrow = (view: ReturnType<typeof render>, code: string) =>
    within(card(view, code)).queryByTestId('technology-card-arrow') !== null;
  const offersResearch = (view: ReturnType<typeof render>) =>
    view.queryByText('technology.research') !== null;

  afterEach(() => {
    mockCity = PLENTY;
  });

  const open = () => buildTechnology({ code: 'open', level: 1 });
  const locked = () =>
    buildTechnology({ code: 'locked', state: 'locked', prerequisites: [{ code: 'open', level: 2 }] });
  const done = () => buildTechnology({ code: 'done', state: 'completed', level: 3 });
  const dear = () => buildTechnology({ code: 'dear', ...cost(501) });

  it('has the arrow on exactly the cards whose sheet offers the research', () => {
    const view = show([open(), locked(), done(), dear()]);
    const marked = ['open', 'locked', 'done', 'dear'].filter((code) => {
      const isMarked = hasArrow(view, code);
      act(() => useTechnologySelectionStore.setState({ selectedTechnology: code }));
      expect(offersResearch(view)).toBe(isMarked);
      act(() => useTechnologySelectionStore.getState().clearSelection());
      return isMarked;
    });
    expect(marked).toEqual(['open']);
  });

  it('drops every arrow while something is under research', () => {
    const research = buildTreeData().research!;
    const view = show([open(), buildTechnology({ code: 'defense_tech', state: 'in_progress' })], research);
    expect(view.queryAllByTestId('technology-card-arrow')).toHaveLength(0);
    expect(view.queryByTestId('idle-research')).toBeNull();
  });

  it('says to a screen reader what each card shows with icons', () => {
    const research = { ...buildTreeData().research!, finishes_at: new Date(Date.now() + 150_000).toISOString() };
    const busy = buildTechnology({ code: 'defense_tech', state: 'in_progress' });
    const said = (view: ReturnType<typeof render>, code: string) =>
      card(view, code).props['accessibilityLabel'] as string;
    const view = show([open(), locked(), done(), dear()]);
    expect(card(view, 'open').props['accessibilityLabel']).toBe(
      'technology.card_accessible_researchable {"technology":"technologies.open","level":1,"max":3}',
    );
    expect(said(view, 'dear')).toBe(
      'technology.card_accessible_available {"technology":"technologies.dear","level":0,"max":3}',
    );
    expect(said(view, 'done')).toMatch(/^technology\.card_accessible_completed /);
    expect(said(view, 'locked')).toBe(
      'technology.card_accessible_locked {"technology":"technologies.locked","level":0,"max":3}. ' +
        'technology.requires_level {"technology":"technologies.open","level":2}',
    );
    view.unmount();

    expect(said(show([busy], research), 'defense_tech')).toMatch(
      /^technology\.card_accessible_in_progress .*\. technology\.finishes_in common\.minutes \{"count":3\}$/,
    );
  });

  it('keeps the size of the card', () => {
    const view = show([open(), dear()]);
    const style = (code: string) => StyleSheet.flatten(card(view, code).props['style']);
    expect(style('open')).toEqual(style('dear'));
    // The level above it leaves it room beside the picture.
    const arrow = StyleSheet.flatten(view.getByTestId('technology-card-arrow').props['style']);
    expect(arrow.height).toBeLessThanOrEqual(spacing.xl);
  });

  const sentence = (hint: string) =>
    hint === 'cannot_afford'
      ? 'progression.closest {"name":"technologies.dear"}'
      : `technology.idle_${hint}`;

  it('names the closest research, with the number its sheet gives', () => {
    const view = show([
      buildTechnology({ code: 'military_dear', category: 'military', ...cost(1700) }),
      buildTechnology({ code: 'late', tier: 1, ...cost(1700) }),
      buildTechnology({ code: 'first', ...cost(1700) }),
      buildTechnology({ code: 'dearest', ...cost(9000) }),
      // Locked, whatever it costs.
      { ...locked(), ...cost(501) },
    ]);
    const band = view.getByTestId('idle-research');
    const note = within(band).getByTestId('shortfall-note');
    expect(band.props['accessibilityLabel']).toBe(
      'progression.closest {"name":"technologies.first"} progression.missing: resources.wood 1.200',
    );
    // "Missing" never ends a line without the first number.
    const pair = within(within(note).getByTestId('shortfall-first'));
    expect(pair.getByText('progression.missing')).toBeTruthy();
    const deficit = pair.getByText('1.200');
    expect(deficit).toHaveStyle({ fontVariant: ['tabular-nums'] });
    expect(deficit).toHaveStyle({
      color: StyleSheet.flatten(pair.getByText('progression.missing').props['style']).color,
    });

    // One thing for a screen reader, as tall as a finger needs.
    expect(band.props['accessibilityRole']).toBe('button');
    expect(note.props['accessible']).toBeUndefined();
    expect(StyleSheet.flatten(band.props['style']).minHeight).toBeGreaterThanOrEqual(44);
    expect(within(band).getByTestId('icon-chevron-right')).toBeTruthy();

    fireEvent.press(band);
    expect(useTechnologySelectionStore.getState().selectedTechnology).toBe('first');
    expect(view.getByText('resources.wood 1.200')).toBeTruthy();
  });

  it.each([
    ['ready', () => [open(), dear()]],
    ['max_level', () => [done()]],
  ])('is no button when it names no research: %s', (_hint, technologies) => {
    const view = show(technologies());
    const band = view.getByTestId('idle-research');
    expect(band.props['accessibilityRole']).toBeUndefined();
    expect(within(band).queryByTestId('icon-chevron-right')).toBeNull();
    fireEvent.press(band);
    expect(useTechnologySelectionStore.getState().selectedTechnology).toBeNull();
  });

  it('keeps only the first resource beside "missing"', () => {
    const view = show([buildTechnology({ code: 'dear', ...cost(1700, 590) })]);
    const note = within(view.getByTestId('shortfall-note'));
    const pair = within(note.getByTestId('shortfall-first'));
    expect([pair.queryByText('1.200') !== null, pair.queryByText('90') !== null]).toEqual([true, false]);
    expect(note.getByText('90')).toBeTruthy();
  });

  it.each([
    [360, 800, 14, 16],
    [820, 1180, 18, 18],
  ])('sizes the band for %d x %d', (width, height, text, timer) => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    const size = { width, height, scale: 1, fontScale: 1 };
    act(() => Dimensions.set({ window: size, screen: size }));
    const idle = show([dear()]);
    expect(idle.getByText(sentence('cannot_afford'))).toHaveStyle({ fontSize: text });
    idle.unmount();
    const active = within(show([open()], buildTreeData().research).getByTestId('active-research'));
    expect(active.getByText(/^technology\.research_target/)).toHaveStyle({ fontSize: text });
    expect(active.getByText(/^00:/)).toHaveStyle({ fontSize: timer });
    act(() => Dimensions.set(initial));
  });

  it.each([
    ['something fits', () => [open(), dear()], 'ready'],
    ['nothing fits', () => [dear(), locked(), done()], 'cannot_afford'],
    ['everything is done', () => [done()], 'max_level'],
  ])('says what to do when %s', (_case, technologies, hint) => {
    const band = within(show(technologies()).getByTestId('idle-research'));
    expect(band.getByText(sentence(hint))).toBeTruthy();
    expect(band.queryByTestId('icon-arrow-up-bold') !== null).toBe(hint === 'ready');
  });

  describe('when the browser reports the connection', () => {
    const listeners = new Set<() => void>();
    const stubs = [
      [globalThis.window, 'addEventListener', (_type: string, listener: () => void) => listeners.add(listener)],
      [globalThis.window, 'removeEventListener', (_type: string, listener: () => void) => listeners.delete(listener)],
      [globalThis.navigator, 'onLine', true],
    ] as const;
    const real = stubs.map(([target, key]) => Object.getOwnPropertyDescriptor(target, key));
    const setOnLine = (value: boolean) =>
      act(() => {
        Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, value });
        listeners.forEach((listener) => listener());
      });

    beforeEach(() => {
      for (const [target, key, value] of stubs) {
        Object.defineProperty(target, key, { configurable: true, value });
      }
    });
    afterEach(() => {
      stubs.forEach(([target, key], index) => {
        const descriptor = real[index];
        if (descriptor) Object.defineProperty(target, key, descriptor);
        else Reflect.deleteProperty(target, key);
      });
      listeners.clear();
    });

    it('invites no tap without a connection, and does again once it is back', () => {
      const view = show([open(), dear()]);
      const band = () => within(view.getByTestId('idle-research'));
      expect(band().getByText('technology.idle_ready')).toBeTruthy();

      // The notice, up since the connection went, is the one to say it.
      setOnLine(false);
      expect(view.queryByTestId('idle-research')).toBeNull();

      setOnLine(true);
      expect(band().getByText('technology.idle_ready')).toBeTruthy();
      expect(band().getByTestId('icon-arrow-up-bold')).toBeTruthy();
    });

    it.each([
      ['cannot_afford', () => [dear()]],
      ['max_level', () => [done()]],
    ])('keeps saying %s without a connection', (hint, technologies) => {
      const band = within(show(technologies()).getByTestId('idle-research'));
      setOnLine(false);
      expect(band.getByText(sentence(hint))).toBeTruthy();
    });
  });

  it('does not claim that resources are missing before the city arrives', () => {
    mockCity = undefined;
    const view = show([open(), dear()]);
    expect(view.getByText('technology.idle_free')).toBeTruthy();
    expect(view.queryAllByTestId('technology-card-arrow')).toHaveLength(0);

    act(() => useTechnologySelectionStore.setState({ selectedTechnology: 'open' }));
    expect(view.queryByText('technology.cannot_afford')).toBeNull();
    expect(view.queryByText(/^progression\.missing/)).toBeNull();
    expect(view.getByLabelText(/^technology\.research_accessible/)).toBeDisabled();
  });
});

describe('what a card requires', () => {
  const requirement = (technology: string, level: number) =>
    `technology.requires_level {"technology":"${technology}","level":${level}}`;
  const show = (technology: Technology, ...others: Technology[]) => {
    mockTechnologyQueryState = {
      ...mockTechnologyQueryState,
      data: { ...buildTreeData(), technologies: [technology, ...others], research: null },
    };
    return render(<TechnologyTreeScreen />);
  };

  it('names only what is missing, with the level the server asks for', () => {
    const { getByText, queryByText } = show(
      buildTechnology({
        code: 'supply_lines',
        state: 'locked',
        prerequisites: [
          { code: 'met', level: 1 },
          { code: 'short', level: 2 },
        ],
      }),
      buildTechnology({ code: 'met', level: 1 }),
      buildTechnology({ code: 'short', level: 1 }),
    );

    expect(getByText(requirement('technologies.short', 2))).toBeTruthy();
    expect(queryByText(requirement('technologies.met', 1))).toBeNull();
    expect(queryByText(/requires_more/)).toBeNull();
  });

  it('counts the ones it does not list', () => {
    const { getAllByText, getByText } = show(
      buildTechnology({
        code: 'late',
        state: 'locked',
        prerequisites: ['a', 'b', 'c', 'd'].map((code) => ({ code, level: 1 })),
      }),
    );

    expect(getAllByText(/requires_level/)).toHaveLength(2);
    expect(getByText('technology.requires_more {"count":2}')).toBeTruthy();
  });

  it('says nothing on a card that can already be researched', () => {
    const { queryByText } = show(
      buildTechnology({ code: 'open', prerequisites: [{ code: 'met', level: 1 }] }),
      buildTechnology({ code: 'met', level: 1 }),
    );
    expect(queryByText(/requires_/)).toBeNull();
  });
});

describe('the current category', () => {
  const OFFSETS = [0, 150, 400, 650, 900, 1150, 1400, 1650];

  // 720 pt of tree on screen, 1160 to scroll.
  const VIEW = { contentSize: { width: 360, height: 1880 }, layoutMeasurement: { width: 360, height: 720 } };

  function open(offsets = OFFSETS) {
    mockTechnologyQueryState = { ...mockTechnologyQueryState, data: buildTreeData() };
    const view = render(<TechnologyTreeScreen />);
    CATEGORY_ORDER.forEach((category, index) => {
      let section = view.getAllByText(`technology.category_${category}`)[1]?.parent ?? null;
      while (section && !section.props['onLayout']) section = section.parent;
      fireEvent(section!, 'layout', {
        nativeEvent: { layout: { x: 0, y: offsets[index], width: 328, height: 100 } },
      });
    });
    const scroll = (y: number) =>
      fireEvent.scroll(view.getByTestId('technology-tree'), {
        nativeEvent: { contentOffset: { x: 0, y }, ...VIEW },
      });
    const current = () =>
      CATEGORY_ORDER.filter(
        (category) =>
          view.queryAllByRole('button', { name: `technology.category_${category}`, selected: true })
            .length > 0,
      );
    return { ...view, scroll, current };
  }

  it('starts at the first and follows the scroll both ways', () => {
    const { scroll, current } = open();
    expect(current()).toEqual(['economy']);
    // The title of `military` is at 158, with the 8 above the tree.
    scroll(100);
    expect(current()).toEqual(['military']);
    scroll(159);
    expect(current()).toEqual(['military']);
    scroll(160);
    expect(current()).toEqual(['defense']);
    scroll(0);
    expect(current()).toEqual(['economy']);
  });

  it('marks the section at the top on the way down, and the last one only at the end of the scroll', () => {
    const { scroll, current } = open();
    const seen = new Set<string>();
    for (let y = 0; y <= 1160; y += 10) {
      scroll(y);
      current().forEach((category) => seen.add(category));
    }
    // `alliance` would be next at 1159, a point from the end: the last one takes its place.
    expect([...seen]).toEqual(CATEGORY_ORDER.filter((category) => category !== 'alliance'));
    expect(current()).toEqual(['siege']);
    scroll(1150);
    expect(current()).toEqual(['exploration']);
  });

  it('keeps the section that fills the view when no title is in it', () => {
    const { scroll, current } = open([0, 150, 1200, 1300, 1400, 1500, 1600, 1700]);
    scroll(300);
    expect(current()).toEqual(['military']);
    // The next title shows only a part, then the whole of it.
    scroll(500);
    expect(current()).toEqual(['military']);
    scroll(520);
    expect(current()).toEqual(['defense']);
  });

  it('with two columns, takes the first of each row, at the end too', () => {
    const { scroll, current } = open([0, 0, 450, 450, 900, 900, 1350, 1350]);
    scroll(0);
    expect(current()).toEqual(['economy']);
    scroll(300);
    expect(current()).toEqual(['defense']);
    scroll(1100);
    expect(current()).toEqual(['alliance']);
    // The web rounds the offset, so the end can be a fraction short of it.
    scroll(1159.5);
    expect(current()).toEqual(['siege']);
  });

  it('keeps a chosen section that cannot reach the top, until the player scrolls away', () => {
    const { getAllByText, scroll, current } = open();
    fireEvent.press(getAllByText('technology.category_siege')[0]!);
    expect(current()).toEqual(['siege']);
    // The end of the scroll comes first.
    for (const y of [300, 900, 1160]) scroll(y);
    expect(current()).toEqual(['siege']);
    scroll(700);
    expect(current()).toEqual(['construction']);
  });

  it('keeps any chosen section at the end of the scroll, not only the last', () => {
    const { getAllByText, scroll, current } = open();
    for (const category of ['alliance', 'exploration'] as const) {
      fireEvent.press(getAllByText(`technology.category_${category}`)[0]!);
      scroll(1160);
      expect(current()).toEqual([category]);
    }
    // The player leaves it and comes back to the end.
    scroll(900);
    scroll(1160);
    expect(current()).toEqual(['siege']);
  });

  it.each([360, 412, 820])('ends the strip in the middle of a chip at %i pt', (strip) => {
    const chips = chipRow(strip, [104, 80, 85, 99, 116, 118, 92, 80], 16, 8);
    const cutAt = (offset: number) => {
      const edge = chips.find((chip) => chip.x + chip.width > offset + strip);
      return edge ? (offset + strip - edge.x) / edge.width : null;
    };

    expect(cutAt(0)).toBeCloseTo(0.5, 1);
    chips.slice(0, -1).forEach((chip, index) => {
      const offset = stripOffset(chips, index, strip, 16);
      expect(cutAt(offset)).toBeCloseTo(0.5, 1);
      expect(chip.x).toBeGreaterThanOrEqual(offset);
      expect(chip.x + chip.width).toBeLessThanOrEqual(offset + strip);
    });
  });

  // English at 360 pt: the fourth chip shows 49.8 of its 100.
  it('keeps the chips as they come when the last one is already well cut', () => {
    const labels = [98, 86, 88.2, 100, 118, 112, 90, 74];
    expect(chipRow(360, labels, 16, 8).map((chip) => chip.width)).toEqual(labels);
  });

  it('never leaves a sliver at the edge', () => {
    for (let strip = 320; strip <= 860; strip += 1) {
      const chips = chipRow(strip, [104, 80, 85, 99, 116, 118, 92, 80], 16, 8);
      const last = chips.find((chip) => chip.x + chip.width > strip);
      if (!last) continue;
      expect((strip - last.x) / last.width).toBeGreaterThan(0.33);
      expect((strip - last.x) / last.width).toBeLessThan(0.51);
    }
  });

  it('opens on the first chip, whatever is measured first, and moves only for another category', async () => {
    const view = open();
    const strip = view
      .UNSAFE_getAllByType(ScrollView)
      .find((node) => node.props['horizontal'])!;
    const scrollTo = jest.fn();
    Object.assign(strip.instance, { scrollTo });
    const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 44 } } });
    // The labels first: with no width yet, the first chip would look out of place.
    for (const category of CATEGORY_ORDER) {
      let label = view.getAllByText(`technology.category_${category}`)[0]?.parent ?? null;
      while (label && !label.props['onLayout']) label = label.parent;
      fireEvent(label!, 'layout', layout(90));
    }
    await act(async () => undefined);
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent(strip, 'layout', layout(360));
    await act(async () => undefined);
    expect(scrollTo.mock.calls).toEqual([[{ x: 0, animated: false }]]);
    const track = () => view.queryByTestId('category-scroll-track', { includeHiddenElements: true });
    expect(track()).toBeTruthy();

    fireEvent.press(view.getAllByText('technology.category_siege')[0]!);
    await act(async () => undefined);
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ animated: true }));
    fireEvent(strip, 'layout', layout(1200));
    expect(track()).toBeNull();
  });

  it('leaves the chips alone when they all fit', () => {
    expect(chipRow(1200, [100, 100], 16, 8)).toEqual([
      { x: 16, width: 100 },
      { x: 124, width: 100 },
    ]);
  });
});

describe('the strip and the height of the tree', () => {
  // A tree whole on screen has 16 above it and 16 below.
  function measure(body: number, tree: number) {
    mockTechnologyQueryState = { ...mockTechnologyQueryState, data: buildTreeData() };
    const view = render(<TechnologyTreeScreen />);
    const layout = (testID: string, height: number) =>
      fireEvent(view.getByTestId(testID), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 788, height } },
      });
    const opacity = () =>
      StyleSheet.flatten(view.getByTestId('technology-body').props['style']).opacity;
    const hasStrip = () => view.queryAllByText('technology.category_siege').length === 2;
    expect(opacity()).toBe(0);
    layout('technology-tree', tree);
    layout('technology-body', body);
    expect(opacity()).toBe(1);
    return { ...view, layout, hasStrip };
  }

  it('drops the strip when the whole tree is on screen, and brings it back when it is not', () => {
    const { layout, hasStrip } = measure(932, 900);
    expect(hasStrip()).toBe(false);
    // A notice takes height from the tree, then leaves.
    layout('technology-body', 931);
    expect(hasStrip()).toBe(true);
    layout('technology-body', 932);
    expect(hasStrip()).toBe(false);
  });

  it('keeps the strip on a phone', () => {
    expect(measure(600, 1700).hasStrip()).toBe(true);
  });
});

describe('the tree under an open sheet', () => {
  // 580 pt of tree on screen and 1000 of tree: with 8 above and 32 below, it
  // scrolls 460 on its own.
  const FRAME = 580;
  const TREE = 1000;
  const OWN_END = 460;
  const HANDLE = 24;

  const layout = (height: number) => ({
    nativeEvent: { layout: { x: 0, y: 0, width: 328, height } },
  });

  /** `cards` holds where each card is in the tree. */
  function open(cards: Record<string, { y: number; height: number }>, data = buildTreeData()) {
    useTechnologySelectionStore.setState({ selectedTechnology: null });
    mockTechnologyQueryState = { ...mockTechnologyQueryState, data };
    const view = render(<TechnologyTreeScreen />);
    const tree = view.getByTestId('technology-tree');
    fireEvent(tree, 'layout', layout(TREE));

    const scroller = view
      .UNSAFE_getAllByType(ScrollView)
      .find((node) => node.props['onScrollEndDrag'] !== undefined)!;
    fireEvent(scroller, 'layout', layout(FRAME));

    // The test renderer's hosts have no layout: give the cards and the scroll theirs.
    const scrollTo = jest.fn();
    Object.assign(scroller.instance, { scrollTo });
    for (const host of view.UNSAFE_getAllByType(View)) {
      if (!host.instance) continue;
      const code = Object.keys(cards).find((name) => within(host).queryByText(`technologies.${name}`));
      if (host.props['accessibilityRole'] !== 'button' || !code) continue;
      const { y, height } = cards[code]!;
      Object.assign(host.instance, {
        measureLayout: (_tree: unknown, done: (...rect: number[]) => void) => done(0, y, 328, height),
      });
    }

    const settle = () => act(async () => {});
    return {
      ...view,
      scrollTo,
      settle,
      resizeFrame: async (height: number) => {
        fireEvent(scroller, 'layout', layout(height));
        await settle();
      },
      endPadding: () => StyleSheet.flatten(scroller.props['contentContainerStyle']).paddingBottom,
      scroll: (y: number) =>
        fireEvent.scroll(tree, {
          nativeEvent: {
            contentOffset: { x: 0, y },
            contentSize: { width: 360, height: 1040 },
            layoutMeasurement: { width: 360, height: FRAME },
          },
        }),
      select: async (code: string, content: number) => {
        fireEvent.press(within(tree).getByText(`technologies.${code}`));
        fireEvent(view.getByTestId('sheet-handle').parent!, 'layout', layout(HANDLE));
        fireEvent(view.getByTestId('technology-sheet-content'), 'layout', layout(content));
        await settle();
      },
      close: async () => {
        act(() => useTechnologySelectionStore.getState().clearSelection());
        await settle();
      },
      current: () =>
        CATEGORY_ORDER.filter(
          (category) =>
            view.queryAllByRole('button', {
              name: `technology.category_${category}`,
              selected: true,
            }).length > 0,
        ),
    };
  }

  it('scrolls just enough for the card to end above the sheet, and marks its category', async () => {
    const { select, scrollTo, current } = open({ military_tech: { y: 400, height: 80 } });
    await select('military_tech', 276);

    // The sheet leaves 280 in view. The card ends at 488, plus the gap of 8.
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 216 }));
    expect(current()).toEqual(['military']);
  });

  /** Eight sections, 125 apart; `construction` is at 500. */
  const layoutSections = (view: ReturnType<typeof open>) =>
    CATEGORY_ORDER.forEach((category, index) => {
      let section = view.getAllByText(`technology.category_${category}`)[1]?.parent ?? null;
      while (section && !section.props['onLayout']) section = section.parent;
      fireEvent(section!, 'layout', {
        nativeEvent: { layout: { x: 0, y: index * 125, width: 328, height: 100 } },
      });
    });

  it('marks the category of a card that was already in view, until the player scrolls', async () => {
    const view = open({ construction_tech: { y: 530, height: 80 } });
    const { select, close, scroll, scrollTo, current, getAllByText } = view;
    layoutSections(view);
    scroll(360);
    const scrolled = current();
    expect(scrolled).not.toEqual(['construction']);

    await select('construction_tech', 276);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(current()).toEqual(['construction']);
    // The web reports the same place again when the scroll settles.
    scroll(360);
    expect(current()).toEqual(['construction']);

    scroll(290);
    expect(current()).not.toEqual(['construction']);
    fireEvent.press(getAllByText('technology.category_military')[0]!);
    expect(current()).toEqual(['military']);
    await close();
    expect(current()).toEqual(['military']);
  });

  it('keeps the mark while the sheet closes, even if the end is trimmed by a point', async () => {
    const view = open({ construction_tech: { y: 530, height: 80 } });
    const { select, close, scroll, scrollTo, current, endPadding } = view;
    layoutSections(view);
    scroll(OWN_END + 0.8);
    await select('construction_tech', 276);
    expect(current()).toEqual(['construction']);
    await close();
    expect(endPadding()).toBe(32);
    scroll(OWN_END);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(current()).toEqual(['construction']);
  });

  it('brings the chip of an opened card back into the strip, and closing leaves the strip alone', async () => {
    const view = open({ construction_tech: { y: 530, height: 80 } });
    const { select, close, current, settle, getAllByText } = view;
    layoutSections(view);
    fireEvent.press(getAllByText('technology.category_construction')[0]!);
    view.scroll(400);

    const strip = view
      .UNSAFE_getAllByType(ScrollView)
      .find((node) => within(node).queryByText('technology.category_siege') && node.props['horizontal'])!;
    const scrollStrip = jest.fn();
    Object.assign(strip.instance, { scrollTo: scrollStrip });
    fireEvent(strip, 'layout', layout(48));
    for (const category of CATEGORY_ORDER) {
      let label = getAllByText(`technology.category_${category}`)[0]?.parent ?? null;
      while (label && !label.props['onLayout']) label = label.parent;
      fireEvent(label!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 90, height: 20 } } });
    }
    await settle();
    expect(current()).toEqual(['construction']);
    scrollStrip.mockClear();

    await select('construction_tech', 276);
    expect(current()).toEqual(['construction']);
    expect(scrollStrip).toHaveBeenCalledTimes(1);
    await close();
    expect(scrollStrip).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['grows', 376],
    ['shrinks', 176],
  ])('does not pull the tree back when the sheet %s and the player had left the card', async (_case, content) => {
    const { select, scroll, scrollTo, settle, getByTestId } = open({
      military_tech: { y: 400, height: 80 },
    });
    await select('military_tech', 276);
    for (const y of [216, 600]) scroll(y);
    scrollTo.mockClear();

    fireEvent(getByTestId('technology-sheet-content'), 'layout', layout(content));
    await settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('shows the same card again when it is opened again', async () => {
    const { select, close, scroll, scrollTo } = open({ military_tech: { y: 400, height: 80 } });
    await select('military_tech', 276);
    scroll(216);
    await close();
    scroll(0);
    scrollTo.mockClear();
    await select('military_tech', 276);
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: 216 }));
  });

  it('stays where it is when the card is already in view', async () => {
    const { select, scrollTo } = open({ military_tech: { y: 100, height: 80 } });
    await select('military_tech', 276);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('follows a sheet that grows, and leaves the tree to the player otherwise', async () => {
    const { select, scrollTo, scroll, settle, getByTestId } = open({
      military_tech: { y: 150, height: 80 },
    });
    await select('military_tech', 276);
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent(getByTestId('technology-sheet-content'), 'layout', layout(376));
    await settle();
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 66 }));

    scrollTo.mockClear();
    scroll(0);
    await settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('keeps the card above the sheet when a notice takes height from the tree', async () => {
    const { select, scroll, scrollTo, resizeFrame } = open({
      military_tech: { y: 400, height: 80 },
    });
    await select('military_tech', 276);
    scroll(216);
    scrollTo.mockClear();

    await resizeFrame(FRAME - 60);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 276 }));
    scroll(276);

    // The notice leaves: the card is still in view.
    await resizeFrame(FRAME);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('does so too while the tree is still on its way to the card', async () => {
    const { select, scroll, scrollTo, resizeFrame } = open({
      military_tech: { y: 400, height: 80 },
    });
    await select('military_tech', 276);
    scroll(100);
    await resizeFrame(FRAME - 60);
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: 276 }));
  });

  it.each([
    ['past the card', [216, 600]],
    ['back before the tree got there', [100, 40]],
    ['without waiting for it', [600]],
  ])('leaves the tree where the player scrolled it: %s', async (_case, offsets) => {
    const { select, scroll, scrollTo, resizeFrame } = open({
      military_tech: { y: 400, height: 80 },
    });
    await select('military_tech', 276);
    offsets.forEach(scroll);
    scrollTo.mockClear();
    await resizeFrame(FRAME - 60);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not move for a shorter view with no sheet open', async () => {
    const { scrollTo, resizeFrame } = open({ military_tech: { y: 400, height: 80 } });
    await resizeFrame(FRAME - 60);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('gives the last card room to scroll, and takes it back once the tree is at its end', async () => {
    const { select, close, scroll, scrollTo, endPadding, current } = open({
      siege_tech: { y: 920, height: 80 },
    });
    scroll(OWN_END);
    await select('siege_tech', 276);
    expect(endPadding()).toBe(32 + 300);
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: 736 }));
    for (const y of [600, 736]) scroll(y);
    expect(current()).toEqual(['siege']);

    await close();
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ y: OWN_END }));
    // Taken away now, the tree would jump.
    expect(endPadding()).toBe(32 + 300);
    scroll(600);
    expect(endPadding()).toBe(32 + 300);
    scroll(OWN_END);
    expect(endPadding()).toBe(32);
    expect(current()).toEqual(['siege']);
  });

  it('closes without moving when the tree is within its own end', async () => {
    const { select, close, scroll, scrollTo, endPadding } = open({
      military_tech: { y: 400, height: 80 },
    });
    await select('military_tech', 276);
    scroll(216);
    scrollTo.mockClear();
    await close();
    expect(scrollTo).not.toHaveBeenCalled();
    expect(endPadding()).toBe(32);
  });

  it('brings the card under research back from the row above the tree', async () => {
    const { select, scroll, scrollTo, settle, getByTestId } = open({
      defense_tech: { y: 400, height: 80 },
    });
    await select('defense_tech', 276);
    scroll(700);
    scrollTo.mockClear();
    fireEvent.press(getByTestId('active-research'));
    await settle();
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 400 }));
  });

  it('brings the card of the closest research back from the same place', async () => {
    mockCity = { resources: { current: { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 } } };
    const { select, scroll, scrollTo, settle, getByTestId } = open(
      { military_tech: { y: 400, height: 80 } },
      { ...buildTreeData(), research: null },
    );
    await select('military_tech', 276);
    scroll(700);
    scrollTo.mockClear();
    fireEvent.press(getByTestId('idle-research'));
    await settle();
    mockCity = PLENTY;
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 400 }));
  });

  it('shows the top of a card that does not fit, and gives up when nothing is in view', () => {
    expect(offsetToReveal({ top: 400, bottom: 700 }, 0, 200, 8)).toBe(392);
    expect(offsetToReveal({ top: 400, bottom: 480 }, 0, -20, 8)).toBeNull();
    expect(offsetToReveal({ top: 4, bottom: 80 }, 40, 200, 8)).toBe(0);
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

describe('the screen reader around the sheet of a technology', () => {
  const focus: jest.SpyInstance = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  const serve = (research: ActiveResearch | null) => {
    mockTechnologyQueryState = {
      data: { ...buildTreeData(), research },
      dataUpdatedAt: Date.now(),
      isPending: false,
      error: null,
      refetch: jest.fn(),
    };
  };
  async function open() {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    const view = render(<TechnologyTreeScreen />);
    await act(async () => {});
    return view;
  }
  const close = (view: Awaited<ReturnType<typeof open>>) =>
    fireEvent.press(view.getByLabelText('common.close'));
  /** The title, the band, or the text of a card. */
  const focused = (view: Awaited<ReturnType<typeof open>>) =>
    focus.mock.calls.map(([target]) => {
      if (target.props.accessibilityRole === 'header') return 'title';
      if (target.props.testID) return target.props.testID;
      const [card] = view.UNSAFE_root.findAll(({ instance }) => instance === target);
      return within(card!).getByText(/^technologies/).props['children'];
    });

  beforeEach(() => {
    focus.mockClear();
    act(() => useTechnologySelectionStore.setState({ selectedTechnology: null }));
    serve(buildTreeData().research);
  });

  it('goes to the title and back to the card', async () => {
    const view = await open();
    fireEvent.press(view.getByText('technologies.siege_tech'));
    fireEvent(view.getByTestId('gorhom-bottom-sheet'), 'change', 0);
    expect(focused(view)).toEqual(['title']);
    close(view);
    expect(focused(view)).toEqual(['title', 'technologies.siege_tech']);
  });

  it('goes back to the band, or to the card once the band says something else', async () => {
    const view = await open();
    fireEvent.press(view.getByTestId('active-research'));
    close(view);
    expect(focused(view)).toEqual(['active-research']);

    fireEvent.press(view.getByTestId('active-research'));
    serve(null);
    view.rerender(<TechnologyTreeScreen />);
    close(view);
    expect(focused(view)).toEqual(['active-research', 'technologies.defense_tech']);
  });
});
