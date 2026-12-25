import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import type { CitySlot as CitySlotData } from '@castleroyale/contracts';

import { CitySlot } from '../src/features/city/components/CitySlot';

// What a screen reader says of a plot under construction, in each language.

let mockLanguageTag = 'pt-BR';
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockLanguageTag }] }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const NOW = Date.UTC(2026, 11, 25);
const SECOND = 1_000;
const MINUTE = 60 * SECOND;

const slot = {
  slot: 'plot_02',
  building: { code: 'farm', name_key: 'buildings.farm', category: 'economy', level: 2 },
} as unknown as CitySlotData;
const plot = {
  x: 45,
  base: 90,
  plateX: 45,
  plateTop: 90,
  arrowSide: 'right' as const,
  picture: { left: 0, top: 0, width: 90, height: 90 },
  areas: [{ left: 0, top: 0, width: 90, height: 90 }],
};
const plotEndingIn = (ms: number | null) => (
  <CitySlot
    slot={slot}
    plot={plot}
    size={90}
    isBuilding
    // The building is under construction: that is what is said, not the offer.
    canUpgrade
    constructionFinishTimestamp={ms === null ? null : NOW + ms}
    onPress={jest.fn()}
  />
);
const label = () => screen.getByRole('button').props['accessibilityLabel'] as string;

beforeEach(() => {
  mockLanguageTag = 'pt-BR';
  jest.useFakeTimers({ now: NOW });
});
afterEach(() => jest.useRealTimers());

it.each([
  ['pt-BR', 19, 'Fazenda, nível 2, em construção. Termina em 19 minutos'],
  ['pt-BR', 61, 'Fazenda, nível 2, em construção. Termina em 1 hora e 1 minuto'],
  ['pt-BR', 120, 'Fazenda, nível 2, em construção. Termina em 2 horas'],
  ['en', 1, 'Farm, level 2, under construction. Finishes in 1 minute'],
  ['en', 150, 'Farm, level 2, under construction. Finishes in 2 hours and 30 minutes'],
  ['es', 60, 'Granja, nivel 2, en construcción. Termina en 1 hora'],
  ['es', 90, 'Granja, nivel 2, en construcción. Termina en 1 hora y 30 minutos'],
])('in %s, with %i minutes left, reads "%s"', (locale, minutes, expected) => {
  mockLanguageTag = locale;
  render(plotEndingIn(minutes * MINUTE));
  expect(label()).toBe(expected);
});

it('changes by the minute, not by the second, and drops the time once it is up', () => {
  render(plotEndingIn(2 * MINUTE));
  const said: string[] = [];
  for (let second = 0; second <= 125; second += 1) {
    if (said.at(-1) !== label()) said.push(label());
    act(() => jest.advanceTimersByTime(SECOND));
  }
  expect(said).toEqual([
    'Fazenda, nível 2, em construção. Termina em 2 minutos',
    'Fazenda, nível 2, em construção. Termina em 1 minuto',
    'Fazenda, nível 2, em construção',
  ]);
  expect(jest.getTimerCount()).toBe(0);
});

it('says only that it is under construction without a deadline', () => {
  render(plotEndingIn(null));
  expect(label()).toBe('Fazenda, nível 2, em construção');
});

it('tells the browser which plot is selected, and says nothing of the others', () => {
  const at = (isSelected: boolean) => React.cloneElement(plotEndingIn(null), { isSelected });
  render(at(true));
  expect(screen.getByRole('button').props).toMatchObject({
    'aria-current': true,
    accessibilityState: { selected: true },
  });
  screen.rerender(at(false));
  expect(screen.getByRole('button').props['aria-current']).toBeUndefined();
});
