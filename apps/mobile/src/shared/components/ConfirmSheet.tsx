import type { ReactNode } from 'react';
import { View } from 'react-native';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { SheetTitle } from '@/shared/components/SheetTitle';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type ConfirmSheetProps = {
  testID?: string;
  title: string;
  message: string;
  /** The choice was made and is under way: the sheet no longer closes. */
  isBusy?: boolean;
  /** The title and the message one size up, on a tablet. */
  isLarge?: boolean;
  /** The safe area under the sheet, on a screen with no tab bar to cover it. */
  bottomInset?: number;
  onCancel: () => void;
  /** The buttons. */
  children: ReactNode;
};

/** Asks before something the player cannot undo. Mount it to open it. */
export function ConfirmSheet({
  testID,
  title,
  message,
  isBusy = false,
  isLarge = false,
  bottomInset = 0,
  onCancel,
  children,
}: ConfirmSheetProps) {
  const theme = useTheme();

  return (
    <BottomSheet
      isModal
      enablePanDownToClose={!isBusy}
      // A drag that ends outside the browser window would leave it stuck above its place.
      enableOverDrag={false}
      onClose={onCancel}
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
        <SheetTitle title={title} variant={isLarge ? 'title' : 'heading'} />
        <Text variant={isLarge ? 'heading' : 'body'} style={{ fontWeight: theme.typography.body.weight }}>
          {message}
        </Text>
        {children}
      </View>
    </BottomSheet>
  );
}
