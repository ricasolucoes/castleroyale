import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import { LabelledTimer } from '../src/shared/components/LabelledTimer';
import { UpgradeDetails } from '../src/shared/components/UpgradeDetails';

// "00:12:33" can be read as a time of day: a duration is said in words.

let mockLanguageTag = 'pt-BR';
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockLanguageTag }] }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));

const NOW = Date.UTC(2026, 11, 25);
beforeEach(() => {
  mockLanguageTag = 'pt-BR';
  jest.useFakeTimers({ now: NOW });
});
afterEach(() => jest.useRealTimers());

it.each([
  ['pt-BR', 45, 'Tempo: 45 segundos'],
  ['pt-BR', 60, 'Tempo: 1 minuto'],
  ['pt-BR', 110, 'Tempo: 1 minuto e 50 segundos'],
  ['pt-BR', 0, 'Tempo: 0 minutos'],
  ['en', 3725, 'Time: 1 hour, 2 minutes and 5 seconds'],
  ['es', 61, 'Tiempo: 1 minuto y 1 segundo'],
])('says in %s what %i seconds take: "%s"', (locale, seconds, expected) => {
  mockLanguageTag = locale;
  render(<UpgradeDetails nextLevel={2} cost={{}} missing={{}} durationSeconds={seconds} />);
  const label = screen.getByLabelText(/\. /).props['accessibilityLabel'] as string;
  expect(label.endsWith(expected)).toBe(true);
  expect(label).not.toMatch(/\d:\d/);
});

it('says a countdown and what it counts to as one, by the minute', () => {
  render(<LabelledTimer label="Termina em" targetTimestamp={NOW + 90_000} />);
  const said: string[] = [];
  for (let second = 0; second <= 92; second += 1) {
    const label = screen.getByLabelText(/^Termina em/).props['accessibilityLabel'] as string;
    if (said.at(-1) !== label) said.push(label);
    act(() => jest.advanceTimersByTime(1000));
  }
  expect(said).toEqual(['Termina em 2 minutos', 'Termina em 1 minuto', 'Termina em 0 minutos']);
  expect(screen.getByLabelText(/^Termina em/).props['accessible']).toBe(true);
  expect(screen.getByText('00:00:00')).toBeTruthy();
});
