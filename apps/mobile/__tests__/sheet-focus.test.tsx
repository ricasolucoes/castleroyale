import React, { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, Text, View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { BehindSheet } from '../src/shared/components/BehindSheet';
import { BottomSheet } from '../src/shared/components/BottomSheet';
import { SheetTitle } from '../src/shared/components/SheetTitle';
import { ScreenFocusContext } from '../src/shared/utils/screenFocus';
import { useBackdropSight } from '../src/shared/utils/useBackdropSight.web';
import { useFocusReturn } from '../src/shared/utils/useFocusReturn';

let mockSight: (isInSight: boolean) => void = () => undefined;

type Reaction = {
  prepare: () => boolean;
  react: (current: boolean, previous: boolean | null) => void;
};
let mockReaction: Reaction | null = null;

jest.mock('react-native-reanimated', () => ({
  runOnJS: (callback: unknown) => callback,
  useAnimatedReaction: (prepare: Reaction['prepare'], react: Reaction['react']) => {
    mockReaction = { prepare, react };
  },
}));
// The sheet gets a stand-in: the browser's file, which Jest does not resolve, has its own test.
jest.mock('../src/shared/utils/useBackdropSight', () => ({
  useBackdropSight: (_index: unknown, _release: number, onChange: typeof mockSight) => {
    mockSight = onChange;
  },
}));
jest.mock('@gorhom/bottom-sheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    __esModule: true,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    default: ({ children, backdropComponent: Backdrop, onChange, onClose }: any) => (
      <View testID="sheet" onChange={onChange} onClose={onClose}>
        {Backdrop && <Backdrop />}
        {children}
      </View>
    ),
    BottomSheetBackdrop: View,
    BottomSheetHandle: View,
    BottomSheetScrollView: View,
  };
});

type ScreenProps = {
  isModal?: boolean;
  isReaderOn?: boolean;
  isInFront?: boolean;
  /** The opener is gone by the time the sheet closes. */
  dropsOpener?: boolean;
};

function Screen({ isModal = false, isReaderOn = false, isInFront = true, dropsOpener }: ScreenProps) {
  const [subject, setSubject] = useState<string | null>(null);
  const [hasOpened, setHasOpened] = useState(false);
  const opener = useRef<View>(null);
  const focus = useFocusReturn(isReaderOn);
  const open = (next: string) => {
    focus.openedBy(() => opener.current);
    setHasOpened(true);
    setSubject(next);
  };

  return (
    <ScreenFocusContext value={isInFront}>
      <BehindSheet testID="behind">
        {!(dropsOpener && hasOpened) && (
          <Pressable ref={opener} accessibilityLabel="opener" onPress={() => open('a')} />
        )}
        <Pressable accessibilityLabel="other" onPress={() => setSubject('b')} />
        <Text>{subject}</Text>
      </BehindSheet>
      {subject !== null && (
        <BottomSheet
          isModal={isModal}
          isScreenReaderOn={isReaderOn}
          subject={subject}
          enablePanDownToClose
          onClose={() => {
            focus.closing();
            setSubject(null);
          }}
        >
          <SheetTitle title={subject} variant="heading" />
          <Pressable accessibilityLabel="leave" onPress={() => setSubject(null)} />
        </BottomSheet>
      )}
    </ScreenFocusContext>
  );
}

const system = Platform.OS;
const realDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
const nativeFocus: jest.SpyInstance = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
const hidden = { includeHiddenElements: true };
const press = (label: string) => fireEvent.press(screen.getByLabelText(label, hidden));
const rise = () => fireEvent(screen.getByTestId('sheet'), 'change', 0);
const close = () => fireEvent(screen.getByTestId('sheet'), 'close');
const behind = () => screen.getByTestId('behind', hidden).props as Record<string, unknown>;
const HELD = {
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
  inert: true,
};
const isHeld = () => {
  const props = behind();
  const held = Object.keys(HELD).filter((key) => props[key] !== undefined);
  if (held.length > 0) expect(props).toMatchObject(HELD);
  return held.length > 0;
};
const focused = () =>
  nativeFocus.mock.calls.map(
    ([target]) => target.props.accessibilityLabel ?? target.props.accessibilityRole,
  );

beforeEach(() => nativeFocus.mockReset());
afterEach(() => {
  Platform.OS = system;
  if (realDocument) Object.defineProperty(globalThis, 'document', realDocument);
  else Reflect.deleteProperty(globalThis, 'document');
});

describe('what is behind a sheet', () => {
  it('stays in reach of one that is about it', () => {
    render(<Screen isReaderOn />);
    press('opener');
    expect(isHeld()).toBe(false);
  });

  it.each([
    ['closes', close],
    ['is left without being closed', () => press('leave')],
  ])('is out of reach of a modal one until it %s', (_how, leave) => {
    render(<Screen isModal />);
    expect(isHeld()).toBe(false);
    press('opener');
    expect(isHeld()).toBe(true);
    leave();
    expect(isHeld()).toBe(false);
  });

  it('comes back with the screen that had it open left behind another', () => {
    render(
      <>
        <Screen isModal />
        <BehindSheet testID="bar" />
      </>,
    );
    press('opener');
    const bar = () => screen.getByTestId('bar', hidden).props as Record<string, unknown>;
    const show = (isInFront: boolean) =>
      screen.rerender(
        <>
          <Screen isModal isInFront={isInFront} />
          <BehindSheet testID="bar" />
        </>,
      );
    expect(bar()['inert']).toBe(true);
    show(false);
    expect(bar()['inert']).toBeUndefined();
    show(true);
    expect(bar()['inert']).toBe(true);
    screen.unmount();
    render(<BehindSheet testID="bar" />);
    expect(bar()['inert']).toBeUndefined();
  });

  it('comes back as soon as the backdrop is out of sight, and goes again if the sheet returns', () => {
    render(<Screen isModal />);
    press('opener');
    act(() => mockSight(false));
    expect(isHeld()).toBe(false);
    act(() => mockSight(true));
    expect(isHeld()).toBe(true);
    act(() => mockSight(false));
    close();
    expect(isHeld()).toBe(false);
  });
});

describe.each(['android', 'ios'] as const)('the screen reader on %s', (os) => {
  beforeEach(() => {
    Platform.OS = os;
  });

  it.each([true, false])('goes to the title once risen and back on closing, modal: %s', (isModal) => {
    render(<Screen isModal={isModal} isReaderOn />);
    press('opener');
    expect(focused()).toEqual([]);
    rise();
    rise();
    expect(focused()).toEqual(['header']);
    close();
    expect(focused()).toEqual(['header', 'opener']);
  });

  it('goes to the title again for another item', () => {
    render(<Screen isReaderOn />);
    press('opener');
    press('other');
    expect(focused()).toEqual([]);
    rise();
    press('opener');
    expect(focused()).toEqual(['header', 'header']);
  });

  it.each([
    ['what opened it is gone', true, close],
    ['the sheet is left for another place', false, () => press('leave')],
  ])('goes nowhere when %s', (_case, dropsOpener, leave) => {
    render(<Screen isReaderOn dropsOpener={dropsOpener} />);
    press('opener');
    leave();
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(focused()).toEqual([]);
  });

  it('is left alone while it is off', () => {
    render(<Screen />);
    press('opener');
    rise();
    close();
    expect(focused()).toEqual([]);
  });
});

describe('the keyboard in the browser', () => {
  const body = {};
  let page: { body: object; activeElement: unknown };
  let keydown: ((event: { key: string }) => void) | null;
  /** The label of each element that took the focus, and whether what is behind was in reach. */
  let taken: [string, boolean][];

  beforeEach(() => {
    Platform.OS = 'web';
    page = { body, activeElement: body };
    keydown = null;
    taken = [];
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: Object.assign(page, {
        addEventListener: (_type: string, listener: typeof keydown) => (keydown = listener),
        removeEventListener: () => (keydown = null),
      }),
    });
    jest.spyOn(View.prototype as unknown as { focus: () => void }, 'focus').mockImplementation(
      function focus(this: { props: Record<string, string> }) {
        const label = this.props['accessibilityLabel'] ?? this.props['accessibilityRole']!;
        taken.push([label, !isHeld()]);
      },
    );
  });
  afterEach(() => jest.restoreAllMocks());

  it('is on the title of a modal sheet from the start, and comes back once it can', () => {
    render(<Screen isModal />);
    press('opener');
    rise();
    expect(taken.map(([label]) => label)).toEqual(['header']);
    act(() => keydown?.({ key: 'Escape' }));
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(taken.at(-1)).toEqual(['opener', true]);
    expect(taken).toHaveLength(2);
  });

  it('leaves alone, on Escape, a sheet left open on a screen behind', () => {
    render(<Screen isModal />);
    press('opener');
    screen.rerender(<Screen isModal isInFront={false} />);
    expect(keydown).toBeNull();
    screen.rerender(<Screen isModal />);
    act(() => keydown?.({ key: 'Escape' }));
    expect(screen.queryByTestId('sheet')).toBeNull();
  });

  it('closes a sheet about the screen on Escape too, and goes back to what opened it', () => {
    render(<Screen />);
    press('opener');
    rise();
    act(() => keydown?.({ key: 'a' }));
    expect(screen.getByTestId('sheet')).toBeTruthy();
    act(() => keydown?.({ key: 'Escape' }));
    expect(screen.queryByTestId('sheet')).toBeNull();
    expect(taken).toEqual([['opener', true]]);
  });

  describe('with a modal sheet over another', () => {
    const closed = jest.fn();
    let listeners: Set<(event: { key: string; repeat?: boolean }) => void>;
    const escape = (repeat = false) =>
      act(() => [...listeners].forEach((listen) => listen({ key: 'Escape', repeat })));
    const both = (hasModal: boolean) => (
      <>
        <BehindSheet>
          <BottomSheet enablePanDownToClose onClose={() => closed('under')} />
        </BehindSheet>
        {hasModal && (
          <BottomSheet isModal enablePanDownToClose onClose={() => closed('modal')} />
        )}
      </>
    );
    beforeEach(() => {
      closed.mockClear();
      listeners = new Set();
      Object.assign(page, {
        addEventListener: (_type: string, listener: never) => listeners.add(listener),
        removeEventListener: (_type: string, listener: never) => listeners.delete(listener),
      });
    });

    it('closes one layer at a time', () => {
      render(both(true));
      escape();
      expect(closed.mock.calls).toEqual([['modal']]);
      screen.rerender(both(false));
      escape(true);
      expect(closed.mock.calls).toEqual([['modal']]);
      escape();
      expect(closed.mock.calls).toEqual([['modal'], ['under']]);
    });

    it('closes the one under, alone, while the modal one is on its way down', () => {
      render(both(true));
      act(() => mockSight(false));
      escape();
      expect(closed.mock.calls).toEqual([['under']]);
    });
  });

  it('stays where it is when another sheet opens, and comes back from it', () => {
    render(<Screen />);
    press('opener');
    rise();
    expect(taken).toEqual([]);
    close();
    expect(taken).toEqual([['opener', true]]);
  });

  it('is not taken from where the player has gone since', () => {
    render(<Screen />);
    press('opener');
    page.activeElement = {};
    close();
    expect(taken).toEqual([]);
  });
});

it('tells in the browser when the backdrop goes out of sight and comes back, not that it starts so', () => {
  const index = { value: -1 };
  const onChange = jest.fn();
  const Backdrop = () => {
    useBackdropSight(index as Parameters<typeof useBackdropSight>[0], -0.95, onChange);
    return null;
  };
  render(<Backdrop />);
  let previous: boolean | null = null;
  const moveTo = (value: number) => {
    index.value = value;
    const current = mockReaction!.prepare();
    mockReaction!.react(current, previous);
    previous = current;
  };

  moveTo(-1);
  expect(onChange).not.toHaveBeenCalled();
  moveTo(-0.5);
  moveTo(0);
  expect(onChange.mock.calls).toEqual([[true]]);
  moveTo(-0.95);
  moveTo(-1);
  expect(onChange.mock.calls).toEqual([[true], [false]]);
});
