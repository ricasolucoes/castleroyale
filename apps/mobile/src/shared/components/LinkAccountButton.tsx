import { Button } from '@/shared/components/Button';
import { SheetText } from '@/shared/components/SheetContent';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type LinkAccountButtonProps = {
  /** Linking needs the server, so without a connection it only says why it waits. */
  isOffline: boolean;
  /** Something else is under way, and says so itself. */
  isHeld?: boolean;
  onPress: () => void;
};

/** Leads a guest to linking an email. The caller's gap separates the reason from the button. */
export function LinkAccountButton({ isOffline, isHeld = false, onPress }: LinkAccountButtonProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const reason = isOffline ? t('profile.link_offline') : undefined;

  return (
    <>
      {reason !== undefined && (
        <SheetText variant="label" color={theme.color.text.secondary}>
          {reason}
        </SheetText>
      )}
      <Button
        isLarge={isTablet}
        title={t('profile.link_email')}
        accessibilityHint={reason}
        disabled={isOffline || isHeld}
        onPress={onPress}
      />
    </>
  );
}
