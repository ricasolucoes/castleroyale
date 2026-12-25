import { ConfirmSheet } from '@/shared/components/ConfirmSheet';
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

  return (
    <ConfirmSheet
      testID="delete-account-confirm"
      title={t(isDeleting ? 'profile.deleting_account' : 'profile.delete_confirm_title')}
      message={t('profile.delete_confirm_copy')}
      error={error}
      confirmTitle={t('profile.delete_confirm')}
      isBusy={isDeleting}
      onConfirm={onDelete}
      onCancel={onCancel}
    />
  );
}
