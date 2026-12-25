import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { ActionError } from '@/shared/components/ActionError';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { SheetTitle } from '@/shared/components/SheetTitle';
import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type ConfirmSheetProps = {
  testID?: string;
  title: string;
  message: string;
  /** Why the last attempt failed, already translated. */
  error?: string | undefined;
  /** What cannot be undone, in the words of its button. */
  confirmTitle: string;
  /** The choice was made and is under way: the sheet no longer closes. */
  isBusy?: boolean;
  /** The safe area under the sheet, on a screen with no tab bar to cover it. */
  bottomInset?: number;
  onConfirm: () => void;
  onCancel: () => void;
  /** A way out better than cancelling. Its button is the filled one. */
  children?: ReactNode;
  /** Fills the cancel button instead: for when `children` has nothing to press. */
  isCancelMain?: boolean;
};

/**
 * Asks before something the player cannot undo. Mount it to open it.
 *
 * What is safe comes first, with the only filled button. What is not comes last,
 * outlined and set apart. While it runs the others stay in place, disabled, so the
 * button that was pressed does not move.
 */
export function ConfirmSheet({
  testID,
  title,
  message,
  error,
  confirmTitle,
  isBusy = false,
  bottomInset = 0,
  onConfirm,
  onCancel,
  children,
  isCancelMain = children === undefined,
}: ConfirmSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const [messageHeight, setMessageHeight] = useState(0);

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
        <SheetTitle title={title} variant={isTablet ? 'title' : 'heading'} />
        <View
          testID="confirm-message"
          onLayout={({ nativeEvent }) => {
            if (!isBusy) setMessageHeight(nativeEvent.layout.height);
          }}
          // A shorter message meanwhile would lift the buttons.
          style={isBusy && { minHeight: messageHeight }}
        >
          <Text
            variant={isTablet ? 'heading' : 'body'}
            style={{ fontWeight: theme.typography.body.weight }}
          >
            {message}
          </Text>
        </View>
        {error !== undefined && <ActionError isLarge={isTablet} message={error} />}
        {children}
        <Button
          isLarge={isTablet}
          title={t('common.cancel')}
          variant={isCancelMain ? 'primary' : 'secondary'}
          disabled={isBusy}
          onPress={onCancel}
        />
        <Button
          isLarge={isTablet}
          title={confirmTitle}
          variant="danger"
          loading={isBusy}
          onPress={onConfirm}
          // Beyond the gap of the column, as the button that deletes the account in the profile.
          style={{ marginTop: theme.spacing.lg }}
        />
      </View>
    </BottomSheet>
  );
}
