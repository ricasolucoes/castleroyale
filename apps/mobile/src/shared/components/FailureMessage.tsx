import { Button } from '@/shared/components/Button';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { describeFailure } from '@/shared/utils/failure';
import { useTranslation } from '@/i18n/useTranslation';

export type FailureMessageProps = {
  error: unknown;
  /** The request is waiting for the device to be back online. */
  isPaused?: boolean;
  /** Names what failed, when the screen has more than one thing to load. */
  title?: string;
  onRetry: () => void;
};

/** What a scene shows when it has nothing to show because a request failed. */
export function FailureMessage({ error, isPaused, title, onRetry }: FailureMessageProps) {
  const { t } = useTranslation();
  const failure = describeFailure(error, isPaused);
  const isOffline = failure.cause === 'offline';
  const isNamed = title !== undefined && !isOffline;

  return (
    <SceneMessage
      tone={isOffline ? 'offline' : 'problem'}
      title={isNamed ? title : t(failure.title)}
      detail={t(isNamed ? failure.message : failure.detail)}
      action={<Button variant="secondary" title={t('common.retry')} onPress={onRetry} />}
    />
  );
}
