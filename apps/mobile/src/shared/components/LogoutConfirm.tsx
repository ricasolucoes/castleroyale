import { Button } from '@/shared/components/Button';
import { ConfirmSheet } from '@/shared/components/ConfirmSheet';
import { useTranslation } from '@/i18n/useTranslation';

export type LogoutConfirmProps = {
  /** `unknown` may already have a login, so it is only told what it could lose. */
  accountKind: 'guest' | 'unknown';
  isLoggingOut: boolean;
  onLink: () => void;
  onLogout: () => void;
  onCancel: () => void;
};

/** Stands between a player with no known login and losing the city for good. */
export function LogoutConfirm({
  accountKind,
  isLoggingOut,
  onLink,
  onLogout,
  onCancel,
}: LogoutConfirmProps) {
  const { t } = useTranslation();

  return (
    <ConfirmSheet
      testID="logout-confirm"
      title={t('profile.logout_confirm_title')}
      message={t(`profile.logout_confirm_${accountKind}`)}
      isBusy={isLoggingOut}
      onCancel={onCancel}
    >
      <Button title={t('profile.link_email')} disabled={isLoggingOut} onPress={onLink} />
      <Button
        title={isLoggingOut ? t('profile.logging_out') : t('profile.logout_anyway')}
        variant="danger"
        disabled={isLoggingOut}
        onPress={onLogout}
      />
      <Button
        title={t('common.cancel')}
        variant="secondary"
        disabled={isLoggingOut}
        onPress={onCancel}
      />
    </ConfirmSheet>
  );
}
