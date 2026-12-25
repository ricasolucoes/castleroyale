import { Button } from '@/shared/components/Button';
import { ConfirmSheet } from '@/shared/components/ConfirmSheet';
import { LinkAccountButton } from '@/shared/components/LinkAccountButton';
import { useIsTablet } from '@/shared/utils/useIsTablet';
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
 * Stands between a player with no known login and losing the city for good. Once
 * they choose to leave, only the button they pressed stays, showing progress.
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
  const isTablet = useIsTablet();

  return (
    <ConfirmSheet
      isLarge={isTablet}
      testID="logout-confirm"
      title={t(isLoggingOut ? 'profile.logging_out' : 'profile.logout_confirm_title')}
      message={t(isLoggingOut ? 'profile.logging_out_next' : `profile.logout_confirm_${accountKind}`)}
      isBusy={isLoggingOut}
      onCancel={onCancel}
    >
      {!isLoggingOut && <LinkAccountButton isOffline={isOffline} onPress={onLink} />}
      <Button
        isLarge={isTablet}
        title={t('profile.logout_anyway')}
        variant="danger"
        loading={isLoggingOut}
        onPress={onLogout}
      />
      {!isLoggingOut && (
        <Button isLarge={isTablet} title={t('common.cancel')} variant="secondary" onPress={onCancel} />
      )}
    </ConfirmSheet>
  );
}
