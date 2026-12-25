import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform, View } from 'react-native';
import GorhomBottomSheet, {
  BottomSheetBackdrop,
  BottomSheetHandle,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
  type BottomSheetBackgroundProps,
  type BottomSheetHandleProps,
  type BottomSheetProps as BaseProps,
} from '@gorhom/bottom-sheet';

import { SheetTitleContext } from '@/shared/components/SheetTitle';
import { holdBackground } from '@/shared/utils/background';
import { moveReaderFocus } from '@/shared/utils/moveReaderFocus';
import { useIsScreenInFront } from '@/shared/utils/screenFocus';
import { useBackdropSight } from '@/shared/utils/useBackdropSight';
import { useTheme } from '@/theme';

export type BottomSheetProps = Omit<BaseProps, 'children' | 'backdropComponent'> & {
  children?: ReactNode;
  /**
   * It is not about what is behind it: a backdrop covers that, and what is in a `BehindSheet`
   * stays out of reach until it closes. The other sheets leave the screen in use.
   */
  isModal?: boolean;
  /** Takes the screen reader to the title once it has risen. A modal one always does. */
  isScreenReaderOn?: boolean;
  /** Which item it is about. Another one takes the screen reader to the title again. */
  subject?: string | null;
};

/**
 * gorhom makes the content, the handle and the background one adjustable element each,
 * named in English. iOS never goes into the children of such an element, so nothing in
 * the sheet could be reached with VoiceOver. `null` drops the library's own default.
 */
const NOT_AN_ELEMENT = {
  accessible: false,
  accessibilityRole: null,
  accessibilityLabel: null,
} as const;

/** The corners of gorhom's own background, which cannot be told to stay silent. */
const CORNER_RADIUS = 15;

function SheetBackground({ pointerEvents, style }: BottomSheetBackgroundProps) {
  return <View pointerEvents={pointerEvents} style={[{ borderRadius: CORNER_RADIUS }, style]} />;
}

const BACKDROP_OPACITY = 0.72;
/**
 * Just short of closed (-1): the spring takes a moment to settle once the sheet
 * is out of sight, and the backdrop must not swallow a tap meanwhile.
 */
const BACKDROP_RELEASE_INDEX = -0.95;

type ModalBackdropProps = BottomSheetBackdropProps & {
  isLocked: boolean;
  onSightChange: (isInSight: boolean) => void;
};

function ModalBackdrop({ isLocked, onSightChange, ...props }: ModalBackdropProps) {
  const theme = useTheme();
  useBackdropSight(props.animatedIndex, BACKDROP_RELEASE_INDEX, onSightChange);
  // The darkest tone of each theme: `bg.*` is light on the light one.
  const backgroundColor =
    theme.name === 'light' ? theme.color.text.primary : theme.color.bg.sunken;

  return (
    <BottomSheetBackdrop
      {...props}
      // Hidden from screen readers: the sheet already has a translated way out.
      accessible={false}
      accessibilityRole={null}
      accessibilityLabel={null}
      appearsOnIndex={0}
      disappearsOnIndex={BACKDROP_RELEASE_INDEX}
      opacity={BACKDROP_OPACITY}
      pressBehavior={isLocked ? 'none' : 'close'}
      style={[props.style, { backgroundColor }]}
    />
  );
}

/**
 * A themed sheet, as tall as its content and scrollable once that content
 * outgrows the screen.
 *
 * The content must sit inside one of the library's own containers. With dynamic
 * sizing on (its default), gorhom computes no snap point at all until such a
 * container reports a height, so a sheet around a plain `View` never opens.
 *
 * Mount it to open it. Moving `index` from -1 to 0 in the same render that swaps
 * the content races gorhom's own resize handling: it can settle back on closed,
 * or call `onClose` with the sheet still on screen.
 */
export const BottomSheet = forwardRef<GorhomBottomSheet, BottomSheetProps>(
  (
    {
      backgroundStyle,
      handleIndicatorStyle,
      handleComponent: Handle = BottomSheetHandle,
      children,
      isModal = false,
      isScreenReaderOn = false,
      subject = null,
      enablePanDownToClose = false,
      onChange,
      onClose,
      ...rest
    },
    ref,
  ) => {
    const theme = useTheme();
    const isInFront = useIsScreenInFront();
    const [isInSight, setIsInSight] = useState(true);
    const isLocked = !enablePanDownToClose;

    // A screen left with the sheet open must not hold the one in front of it.
    const holds = isModal && isInFront && isInSight;
    useLayoutEffect(() => (holds ? holdBackground() : undefined), [holds]);

    const title = useRef<View>(null);
    const isUp = useRef(false);
    const lastSubject = useRef(subject);

    useEffect(() => {
      // The browser takes the focus to a title still off the screen, and with nothing
      // behind the sheet in reach a Tab pressed meanwhile already is for the sheet.
      if (isModal && Platform.OS === 'web') moveReaderFocus(title.current);
    }, [isModal]);

    useEffect(() => {
      // Neither new data nor turning the reader on is a new item.
      if (lastSubject.current === subject) return;
      lastSubject.current = subject;
      if (isScreenReaderOn && isUp.current) moveReaderFocus(title.current);
    }, [subject, isScreenReaderOn]);

    const handleChange = useCallback<NonNullable<BaseProps['onChange']>>(
      (index, position, type) => {
        onChange?.(index, position, type);
        if (index < 0 || isUp.current) return;
        isUp.current = true;
        // Once it has risen: a title still off the screen may refuse the focus.
        if ((isModal && Platform.OS !== 'web') || isScreenReaderOn) moveReaderFocus(title.current);
      },
      [onChange, isModal, isScreenReaderOn],
    );

    // Only the layer on top: under a modal sheet its screen is out of the front, and one on its
    // way down has already let go of what it covered. A key held down closes no second layer.
    const takesEscape = isInFront && isInSight && !isLocked;
    useEffect(() => {
      if (Platform.OS !== 'web' || !takesEscape || !onClose) return;
      const closeOnEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && !event.repeat) onClose();
      };
      document.addEventListener('keydown', closeOnEscape);
      return () => document.removeEventListener('keydown', closeOnEscape);
    }, [takesEscape, onClose]);

    const renderBackdrop = useCallback(
      (props: BottomSheetBackdropProps) => (
        <ModalBackdrop {...props} isLocked={isLocked} onSightChange={setIsInSight} />
      ),
      [isLocked],
    );

    // A sheet's own handle passes its props on to `BottomSheetHandle`.
    const SilentHandle = useMemo(
      () =>
        Handle &&
        ((props: BottomSheetHandleProps) => (
          <Handle {...props} {...NOT_AN_ELEMENT} accessibilityHint={null} />
        )),
      [Handle],
    );

    return (
      <SheetTitleContext value={isModal || isScreenReaderOn ? title : null}>
        <GorhomBottomSheet
          ref={ref}
          {...NOT_AN_ELEMENT}
          backgroundComponent={SheetBackground}
          backgroundStyle={[
            { backgroundColor: theme.color.surface.raised },
            backgroundStyle,
          ]}
          handleIndicatorStyle={[
            { backgroundColor: theme.color.text.secondary },
            handleIndicatorStyle,
          ]}
          {...rest}
          {...(isModal && { backdropComponent: renderBackdrop })}
          enablePanDownToClose={enablePanDownToClose}
          {...(onClose && { onClose })}
          onChange={handleChange}
          handleComponent={SilentHandle}
        >
          <BottomSheetScrollView>{children}</BottomSheetScrollView>
        </GorhomBottomSheet>
      </SheetTitleContext>
    );
  }
);
BottomSheet.displayName = 'BottomSheet';
