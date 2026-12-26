import { useRef, useState } from 'react';

import { Button } from '@/shared/components/Button';
import type { Artwork } from '@/shared/components/FittedArt';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { describeFailure } from '@/shared/utils/failure';
import { useFailedAgain } from '@/shared/utils/useFailedAgain';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTranslation } from '@/i18n/useTranslation';

export type FailureMessageProps = {
  error: unknown;
  /** The request is waiting for the device to be back online. */
  isPaused?: boolean;
  /** Names what failed, when the screen has more than one thing to load. */
  title?: string;
  /** See `SceneMessage`. */
  art?: Artwork;
  /** The button shows progress until the promise settles. */
  onRetry: () => Promise<void> | void;
};

/**
 * What a scene shows when it has nothing to show because a request failed.
 *
 * It stays on screen through new attempts. One without data carries no error while
 * it runs, so the last known cause stays until the attempt brings another.
 */
export function FailureMessage({ error, isPaused, title, art, onRetry }: FailureMessageProps) {
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const [isRetrying, setIsRetrying] = useState(false);
  // The button only stops taking presses on the next render, too late for two at once.
  const isAsking = useRef(false);

  const current = describeFailure(error, isPaused);
  const [failure, setFailure] = useState(current);
  // A retry first cancels what is running, which can bring back an older error.
  const isKnown = !isRetrying && (Boolean(error) || isPaused === true);
  if (isKnown && current.message !== failure.message) setFailure(current);
  const [attempt, noteAttempt] = useFailedAgain(failure.message, isKnown);

  async function retry() {
    if (isAsking.current) return;
    isAsking.current = true;
    noteAttempt();
    setIsRetrying(true);
    try {
      await onRetry();
    } finally {
      isAsking.current = false;
      setIsRetrying(false);
    }
  }

  const isOffline = failure.cause === 'offline';
  const isNamed = title !== undefined && !isOffline;

  return (
    <SceneMessage
      tone={isOffline ? 'offline' : 'problem'}
      title={isNamed ? title : t(failure.title)}
      detail={t(isNamed ? failure.message : failure.detail)}
      attempt={attempt}
      {...(art && { art })}
      action={
        <Button
          isLarge={isTablet}
          title={t('common.retry')}
          loading={isRetrying}
          onPress={() => void retry()}
        />
      }
    />
  );
}
