import React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, render } from '@testing-library/react-native';

import { CityFolk } from '../src/features/city/components/CityFolk';
import { streetMiddle, walksOf, walkTables } from '../src/features/city/rendering/folk';

const STREET = { left: 0, top: 100, width: 400, height: 90 };

describe('the walks of the city', () => {
  it.each([0, 1, 2, 3, 4])('stay inside the scene and end where they start, on street %i', (row) => {
    for (const walk of walksOf(row)) {
      const kind = row % 2 === 0 ? 'a' : 'b';
      const { input, x, y, facing } = walkTables({ walk, kind, street: STREET, person: 32 });
      expect(input[0]).toBe(0);
      expect(input.at(-1)).toBe(1);
      for (const table of [x, y, facing]) expect(table).toHaveLength(input.length);
      expect(x.at(-1)).toBeCloseTo(x[0]!);
      expect(y.at(-1)).toBeCloseTo(y[0]!);
      expect(Math.min(...x)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...x)).toBeLessThanOrEqual(STREET.width);
      expect(Math.min(...y)).toBeGreaterThan(STREET.top);
      expect(Math.max(...y)).toBeLessThan(STREET.top + STREET.height);
      // The way there and the way back.
      expect(new Set(facing)).toEqual(new Set([1, -1]));
    }
  });

  it('follow the bends the street is drawn with', () => {
    expect(streetMiddle('a', 0)).toBe(0.5);
    expect(streetMiddle('a', 0.5)).toBeCloseTo(0.58);
    expect(streetMiddle('b', 4)).toBeCloseTo(0.5);
  });
});

describe('the people of the city', () => {
  const start = jest.fn();
  const stop = jest.fn();
  beforeEach(() => {
    start.mockClear();
    stop.mockClear();
    jest.spyOn(Animated, 'loop').mockReturnValue({ start, stop, reset: jest.fn() });
  });
  afterEach(() => jest.restoreAllMocks());

  async function show(reducesMotion: boolean, isInView: boolean) {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reducesMotion);
    const people = (inView: boolean) => (
      <CityFolk street={{ kind: 'a', rect: STREET }} row={0} picture={100} isInView={inView} />
    );
    const view = render(people(isInView));
    await act(async () => {});
    return { view, turn: (inView: boolean) => view.rerender(people(inView)) };
  }

  it('walk while the city is on the screen, and stop behind another tab', async () => {
    const { view, turn } = await show(false, true);
    expect(view.getAllByTestId('city-folk')).toHaveLength(2);
    expect(start).toHaveBeenCalledTimes(2);
    turn(false);
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('stand still for who asked for less motion', async () => {
    const { view } = await show(true, true);
    expect(view.getAllByTestId('city-folk')).toHaveLength(2);
    expect(start).not.toHaveBeenCalled();
  });
});
