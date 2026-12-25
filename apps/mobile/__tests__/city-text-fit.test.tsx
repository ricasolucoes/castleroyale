import React from 'react';
import { StyleSheet } from 'react-native';
import { configure, fireEvent, render, renderHook, within } from '@testing-library/react-native';
import type { CitySlot as CitySlotData, Construction } from '@castleroyale/contracts';
import { CATALOGUES, SUPPORTED_LOCALES, type Locale } from '@castleroyale/localization';

import { usePlotCaption } from '../src/features/city/components/CitySlot';
import { ConstructionQueueStrip } from '../src/features/city/components/ConstructionQueueStrip';
import { computeCityLayout } from '../src/features/city/rendering/grid';

configure({ defaultIncludeHiddenElements: true });

const PHONE = { width: 360, height: 800, scale: 2, fontScale: 1 };
const TABLET = { width: 820, height: 1180, scale: 2, fontScale: 1 };
let mockWindow = PHONE;
let mockLocale: Locale = 'en';
const mockCatalogues = CATALOGUES as unknown as Record<
  Locale,
  Record<string, Record<string, string>>
>;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

jest.mock('../src/i18n/useTranslation', () => ({
  useTranslation: () => ({
    locale: mockLocale,
    t: (key: string, params: Record<string, string | number> = {}) => {
      const [group, name] = key.split('.') as [string, string];
      const text = mockCatalogues[mockLocale][group]?.[name];
      return text?.replace(/\{(\w+)\}/g, (_, param: string) => String(params[param])) ?? key;
    },
  }),
}));

jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const CODES = Object.keys(CATALOGUES.en.buildings);

afterEach(() => {
  mockWindow = PHONE;
  mockLocale = 'en';
});

describe('the name on a tablet plate', () => {
  type Building = NonNullable<CitySlotData['building']>;
  const measureAt = (width: number) => {
    mockWindow = { ...TABLET, width };
    return renderHook(() => usePlotCaption(width / 4)).result.current;
  };
  const building = (code: string) =>
    ({ code, name_key: `buildings.${code}`, level: 2 }) as unknown as Building;
  const IDLE = { isBuilding: false, isShort: false };

  it.each(SUPPORTED_LOCALES)('goes one size up on one line, whatever the building, in %s', (locale) => {
    mockLocale = locale;
    const measure = measureAt(820);
    for (const code of CODES) {
      const { nameVariant, caption, plate } = measure(building(code), IDLE);
      expect(nameVariant).toBe('heading');
      expect(caption.scale).toBe(1);
      expect(caption.text).not.toContain('\n');
      // A line of `body` and the padding: as tall as it was.
      expect(plate.height).toBe(28);
    }
  });

  it('keeps the countdown beside the name, at a smaller size where the larger one has no room', () => {
    mockLocale = 'pt-BR';
    const measure = measureAt(820);
    const underWay = (code: string) => measure(building(code), { ...IDLE, isBuilding: true });
    expect(underWay('marketplace')).toMatchObject({
      nameVariant: 'heading',
      caption: { isInline: true },
      plate: { height: 28 },
    });
    expect(underWay('warehouse')).toMatchObject({
      nameVariant: 'body',
      caption: { isInline: true },
      plate: { height: 28 },
    });
  });

  it.each(SUPPORTED_LOCALES)('takes no height from the pictures, and keeps the plates apart, in %s', (locale) => {
    mockLocale = locale;
    const measure = measureAt(820);
    // Every name in every place of a row, each beside a building under way.
    for (let shift = 0; shift < CODES.length; shift += 1) {
      const plates = CODES.map(
        (_, index) =>
          measure(building(CODES[(index + shift) % CODES.length]!), {
            ...IDLE,
            isBuilding: index % 6 === 1,
          }).plate,
      );
      const layout = computeCityLayout({
        width: 820,
        visibleHeight: 964,
        plates,
        hasPalace: true,
        gap: { rows: 12, wall: 4 },
        minTouchTarget: 44,
      })!;
      expect(layout.scrolls).toBe(false);
      layout.plots.slice(1).forEach((plot, index) => {
        const before = layout.plots[index]!;
        if (before.base !== plot.base) return;
        const gap =
          plot.plateX - plates[index + 1]!.width / 2 - (before.plateX + plates[index]!.width / 2);
        expect(gap).toBeGreaterThanOrEqual(4 - 1e-6);
      });
    }
  });
});

describe('the names in the queue', () => {
  function queueAt(window: typeof PHONE, codes: string[], row?: number) {
    mockWindow = window;
    const now = Date.now();
    const view = render(
      <ConstructionQueueStrip
        constructions={codes.map(
          (code) =>
            ({
              building_code: code,
              started_at: new Date(now - 1000).toISOString(),
              finishes_at: new Date(now + 60_000).toISOString(),
            }) as unknown as Construction,
        )}
        queueLimit={4}
        idleHint="ready"
        closestUpgrade={null}
        slotForBuildingCode={() => null}
        nameKeyForBuildingCode={(code) => `buildings.${code}`}
        clockSkewMs={0}
        onSelectSlot={jest.fn()}
      />,
    );
    if (row !== undefined) {
      const { queue_accessibility: label } = CATALOGUES[mockLocale].city;
      fireEvent(
        view.getByLabelText(label.replace('{active}', String(codes.length)).replace('{max}', '4')),
        'layout',
        { nativeEvent: { layout: { width: row, height: 56, x: 0, y: 0 } } },
      );
    }
    return view;
  }
  const sizeOf = (node: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(node.props['style'] as object) as { fontSize: number; fontWeight: string };

  it('writes the short name at 320, and the full one stays for the screen reader', () => {
    const view = queueAt({ ...PHONE, width: 320, height: 693 }, ['farm', 'marketplace']);
    const pip = within(view.getByLabelText('Marketplace, under construction'));
    expect(pip.getByText('Market')).toHaveStyle({ fontSize: 12 });
    expect(view.getByText('Farm')).toBeTruthy();
  });

  it.each(SUPPORTED_LOCALES)('keeps every full name at 360 and 412, at its size, in %s', (locale) => {
    mockLocale = locale;
    for (const width of [360, 412]) {
      for (const code of CODES) {
        const view = queueAt({ ...PHONE, width }, [code]);
        const names = CATALOGUES[locale].buildings as Record<string, string>;
        expect(sizeOf(view.getByText(names[code]!))).toMatchObject({ fontSize: 12, fontWeight: '400' });
        expect(sizeOf(view.getAllByText(CATALOGUES[locale].city.queue_slot_free_caption)[0]!).fontSize).toBe(12);
        view.unmount();
      }
    }
  });

  // What the title leaves to the pips at 820, by its length in each language.
  it.each([
    ['pt-BR', 626],
    ['en', 613],
    ['es', 601],
  ] as const)('goes one size up at 820 with every full name on one line in %s', (locale, row) => {
    mockLocale = locale;
    const names = CATALOGUES[locale].buildings as Record<string, string>;
    for (const code of CODES) {
      const view = queueAt(TABLET, [code], row);
      expect(sizeOf(view.getByText(names[code]!))).toMatchObject({ fontSize: 18, fontWeight: '400' });
      expect(sizeOf(view.getAllByText(CATALOGUES[locale].city.queue_slot_free_caption)[0]!).fontSize).toBe(18);
      view.unmount();
    }
  });

  it('stays at the size below, in all the pips, where a name has no room on a small tablet', () => {
    mockLocale = 'pt-BR';
    const view = queueAt({ ...TABLET, width: 600, height: 960 }, ['farm', 'embassy'], 388);
    for (const text of ['Fazenda', 'Embaixada']) expect(sizeOf(view.getByText(text)).fontSize).toBe(16);
    expect(sizeOf(view.getAllByText('Livre')[0]!).fontSize).toBe(16);
  });
});
