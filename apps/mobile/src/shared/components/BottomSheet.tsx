import { forwardRef, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import GorhomBottomSheet, {
  BottomSheetHandle,
  BottomSheetScrollView,
  type BottomSheetBackgroundProps,
  type BottomSheetHandleProps,
  type BottomSheetProps as BaseProps,
} from '@gorhom/bottom-sheet';
import { useTheme } from '@/theme';

export type BottomSheetProps = Omit<BaseProps, 'children'> & { children?: ReactNode };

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
      ...rest
    },
    ref,
  ) => {
    const theme = useTheme();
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
        handleComponent={SilentHandle}
      >
        <BottomSheetScrollView>{children}</BottomSheetScrollView>
      </GorhomBottomSheet>
    );
  }
);
BottomSheet.displayName = 'BottomSheet';
