import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { ConfirmSheet } from '@/shared/components/ConfirmSheet';
import { LinkAccountButton } from '@/shared/components/LinkAccountButton';
import { useTranslation } from '@/i18n/useTranslation';

export type LogoutConfirmProps = {
  /** `unknown` may already have a login, so it is only told what it could lose. */
  accountKind: 'guest' | 'unknown';
  isOffline: boolean;
  isLoggingOut: boolean;
  onLink: () => void;
  onLogout: () => void;
  onCancel: () => void;
};

/**
 * Stands between a player with no known login and losing the city for good. Linking
 * is the way to keep it; without a connection, cancelling is.
 */
export function LogoutConfirm({
  accountKind,
  isOffline,
  isLoggingOut,
  onLink,
  onLogout,
  onCancel,
}: LogoutConfirmProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <ConfirmSheet
      testID="logout-confirm"
      title={t('profile.logout_confirm_title')}
      titleIcon={
        <MaterialCommunityIcons
          aria-hidden
          name="shield-alert-outline"
          size={theme.spacing.xl}
          color={theme.name === 'light' ? theme.color.accent.bronze : theme.color.accent.gold}
        />
      }
      message={t(`profile.logout_confirm_${accountKind}`)}
      confirmTitle={t('profile.logout_anyway')}
      progress={
        isLoggingOut
          ? { title: t('profile.logging_out'), detail: t('profile.logging_out_next') }
          : undefined
      }
      isCancelMain={isOffline}
      onConfirm={onLogout}
      onCancel={onCancel}
    >
      <LinkAccountButton isOffline={isOffline} onPress={onLink} />
    </ConfirmSheet>
  );
}
