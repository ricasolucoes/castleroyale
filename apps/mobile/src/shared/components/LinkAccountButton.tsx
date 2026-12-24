import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type LinkAccountButtonProps = {
  /** Linking needs the server, so without a connection it only says why it waits. */
  isOffline: boolean;
  onPress: () => void;
};

/** Leads a guest to linking an email. The caller's gap separates the reason from the button. */
export function LinkAccountButton({ isOffline, onPress }: LinkAccountButtonProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reason = isOffline ? t('profile.link_offline') : undefined;

  return (
    <>
      {reason !== undefined && (
        <Text variant="label" color={theme.color.text.secondary}>
          {reason}
        </Text>
      )}
      <Button
        title={t('profile.link_email')}
        accessibilityHint={reason}
        disabled={isOffline}
        onPress={onPress}
      />
    </>
  );
}
