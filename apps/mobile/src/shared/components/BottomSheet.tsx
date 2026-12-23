import { forwardRef, type ReactNode } from 'react';
import GorhomBottomSheet, {
  BottomSheetScrollView,
  type BottomSheetProps as BaseProps,
} from '@gorhom/bottom-sheet';
import { useTheme } from '@/theme';

export type BottomSheetProps = Omit<BaseProps, 'children'> & { children?: ReactNode };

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
  ({ backgroundStyle, handleIndicatorStyle, children, ...rest }, ref) => {
    const theme = useTheme();

    return (
      <GorhomBottomSheet
        ref={ref}
        backgroundStyle={[
          { backgroundColor: theme.color.surface.raised },
          backgroundStyle,
        ]}
        handleIndicatorStyle={[
          { backgroundColor: theme.color.border.subtle },
          handleIndicatorStyle,
        ]}
        {...rest}
      >
        <BottomSheetScrollView>{children}</BottomSheetScrollView>
      </GorhomBottomSheet>
    );
  }
);
BottomSheet.displayName = 'BottomSheet';
