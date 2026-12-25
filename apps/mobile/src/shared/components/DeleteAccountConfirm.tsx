import { useState } from 'react';

import { ConfirmSheet } from '@/shared/components/ConfirmSheet';
import { useTranslation } from '@/i18n/useTranslation';

export type DeleteAccountConfirmProps = {
  /** Deleting needs the server, so without a connection it only says why it waits. */
  isOffline: boolean;
  isDeleting: boolean;
  /** Why the last attempt failed, already translated. */
  error?: string;
  onDelete: () => void;
  onCancel: () => void;
};

/** Stands between the player and erasing the account, which nothing brings back. */
export function DeleteAccountConfirm({
  isOffline,
  isDeleting,
  error,
  onDelete,
  onCancel,
}: DeleteAccountConfirmProps) {
  const { t } = useTranslation();
  const hasFailed = error !== undefined;
  // Once the connection went away, the reason of the failure before it is old news.
  const [isErrorOld, setIsErrorOld] = useState(false);
  if (isErrorOld !== (hasFailed && (isErrorOld || isOffline))) setIsErrorOld(!isErrorOld);

  return (
    <ConfirmSheet
      testID="delete-account-confirm"
      title={t('profile.delete_confirm_title')}
      message={t('profile.delete_confirm_copy')}
      error={isErrorOld ? undefined : error}
      blocked={isOffline ? t('profile.delete_offline') : undefined}
      confirmTitle={t(hasFailed ? 'profile.delete_retry' : 'profile.delete_confirm')}
      progress={
        isDeleting
          ? { title: t('profile.deleting_account'), detail: t('profile.deleting_account_next') }
          : undefined
      }
      onConfirm={onDelete}
      onCancel={onCancel}
    />
  );
}
