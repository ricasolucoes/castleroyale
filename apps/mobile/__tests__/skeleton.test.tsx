import React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { Skeleton } from '../src/shared/components/Skeleton';

describe('Skeleton', () => {
  const reduceMotion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled');
  const start = jest.fn();
  const stop = jest.fn();
  const loop = jest
    .spyOn(Animated, 'loop')
    .mockReturnValue({ start, stop, reset: jest.fn() } as unknown as Animated.CompositeAnimation);
  beforeEach(() => jest.clearAllMocks());
  afterAll(() => {
    loop.mockRestore();
    reduceMotion.mockReset().mockResolvedValue(false);
  });

  const show = async (isReduced: boolean) => {
    reduceMotion.mockResolvedValue(isReduced);
    render(<Skeleton />);
    expect(start).not.toHaveBeenCalled();
    await act(async () => undefined);
  };

  it('pulses, and stops when it leaves the screen', async () => {
    await show(false);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();

    screen.unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('stays still under reduced motion', async () => {
    await show(true);
    expect(loop).not.toHaveBeenCalled();
  });

  it('does not start if it left before the system answered', async () => {
    reduceMotion.mockResolvedValue(false);
    render(<Skeleton />);
    screen.unmount();
    await act(async () => undefined);
    expect(loop).not.toHaveBeenCalled();
  });
});
