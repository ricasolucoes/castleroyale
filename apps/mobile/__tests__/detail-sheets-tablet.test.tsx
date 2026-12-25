import React, { type ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { configure, render, within } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import type { CitySlot, ResourceBundle, Technology } from '@castleroyale/contracts';

import { CitySlotDetailSheet } from '../src/features/city/components/CitySlotDetailSheet';
import { TechnologyDetailSheet } from '../src/features/technology/components/TechnologyDetailSheet';
import { WorldTileDetailSheet } from '../src/features/world/components/WorldTileDetailSheet';
import { ActionError } from '../src/shared/components/ActionError';
import { Badge } from '../src/shared/components/Badge';
import { Button } from '../src/shared/components/Button';
import { Timer } from '../src/shared/components/Timer';

// The stand-in BottomSheet carries `accessibilityViewIsModal`: see technology-cta.test.tsx.
configure({ defaultIncludeHiddenElements: true });

const PHONE = { width: 360, height: 800, scale: 2, fontScale: 1 };
const PHONE_ON_ITS_SIDE = { width: 915, height: 412, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = TABLET;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key, locale: 'en' }),
}));

jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { __esModule: true, default: View, BottomSheetScrollView: View };
});

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    MaterialCommunityIcons: ({ name, size }: { name: string; size: number }) => (
      <View testID={`icon-${name}`} style={{ width: size }} />
    ),
  };
});

jest.mock('../src/features/world/components/CastleFigure', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { CastleFigure: () => <View testID="castle" /> };
});

const mockOrder = {
  mutate: jest.fn(),
  reset: jest.fn(),
  isPending: false,
  error: new Error('offline'),
  variables: 'farm',
  context: { sentOffline: false },
};
jest.mock('../src/features/technology/api/useResearchTechnology', () => ({
  useResearchTechnology: () => ({ ...mockOrder, variables: 'supply' }),
}));
jest.mock('../src/features/city/api/useUpgradeBuilding', () => ({
  useUpgradeBuilding: () => mockOrder,
}));

const NOTHING = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 } as ResourceBundle;
const COST = { ...NOTHING, wood: 120, stone: 60 };

function technologySheet(overrides: Partial<Technology> = {}) {
  const logistics = { code: 'logistics', name_key: 'logistics', category: 'logistics', level: 2 };
  const technology = {
    code: 'supply',
    name_key: 'supply',
    description_key: 'supply_desc',
    category: 'logistics',
    prerequisites: [{ code: 'logistics', level: 2 }],
    level: 0,
    max_level: 3,
    next_level: { cost: COST, research_time_seconds: 80, effects: [] },
    ...overrides,
  } as unknown as Technology;
  return (
    <TechnologyDetailSheet
      technology={technology}
      technologyByCode={new Map([['logistics', logistics as unknown as Technology]])}
      activeResearch={null}
      clockSkewMs={0}
      resources={NOTHING}
      open
      onClose={jest.fn()}
    />
  );
}

function slotSheet(
  overrides: Partial<NonNullable<CitySlot['building']>> = {},
  queue: Partial<ComponentProps<typeof CitySlotDetailSheet>> = {},
) {
  const building = {
    code: 'farm',
    name_key: 'buildings.farm',
    category: 'economy',
    level: 1,
    max_level: 3,
    next_level_cost: COST,
    build_time_seconds: 35,
    ...overrides,
  };
  return (
    <CitySlotDetailSheet
      slot={{ building } as unknown as CitySlot}
      construction={null}
      clockSkewMs={0}
      resources={NOTHING}
      activeConstructions={0}
      queueLimit={4}
      open
      onClose={jest.fn()}
      onConstructionFinish={jest.fn()}
      {...queue}
    />
  );
}

function tileSheet(isPlayerCity = true) {
  return (
    <WorldTileDetailSheet
      tile={{ id: '1', region_id: 'r', x: 10, y: 20, terrain: 'forest' }}
      status="ready"
      open
      city={{ id: 'c', name_key: 'aurora', x: 10, y: 20, is_player_city: isPlayerCity }}
      distance={0}
      onClose={jest.fn()}
      onRetry={jest.fn()}
      onReset={jest.fn()}
      onEnterCity={jest.fn()}
    />
  );
}

/** Every text and image name of the sheet, in the order the tree holds them. */
function readingOrder(node: unknown): string[] {
  // The stop between a name and what it opens is not a text of its own.
  if (typeof node === 'string') return /\w/.test(node) ? [node] : [];
  if (Array.isArray(node)) return node.flatMap(readingOrder);
  if (!node || typeof node !== 'object') return [];
  const { props, children } = node as {
    props: { accessibilityLabel?: string };
    children: unknown;
  };
  return [...(props.accessibilityLabel ? [props.accessibilityLabel] : []), ...readingOrder(children)];
}

const SHEETS = [
  ['technology', technologySheet, 'technology.cannot_afford', 24],
  ['city slot', slotSheet, 'building.cannot_afford', 24],
  // Its title stands in the first column, over little text: there is height for one size more.
  ['world tile', tileSheet, 'world.enter_city', 32],
] as const;

describe.each(SHEETS)('%s sheet', (name, sheet, button, titleSize) => {
  beforeEach(() => {
    mockWindow = TABLET;
  });

  it('stands in two columns on a tablet, with the button last in the second', () => {
    const { getByTestId } = render(sheet());
    const columns = getByTestId('sheet-columns');
    expect(columns).toHaveStyle({ flexDirection: 'row' });
    expect(columns.children).toHaveLength(2);

    const second = columns.children[1];
    if (!second || typeof second === 'string') throw new Error('no second column');
    const actions = within(second).getByTestId('sheet-actions');
    expect(within(actions).getByText(button)).toBeTruthy();
    // Held at the bottom, with the reason right above it, and never a strip across the sheet.
    expect(StyleSheet.flatten(second.props['style'])).toMatchObject({ justifyContent: 'flex-end' });
    expect(actions).toHaveStyle({ maxWidth: 384 });
    // As large as the text around it.
    expect(within(actions).getByText(button)).toHaveStyle({ fontSize: 18, fontWeight: '500' });
  });

  it('has a larger title and way out on a tablet', () => {
    const { getByRole, getByTestId } = render(sheet());
    expect(getByRole('header')).toHaveStyle({ fontSize: titleSize });
    expect(getByTestId('icon-close')).toHaveStyle({ width: 32 });
  });

  it('goes back to one column when enlarged text would not fit two', () => {
    mockWindow = { ...TABLET, fontScale: 2 };
    expect(render(sheet()).getByTestId('sheet-columns')).not.toHaveStyle({ flexDirection: 'row' });
  });

  it.each([
    ['a phone', PHONE],
    ['a phone on its side', PHONE_ON_ITS_SIDE],
  ])('keeps the sizes and the single column of %s', (_device, window) => {
    mockWindow = window;
    const { getByRole, getByTestId, getByText, queryByTestId } = render(sheet());
    expect(queryByTestId('sheet-columns')).toBeNull();
    expect(queryByTestId('sheet-actions')).toBeNull();
    expect(getByRole('header')).toHaveStyle({ fontSize: 18 });
    expect(getByText(button)).toHaveStyle({ fontSize: 14, fontWeight: '500' });
    expect(getByTestId('icon-close')).toHaveStyle({ width: 24 });
  });

  it('is read in the same order on both', () => {
    const tablet = readingOrder(render(sheet()).toJSON());
    mockWindow = PHONE;
    const phone = readingOrder(render(sheet()).toJSON());
    // Beside both columns of a tile, the way out is read after them.
    const isCloseLast = name === 'world tile';
    expect(tablet).toEqual(
      isCloseLast ? [...phone.filter((said) => said !== 'common.close'), 'common.close'] : phone,
    );
    expect(tablet.length).toBeGreaterThan(4);
  });
});

describe('the building in the slot sheet', () => {
  // Without a height of its own it takes the file's, 1024. The stand-in file is square.
  it.each([
    ['a tablet', TABLET, { width: '50%' as const, maxWidth: 144, height: 'auto' as const, aspectRatio: 1 }],
    ['a phone', PHONE, { width: 100, height: 100 }],
  ])('has a set size on %s', (_device, window, size) => {
    mockWindow = window;
    const { getByLabelText } = render(slotSheet());
    expect(getByLabelText('city.building_image_accessibility')).toHaveStyle(size);
  });

  it.each([
    ['a tablet, at the top of its column', TABLET, 'flex-start'],
    ['a phone, centred on the art', PHONE, 'center'],
  ] as const)('has the level beside it on %s', (_where, window, alignItems) => {
    mockWindow = window;
    const art = render(slotSheet()).getByLabelText('city.building_image_accessibility');
    expect(art.parent?.parent).toHaveStyle({ flexDirection: 'row', alignItems });
  });

  it('never climbs over the close button on a phone', () => {
    mockWindow = PHONE;
    const { getByLabelText } = render(slotSheet());
    // Drawn after the header and as wide: what it covers there, it takes the touch from.
    let row = getByLabelText('city.building_image_accessibility').parent;
    while (row && StyleSheet.flatten(row.props['style'])?.marginTop === undefined) row = row.parent;
    let body = getByLabelText('common.close').parent;
    while (body && StyleSheet.flatten(body.props['style'])?.paddingBottom === undefined) body = body.parent;
    const { marginTop } = StyleSheet.flatten(row!.props['style']);
    expect(StyleSheet.flatten(body!.props['style']).gap + marginTop).toBeGreaterThanOrEqual(0);
  });
});

describe('the label column', () => {
  /** Where the value beside a label starts, given a label no wider than its column. */
  function valueStart(label: ReactTestInstance): number {
    let row = label.parent;
    while (row && StyleSheet.flatten(row.props['style'])?.flexDirection !== 'row') row = row.parent;
    const { gap, columnGap } = StyleSheet.flatten(row!.props['style']);
    return Number(StyleSheet.flatten(label.props['style']).minWidth ?? 0) + Number(gap ?? columnGap);
  }

  it.each([
    // "Queue free in", the longest label, is 89pt wide on a phone and 111 on a tablet.
    ['a phone', PHONE, 89, 96],
    ['a tablet', TABLET, 111, 120],
  ])('starts cost, time and queue timer at one edge on %s', (_device, window, label, start) => {
    mockWindow = window;
    const { getByText } = render(
      slotSheet({}, { activeConstructions: 4, queueFreeAt: Date.now() + 60_000 }),
    );
    const labels = ['progression.cost', 'progression.duration', 'technology.queue_free_in'];
    expect(labels.map((key) => valueStart(getByText(key)))).toEqual([start, start, start]);
    expect(StyleSheet.flatten(getByText(labels[2]!).props['style']).minWidth).toBeGreaterThan(label);
  });

  it.each([
    // "Você tem" is the longest one without a timer.
    ['a phone', PHONE, 63.1, 76],
    ['a tablet', TABLET, 80.7, 92],
  ])('holds what there is beside the cost on %s', (_device, window, label, start) => {
    mockWindow = window;
    for (const sheet of [slotSheet(), technologySheet()]) {
      const { getByText, unmount } = render(sheet);
      const labels = ['cost', 'owned', 'missing', 'duration'].map((key) => getByText(`progression.${key}`));
      expect(labels.map(valueStart)).toEqual([start, start, start, start]);
      expect(StyleSheet.flatten(labels[1]!.props['style']).minWidth).toBeGreaterThan(label);
      expect(getByText('resources.wood 0 · resources.stone 0')).toBeTruthy();
      unmount();
    }
  });

  it('stays narrow on a phone without a queue timer', () => {
    mockWindow = PHONE;
    for (const sheet of [slotSheet(), technologySheet()]) {
      const { getByText, unmount } = render(sheet);
      expect(valueStart(getByText('progression.cost'))).toBe(76);
      unmount();
    }
  });
});

describe('a sheet with a single block', () => {
  beforeEach(() => {
    mockWindow = TABLET;
    mockOrder.variables = 'other';
  });
  afterEach(() => {
    mockOrder.variables = 'farm';
  });

  it('leaves no empty column beside it', () => {
    const { getByTestId } = render(slotSheet({ level: 3 }));
    expect(getByTestId('sheet-columns').children).toHaveLength(1);
  });
});

it.each([
  ['a tablet', TABLET, 16],
  ['a phone', PHONE, 12],
])('sizes the badge of the last level for %s', (_device, window, fontSize) => {
  mockWindow = window;
  const { getByText, unmount } = render(slotSheet({ level: 3 }));
  expect(getByText('building.max_level')).toHaveStyle({ fontSize });
  unmount();
  expect(render(technologySheet({ level: 3 })).getByText('technology.max_level')).toHaveStyle({
    fontSize,
  });
});

describe('the two columns of a tile', () => {
  const columnsOf = (sheet: ReturnType<typeof tileSheet>) =>
    render(sheet).getByTestId('sheet-columns').children as ReactTestInstance[];
  const flexOf = (column: ReactTestInstance) => StyleSheet.flatten(column.props['style']).flex;

  it.each([
    ['820 wide', TABLET],
    ['744 wide', { ...TABLET, width: 744, height: 1133 }],
  ])('have whose city and where, then the ground, %s', (_width, window) => {
    mockWindow = window;
    const [first, second] = columnsOf(tileSheet(false));
    expect(within(first!).getByRole('header')).toHaveTextContent('world.other_city');
    expect(within(first!).getByTestId('castle')).toBeTruthy();
    expect(within(first!).getByText('world.coordinates')).toBeTruthy();
    expect(within(first!).queryByText(/^world\.(terrain|city_no_actions)/)).toBeNull();
    expect(
      within(second!)
        .getAllByText(/^world\./)
        .map((text) => text.props['children']),
    ).toEqual(['world.terrain_name_forest', 'world.terrain_desc_forest', 'world.city_no_actions']);
  });

  it('give a long name two thirds, and your own city half', () => {
    mockWindow = TABLET;
    expect(columnsOf(tileSheet(false)).map(flexOf)).toEqual([2, 1]);
    expect(columnsOf(tileSheet(true)).map(flexOf)).toEqual([1, 1]);
  });

  it.each([
    ['enlarged text', { ...TABLET, fontScale: 2 }],
    ['a small tablet', { ...TABLET, width: 600, height: 960 }],
  ])('become one under the usual title with %s', (_what, window) => {
    mockWindow = window;
    const { getByRole, getByTestId } = render(tileSheet(false));
    const columns = getByTestId('sheet-columns');
    expect(getByRole('header')).toHaveStyle({ fontSize: 24 });
    expect(within(columns).queryByRole('header')).toBeNull();
    expect(columns.children).toHaveLength(1);
  });
});

describe('text of the sheets', () => {
  it('goes one size up on a tablet, in its own weight', () => {
    mockWindow = TABLET;
    const { getByText } = render(technologySheet());
    expect(getByText('progression.cost')).toHaveStyle({ fontSize: 18, fontWeight: '500' });
    expect(getByText('technology.requirement_level')).toHaveStyle({ fontSize: 16 });
    expect(getByText('00:01:20')).toHaveStyle({ fontSize: 18, fontVariant: ['tabular-nums'] });
    expect(getByText('order.unconfirmed')).toHaveStyle({ fontSize: 18, fontWeight: '500' });
  });

  it('keeps every size on a phone', () => {
    mockWindow = PHONE;
    const { getByText } = render(technologySheet());
    expect(getByText('progression.cost')).toHaveStyle({ fontSize: 14, fontWeight: '500' });
    expect(getByText('technology.requirement_level')).toHaveStyle({ fontSize: 12 });
    expect(getByText('00:01:20')).toHaveStyle({ fontSize: 16 });
    expect(getByText('order.unconfirmed')).toHaveStyle({ fontSize: 14 });
  });

  it('leaves the timers and errors of other screens alone on a tablet', () => {
    mockWindow = TABLET;
    const { getByText } = render(
      <>
        <ActionError message="refused" />
        <Timer targetTimestamp={0} />
        <Button title="go" />
        <Badge label="full" />
      </>,
    );
    expect(StyleSheet.flatten(getByText('refused').props['style']).fontSize).toBe(14);
    expect(StyleSheet.flatten(getByText('00:00:00').props['style']).fontSize).toBe(16);
    expect(StyleSheet.flatten(getByText('go').props['style']).fontSize).toBe(14);
    expect(StyleSheet.flatten(getByText('full').props['style']).fontSize).toBe(12);
  });
});
