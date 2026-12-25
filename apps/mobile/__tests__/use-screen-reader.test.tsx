import { AccessibilityInfo, Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

import { useScreenReader } from '../src/shared/utils/useScreenReader';

describe('useScreenReader', () => {
  const remove = jest.fn();
  let answer: (isEnabled: boolean) => void;
  let change: (isEnabled: boolean) => void;
  const system = Platform.OS;

  beforeEach(() => {
    remove.mockClear();
    jest
      .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
      .mockClear()
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      name: string,
      listener: (isEnabled: boolean) => void,
    ) => {
      expect(name).toBe('screenReaderChanged');
      change = listener;
      return { remove };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
  });

  afterEach(() => {
    Platform.OS = system;
    jest.restoreAllMocks();
  });

  it('is off until the system answers, then follows every change until it unmounts', async () => {
    const { result, unmount } = renderHook(() => useScreenReader());
    expect(result.current).toBe(false);
    await act(async () => answer(true));
    expect(result.current).toBe(true);
    act(() => change(false));
    expect(result.current).toBe(false);
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('keeps a change heard before the first answer', async () => {
    const { result } = renderHook(() => useScreenReader());
    act(() => change(true));
    await act(async () => answer(false));
    expect(result.current).toBe(true);
  });

  it('is never on in the browser, where the answer is always yes', async () => {
    Platform.OS = 'web';
    const { result } = renderHook(() => useScreenReader());
    await act(async () => answer(true));
    expect(result.current).toBe(false);
    expect(AccessibilityInfo.isScreenReaderEnabled).not.toHaveBeenCalled();
  });
});
