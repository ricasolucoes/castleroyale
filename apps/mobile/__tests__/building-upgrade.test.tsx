import React from 'react';
import { configure, fireEvent, render } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CitySlot, Construction, ResourceBundle } from '@castleroyale/contracts';
import { CATALOGUES, SUPPORTED_LOCALES } from '@castleroyale/localization';

import { ApiError } from '../src/api/client';
import { CitySlotDetailSheet } from '../src/features/city/components/CitySlotDetailSheet';

// Same mock artifact as city-scene.test.tsx: the stand-in BottomSheet always
// carries `accessibilityViewIsModal`, so queries must opt back into the tree.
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

// The mutation is stubbed per test so its state (idle / pending / errored) is
// controllable without a QueryClientProvider or a network layer. The real one
// is in orders.test.tsx.
const mockMutate = jest.fn();
const idle = {
  mutate: mockMutate,
  reset: jest.fn(),
  isPending: false,
  error: null as unknown,
  variables: 'farm',
  context: { sentOffline: false },
  trustedCityAt: 1 as number | null,
  isRereading: false,
  reread: jest.fn(),
};
let mockUpgradeState = idle;

jest.mock('../src/features/city/api/useUpgradeBuilding', () => ({
  useUpgradeBuilding: () => mockUpgradeState,
}));

function buildSlot(overrides: Partial<NonNullable<CitySlot['building']>> = {}): CitySlot {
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
      ...overrides,
    },
  } as unknown as CitySlot;
}

const AFFORDABLE: ResourceBundle = {
  food: 500,
  wood: 500,
  stone: 500,
  iron: 0,
  gold: 0,
} as unknown as ResourceBundle;

function renderSheet(props: {
  slot?: CitySlot;
  construction?: Construction | null;
  resources?: ResourceBundle;
  activeConstructions?: number;
  queueLimit?: number;
  receivedAt?: number;
  onClose?: () => void;
}) {
  return render(
    <CitySlotDetailSheet
      slot={props.slot ?? buildSlot()}
      construction={props.construction ?? null}
      clockSkewMs={0}
      receivedAt={props.receivedAt ?? 0}
      resources={props.resources ?? AFFORDABLE}
      activeConstructions={props.activeConstructions ?? 0}
      queueLimit={props.queueLimit ?? 4}
      open
      onClose={props.onClose ?? jest.fn()}
      onConstructionFinish={jest.fn()}
    />,
  );
}

describe('building upgrade CTA', () => {
  beforeEach(() => {
    mockMutate.mockClear();
    mockUpgradeState = idle;
  });

  it('offers the upgrade when the server snapshot covers the cost', () => {
    const { getByText } = renderSheet({});

    expect(getByText('building.upgrade')).toBeTruthy();
    fireEvent.press(getByText('building.upgrade'));
    expect(mockMutate).toHaveBeenCalledWith('farm');
  });

  it('refuses on the snapshot, not the ticking bar', () => {
    const short = { ...AFFORDABLE, wood: 100 } as unknown as ResourceBundle;
    const { getByText, queryByText, rerender } = renderSheet({ resources: short });

    expect(getByText('building.cannot_afford')).toBeTruthy();
    expect(queryByText('building.upgrade')).toBeNull();
    fireEvent.press(getByText('building.cannot_afford'));
    expect(mockMutate).not.toHaveBeenCalled();

    // Capacity and rate are what the resource bar interpolates between polls.
    // Neither may reach the affordability decision — only `current` may.
    rerender(
      <CitySlotDetailSheet
        slot={buildSlot()}
        construction={null}
        clockSkewMs={0}
        resources={short}
        activeConstructions={0}
        queueLimit={4}
        open
        onClose={jest.fn()}
        onConstructionFinish={jest.fn()}
      />,
    );

    expect(getByText('building.cannot_afford')).toBeTruthy();
    expect(queryByText('building.upgrade')).toBeNull();
  });

  it('says what there is of each lacking resource, and the sum closes', () => {
    const cost = { food: 1960, wood: 12_340, stone: 2300, iron: 1100, gold: 0 };
    const owned = { food: 1961, wood: 10_380, stone: 2300, iron: 0, gold: 7 };
    const { getByText, getByLabelText } = renderSheet({
      slot: buildSlot({ next_level_cost: cost as unknown as ResourceBundle }),
      resources: owned as unknown as ResourceBundle,
    });

    // Only what is lacking, and a zero is said too.
    const have = 'resources.wood 10.380 · resources.iron 0';
    const lacks = 'resources.wood 1.960 · resources.iron 1.100';
    expect(getByText('progression.owned')).toBeTruthy();
    expect(getByText('progression.missing')).toBeTruthy();
    expect(getByText(have)).toBeTruthy();
    expect(getByText(lacks)).toBeTruthy();
    expect(owned.wood + 1960).toBe(cost.wood);
    // Heard in the same order.
    const spoken = getByLabelText(/progression\.owned/).props['accessibilityLabel'];
    expect(spoken).toContain(`progression.owned: ${have}. progression.missing: ${lacks}. `);
  });

  it('makes up for the line of what there is with the space between the rows', () => {
    const covered = renderSheet({});
    expect(covered.getByLabelText(/progression\.cost/)).toHaveStyle({ gap: 8 });
    covered.unmount();

    const lacking = renderSheet({ resources: { ...AFFORDABLE, wood: 0 } });
    expect(lacking.getByLabelText(/progression\.cost/)).toHaveStyle({ gap: 4 });
  });

  it('says nothing of what there is when nothing is lacking', () => {
    const { queryByText, queryByLabelText } = renderSheet({});
    expect(queryByText('progression.owned')).toBeNull();
    expect(queryByLabelText(/progression\.owned/)).toBeNull();
  });

  it.each(SUPPORTED_LOCALES)('has the label of what there is written in %s', (locale) => {
    expect(CATALOGUES[locale].progression.owned.trim()).toBeTruthy();
  });

  it('says the queue is full before it says anything else about affordability', () => {
    const { getByText, queryByText } = renderSheet({
      activeConstructions: 4,
      queueLimit: 4,
    });

    expect(getByText('building.queue_full')).toBeTruthy();
    expect(queryByText('building.upgrade')).toBeNull();
    expect(queryByText('building.cannot_afford')).toBeNull();
  });

  it('shows only a max-level badge at max level', () => {
    const { getByLabelText, getByText, queryByText, queryAllByRole } = renderSheet({
      slot: buildSlot({ level: 3, max_level: 3 }),
    });

    expect(getByText('building.max_level')).toBeTruthy();
    expect(queryByText('building.upgrade')).toBeNull();
    expect(queryByText('building.cannot_afford')).toBeNull();
    expect(queryByText('building.queue_full')).toBeNull();
    // Only the way out: there is nothing left to do here.
    expect(queryAllByRole('button')).toHaveLength(1);
    expect(getByLabelText('common.close')).toBeTruthy();
  });

  it('shows the timer and no button while this building is under construction', () => {
    const now = Date.now();
    const { getByText, queryByText } = renderSheet({
      construction: {
        id: 'order-1',
        building_code: 'farm',
        target_level: 2,
        started_at: new Date(now - 5_000).toISOString(),
        finishes_at: new Date(now + 20_000).toISOString(),
      } as unknown as Construction,
    });

    expect(queryByText('building.upgrade')).toBeNull();
    expect(getByText(/^\d{2}:\d{2}:\d{2}$/)).toBeTruthy();
  });

  it('swaps the label while the mutation is in flight', () => {
    mockUpgradeState = { ...idle, isPending: true };
    const { getByLabelText, getByText, queryByText } = renderSheet({});

    expect(getByText('building.upgrading')).toBeTruthy();
    expect(getByLabelText(/^building\.upgrade_accessible/)).toBeBusy();
    expect(queryByText('building.upgrade')).toBeNull();

    fireEvent.press(getByText('building.upgrading'));
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it('renders localized copy for a server refusal and keeps the sheet open', () => {
    mockUpgradeState = {
      ...idle,
      error: new ApiError(400, {
        error: { code: 'BUILD_QUEUE_FULL', message: 'x', retryable: false },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any),
    };

    const { getByText } = renderSheet({});

    expect(getByText('errors.BUILD_QUEUE_FULL')).toBeTruthy();
    expect(getByText('order.refused')).toBeTruthy();
    // The sheet did not dismiss — the building it describes is still on screen.
    expect(getByText('buildings.farm')).toBeTruthy();
  });

  it('does not deny an order that got no answer', () => {
    mockUpgradeState = { ...idle, error: new Error('offline') };

    const { getByText } = renderSheet({});

    expect(getByText('order.cause_unreachable')).toBeTruthy();
    expect(getByText('order.unconfirmed')).toBeTruthy();
  });

  it('shows the queue in doubt only from the reading the cache trusts', () => {
    mockUpgradeState = { ...idle, error: new Error('offline'), trustedCityAt: 2 };
    expect(renderSheet({ receivedAt: 2 }).getByTestId('sheet-queue')).toBeTruthy();
    // The cache already has the reread, these props do not.
    expect(renderSheet({ receivedAt: 1 }).queryByTestId('sheet-queue')).toBeNull();

    mockUpgradeState = { ...mockUpgradeState, trustedCityAt: null };
    expect(renderSheet({ receivedAt: 2 }).queryByTestId('sheet-queue')).toBeNull();
    mockUpgradeState = { ...idle, trustedCityAt: 2 };
    expect(renderSheet({ receivedAt: 2 }).queryByTestId('sheet-queue')).toBeNull();
  });

  it('offers the reading instead of the order while the order is in doubt', () => {
    const doubt = { ...idle, error: new Error('offline'), trustedCityAt: null, reread: jest.fn() };
    mockUpgradeState = doubt;
    const { getAllByRole, getByRole, queryByText, unmount } = renderSheet({ receivedAt: 1 });

    // Its name is its text, and it takes the order's place: the other button closes the sheet.
    fireEvent.press(getByRole('button', { name: 'order.check_queue' }));
    expect(doubt.reread).toHaveBeenCalledTimes(1);
    expect(mockMutate).not.toHaveBeenCalled();
    expect(queryByText('building.upgrade')).toBeNull();
    expect(getAllByRole('button')).toHaveLength(2);
    unmount();

    mockUpgradeState = { ...doubt, isRereading: true };
    const rereading = renderSheet({ receivedAt: 1 });
    const busy = rereading.getByRole('button', { name: 'order.check_queue' });
    expect(busy).toBeBusy();
    fireEvent.press(busy);
    expect(doubt.reread).toHaveBeenCalledTimes(1);
    rereading.unmount();

    mockUpgradeState = { ...doubt, trustedCityAt: 1 };
    const settled = renderSheet({ receivedAt: 1 });
    expect(settled.getByText('building.upgrade')).toBeTruthy();
    // The cause stays, and what became of the order is known now.
    expect(settled.getByLabelText('order.cause_unreachable. order.not_queued')).toBeTruthy();
    expect(settled.queryByText('order.unconfirmed')).toBeNull();
  });

  it('keeps the way to the research in the academy while its order is in doubt', () => {
    mockUpgradeState = {
      ...idle,
      variables: 'academy',
      error: new Error('offline'),
      trustedCityAt: null,
    };
    const { getByText } = renderSheet({ slot: buildSlot({ code: 'academy' }) });
    expect(getByText('order.check_queue')).toBeTruthy();
    expect(getByText('city.open_research')).toBeTruthy();
  });

  it('puts the scaffold around the picture of a building under construction only', () => {
    const idleSheet = renderSheet({});
    expect(idleSheet.queryAllByTestId(/^scaffold-/)).toHaveLength(0);
    const name = idleSheet.getByRole('image').props['accessibilityLabel'];
    idleSheet.unmount();

    const { getAllByTestId, getByRole } = renderSheet({
      construction: {
        id: 'order-1',
        building_code: 'farm',
        target_level: 2,
        started_at: new Date().toISOString(),
        finishes_at: new Date(Date.now() + 20_000).toISOString(),
      } as unknown as Construction,
    });
    expect(getAllByTestId(/^scaffold-/)).toHaveLength(2);
    expect(getByRole('image').props['accessibilityLabel']).toBe(name);
  });

  it('titles the sheet with the building, once, and closes from the header', () => {
    const onClose = jest.fn();
    const { getAllByText, getByLabelText, getByText } = renderSheet({ onClose });

    expect(getAllByText('buildings.farm')).toHaveLength(1);
    expect(getByText('progression.level_of {"level":1,"max":3}')).toBeTruthy();
    fireEvent.press(getByLabelText('common.close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('names each resource it is short of, and by how much', () => {
    const { getByText, getAllByTestId } = renderSheet({
      resources: { ...AFFORDABLE, wood: 100, stone: 59 } as unknown as ResourceBundle,
    });

    expect(getByText('resources.wood 20 · resources.stone 1')).toBeTruthy();
    expect(getAllByTestId('icon-alert-circle-outline')).toHaveLength(2);
  });

  it('writes a cost in full, on the sheet and for a screen reader', () => {
    const cost = { food: 1960, wood: 12_340, stone: 0, iron: 0, gold: 0 };
    const view = renderSheet({
      slot: buildSlot({ next_level_cost: cost }),
      resources: { ...AFFORDABLE, food: 1960, wood: 12_340 } as unknown as ResourceBundle,
    });
    const [food, wood] = view.getAllByText(/^(1.960|12.340)$/).map((node) => node.props['children']);
    expect([food, wood]).toEqual(['1.960', '12.340']);
    expect(view.getByLabelText(/resources\.food 1\.960 · resources\.wood 12\.340/)).toBeTruthy();
    expect(view.queryByText(/K$/)).toBeNull();
  });

  it('says which level is under construction', () => {
    const now = Date.now();
    const { getByText, getByRole } = renderSheet({
      construction: {
        id: 'order-1',
        building_code: 'farm',
        target_level: 2,
        started_at: new Date(now - 60_000).toISOString(),
        finishes_at: new Date(now + 20_000).toISOString(),
      } as unknown as Construction,
    });

    expect(getByText('building.upgrading_to {"level":2}')).toBeTruthy();
    expect(getByText('city.construction_finish')).toBeTruthy();
    expect(getByText('75%')).toBeTruthy();
    expect(getByRole('progressbar')).toHaveAccessibilityValue({ min: 0, max: 100, now: 75 });
  });

  it('announces a refusal as an alert', () => {
    mockUpgradeState = { ...idle, error: new Error('offline') };

    expect(renderSheet({}).getByRole('alert')).toBeTruthy();
  });

  it('translates every building category of the game data in every locale', () => {
    const schema = JSON.parse(
      readFileSync(
        join(__dirname, '../../../packages/game-data/schema/buildings.schema.json'),
        'utf8',
      ),
    );
    const categories: string[] = schema.$defs.building.properties.category.enum;
    expect(categories).toContain('economy');

    for (const locale of SUPPORTED_LOCALES) {
      const building: Record<string, string> = CATALOGUES[locale].building;
      expect(categories.filter((category) => !building[`category_${category}`]?.trim())).toEqual([]);
    }

    expect(
      renderSheet({}).getByText('city.slot_category {"category":"building.category_economy"}'),
    ).toBeTruthy();
  });

  it('never colours a normal ceiling as danger', () => {
    const source = readFileSync(
      join(__dirname, '../src/features/city/components/CitySlotDetailSheet.tsx'),
      'utf8',
    );

    // Losing a race against another device, or simply not having saved up yet,
    // is not destructive. Red is reserved for destruction.
    expect(source).not.toContain('theme.color.danger');
    expect(source).not.toContain('variant="danger"');
    // Affordability is decided on the server snapshot alone — the interpolated
    // bar must never reach this decision.
    expect(source).not.toContain('interpolateResources');
  });
});
