import { AccessibilityInfo } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { useReduceMotion } from '../src/shared/utils/useReduceMotion';

const readSetting = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);
const listen = jest.mocked(AccessibilityInfo.addEventListener);
const remove = jest.fn();

/** What the system does when the player changes the setting. */
const change = (isEnabled: boolean) =>
  act(() => (listen.mock.calls[0]![1] as unknown as (value: boolean) => void)(isEnabled));

beforeEach(() => {
  jest.clearAllMocks();
  listen.mockReturnValue({ remove } as never);
});

it.each([true, false])('is null until the system answers %s', async (isEnabled) => {
  readSetting.mockResolvedValueOnce(isEnabled);
  const { result } = renderHook(() => useReduceMotion());

  expect(result.current).toBeNull();
  await act(async () => undefined);
  expect(result.current).toBe(isEnabled);
});

it('follows the setting while mounted', async () => {
  readSetting.mockResolvedValueOnce(false);
  const { result } = renderHook(() => useReduceMotion());
  await act(async () => undefined);

  expect(listen).toHaveBeenCalledWith('reduceMotionChanged', expect.any(Function));
  change(true);
  expect(result.current).toBe(true);
  change(false);
  expect(result.current).toBe(false);
});

it('keeps a change that arrives before the first answer', async () => {
  readSetting.mockResolvedValueOnce(false);
  const { result } = renderHook(() => useReduceMotion());
  change(true);
  await act(async () => undefined);
  expect(result.current).toBe(true);
});

it('stops listening when it leaves the screen', async () => {
  const { unmount } = renderHook(() => useReduceMotion());
  await act(async () => undefined);
  expect(remove).not.toHaveBeenCalled();

  unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});
