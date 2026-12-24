import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { WorldList } from '@castleroyale/contracts';

import { authenticatedRequest } from '@/api/client';
import { getAccountKind, getTokens } from '@/features/auth/SecureStorage';
import { useTranslation } from '@/i18n/useTranslation';
import { Button } from '@/shared/components/Button';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { SceneMessage } from '@/shared/components/SceneMessage';

/** A quick start goes straight to its screen, without flashing a message on the way. */
const QUIET_START_MS = 500;

type Opening =
  | { status: 'quiet' | 'working' }
  | { status: 'ready'; href: '/auth/login' | '/onboarding' | '/(tabs)/city' }
  /** An account is stored, but the player did not pass the device's unlock. */
  | { status: 'locked' }
  /** The device failed to read what it stored. */
  | { status: 'unreadable' }
  | { status: 'failed'; error: unknown };

async function hasTokens(): Promise<boolean> {
  const { access, refresh } = await getTokens();
  return Boolean(access || refresh);
}

/**
 * Signing in replaces the stored tokens, and a guest who loses them loses the
 * city. So the login is only for a device without an account, or for a session
 * the server refused: the client removes the tokens then, and only then.
 */
async function resolveOpening(): Promise<Opening> {
  try {
    if (!(await hasTokens())) {
      // A refused unlock also reads as no tokens, but the account kind is still there:
      // it needs no unlock, and leaves the device together with the tokens.
      return (await getAccountKind()) === null
        ? { status: 'ready', href: '/auth/login' }
        : { status: 'locked' };
    }
  } catch {
    return { status: 'unreadable' };
  }

  try {
    const { worlds } = await authenticatedRequest<WorldList>('/game/worlds');
    const hasCity = worlds.some((world) => world.has_player);
    return { status: 'ready', href: hasCity ? '/(tabs)/city' : '/onboarding' };
  } catch (error) {
    const isSessionOver = !(await hasTokens().catch(() => true));
    return isSessionOver ? { status: 'ready', href: '/auth/login' } : { status: 'failed', error };
  }
}

export default function Index() {
  const { t } = useTranslation();
  const [opening, setOpening] = useState<Opening>({ status: 'quiet' });

  const open = useCallback(() => {
    void resolveOpening().then(setOpening);
  }, []);

  useEffect(() => {
    open();
    const timer = setTimeout(() => {
      setOpening((current) => (current.status === 'quiet' ? { status: 'working' } : current));
    }, QUIET_START_MS);
    return () => clearTimeout(timer);
  }, [open]);

  function retry() {
    setOpening({ status: 'working' });
    open();
  }

  switch (opening.status) {
    case 'quiet':
      return null;
    case 'working':
      return <SceneMessage tone="working" title={t('city.loading')} />;
    case 'ready':
      return <Redirect href={opening.href} />;
    case 'locked':
      // No retry: the refusal is remembered until the app is closed.
      return (
        <SceneMessage
          tone="problem"
          title={t('auth.biometric_required')}
          detail={t('auth.session_locked')}
          action={
            <Button
              variant="secondary"
              title={t('auth.back_to_sign_in')}
              onPress={() => router.replace('/auth/login')}
            />
          }
        />
      );
    case 'unreadable':
      return (
        <SceneMessage
          tone="problem"
          title={t('auth.session_unreadable')}
          action={<Button variant="secondary" title={t('common.retry')} onPress={retry} />}
        />
      );
    case 'failed':
      return <FailureMessage error={opening.error} onRetry={retry} />;
  }
}
