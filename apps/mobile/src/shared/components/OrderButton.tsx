import { Button, type ButtonProps } from '@/shared/components/Button';
import { SheetText } from '@/shared/components/SheetContent';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';

export type OrderButtonProps = Omit<ButtonProps, 'isLarge' | 'accessibilityHint'> & {
  /** Why it waits while the device has no connection. */
  offlineReason: string;
  /** The sheet already says there is no connection, so the reason is not repeated. */
  isOfflineExplained: boolean;
};

/**
 * The button of a sheet that needs the server. Without a connection it only says why
 * it waits, as `LinkAccountButton` does, and it comes back with the connection. The
 * sheet's gap separates the reason from the button.
 */
export function OrderButton({
  offlineReason,
  isOfflineExplained,
  loading = false,
  disabled,
  ...button
}: OrderButtonProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();
  const isWaiting = useIsDeviceOffline() && !loading;

  return (
    <>
      {isWaiting && !isOfflineExplained && (
        <SheetText variant="label" color={theme.color.text.secondary}>
          {offlineReason}
        </SheetText>
      )}
      <Button
        {...button}
        isLarge={isTablet}
        loading={loading}
        disabled={isWaiting || disabled}
        accessibilityHint={isWaiting ? offlineReason : undefined}
      />
    </>
  );
}
