import { ActionError } from '@/shared/components/ActionError';
import { Button } from '@/shared/components/Button';
import { ConfirmSheet } from '@/shared/components/ConfirmSheet';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTranslation } from '@/i18n/useTranslation';

export type DeleteAccountConfirmProps = {
  isDeleting: boolean;
  /** Why the last attempt failed, already translated. */
  error?: string;
  onDelete: () => void;
  onCancel: () => void;
};

/** Stands between the player and erasing the account, which nothing brings back. */
export function DeleteAccountConfirm({
  isDeleting,
  error,
  onDelete,
  onCancel,
}: DeleteAccountConfirmProps) {
  const { t } = useTranslation();
  const isTablet = useIsTablet();

  return (
    <ConfirmSheet
      isLarge={isTablet}
      testID="delete-account-confirm"
      title={t(isDeleting ? 'profile.deleting_account' : 'profile.delete_confirm_title')}
      message={t('profile.delete_confirm_copy')}
      isBusy={isDeleting}
      onCancel={onCancel}
    >
      {error !== undefined && <ActionError isLarge={isTablet} message={error} />}
      <Button
        isLarge={isTablet}
        title={t('profile.delete_confirm')}
        variant="danger"
        loading={isDeleting}
        onPress={onDelete}
      />
      {!isDeleting && (
        <Button isLarge={isTablet} title={t('common.cancel')} variant="secondary" onPress={onCancel} />
      )}
    </ConfirmSheet>
  );
}
