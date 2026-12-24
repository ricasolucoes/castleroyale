import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import { BottomSheetBackdrop, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type ConfirmSheetProps = {
  testID?: string;
  title: string;
  message: string;
  /** The choice was made and is under way: the sheet no longer closes. */
  isBusy?: boolean;
  /** The safe area under the sheet, on a screen with no tab bar to cover it. */
  bottomInset?: number;
  onCancel: () => void;
  /** The buttons. */
  children: ReactNode;
};

const BACKDROP_OPACITY = 0.72;
/**
 * Just short of closed (-1): the spring takes a moment to settle once the sheet
 * is out of sight, and the backdrop must not swallow a tap meanwhile.
 */
const BACKDROP_RELEASE_INDEX = -0.95;

/** Asks before something the player cannot undo. Mount it to open it. */
export function ConfirmSheet({
  testID,
  title,
  message,
  isBusy = false,
  bottomInset = 0,
  onCancel,
  children,
}: ConfirmSheetProps) {
  const theme = useTheme();
  const heading = useRef<View>(null);

  useEffect(() => {
    if (!heading.current) return;
    if (Platform.OS === 'web') {
      // The sheet is still below the screen here. Scrolling to it would shift the
      // sheet's clipped container for good, and leave a gap under the last button.
      (heading.current as unknown as HTMLElement).focus({ preventScroll: true });
    } else AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || isBusy) return;
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', cancelOnEscape);
    return () => document.removeEventListener('keydown', cancelOnEscape);
  }, [isBusy, onCancel]);

  // The darkest tone of each theme: `bg.*` is light on the light one.
  const backdropColor = theme.name === 'light' ? theme.color.text.primary : theme.color.bg.sunken;
  // Hidden from screen readers: "Cancel" already does the same, with a translated name.
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        accessible={false}
        accessibilityRole={null}
        accessibilityLabel={null}
        appearsOnIndex={0}
        disappearsOnIndex={BACKDROP_RELEASE_INDEX}
        opacity={BACKDROP_OPACITY}
        pressBehavior={isBusy ? 'none' : 'close'}
        style={[props.style, { backgroundColor: backdropColor }]}
      />
    ),
    [backdropColor, isBusy],
  );

  return (
    <BottomSheet
      accessibilityViewIsModal
      enablePanDownToClose={!isBusy}
      // A drag that ends outside the browser window would leave it stuck above its place.
      enableOverDrag={false}
      onClose={onCancel}
      backdropComponent={renderBackdrop}
      handleIndicatorStyle={{ backgroundColor: theme.color.text.secondary }}
    >
      <View
        testID={testID}
        style={{
          width: '100%',
          maxWidth: theme.spacing['3xl'] * 12,
          alignSelf: 'center',
          gap: theme.spacing.md,
          paddingTop: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + bottomInset,
        }}
      >
        <View ref={heading} accessible accessibilityRole="header" tabIndex={-1}>
          <Text variant="heading">{title}</Text>
        </View>
        <Text>{message}</Text>
        {children}
      </View>
    </BottomSheet>
  );
}
