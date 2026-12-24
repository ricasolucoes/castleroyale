import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GameBootstrap } from '@castleroyale/contracts';

import { apiRequest } from '@/api/client';
import { clearTokens, getAccountKind, type AccountKind } from '@/features/auth/SecureStorage';
import { useCameraStore } from '@/features/world/state/cameraStore';
import { ActionError } from '@/shared/components/ActionError';
import { Badge, type BadgeProps } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { LogoutConfirm } from '@/shared/components/LogoutConfirm';
import { TabQueryScreen } from '@/shared/components/TabQueryScreen';
import { Text } from '@/shared/components/Text';
import { errorKey } from '@/shared/utils/failure';
import { useTabQuery } from '@/shared/utils/useTabQuery';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * A POST that is safe to repeat: for an account that already has a player, the
 * server changes nothing in the game, as in `GET /game/city`, which runs the same
 * service. It does keep one idempotency record per call.
 */
const PROFILE_QUERY = {
  queryKey: ['game', 'profile'],
  queryFn: () =>
    apiRequest<GameBootstrap>('/game/bootstrap', { method: 'POST' }, { authenticated: true }),
};

/** `unknown` is a session older than the marker: it may or may not be linked already. */
const ACCOUNT_BLOCK: Record<
  AccountKind | 'unknown',
  { copy: string; canLink: boolean; badge?: { label: string; variant: NonNullable<BadgeProps['variant']> } }
> = {
  guest: {
    copy: 'profile.account_guest_copy',
    canLink: true,
    badge: { label: 'profile.account_guest', variant: 'warning' },
  },
  email: {
    copy: 'profile.account_email_copy',
    canLink: false,
    badge: { label: 'profile.account_protected', variant: 'success' },
  },
  social: {
    copy: 'profile.account_social_copy',
    canLink: false,
    badge: { label: 'profile.account_protected', variant: 'success' },
  },
  unknown: { copy: 'profile.account_unknown_copy', canLink: true },
};

export default function ProfileScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const profileQuery = useTabQuery(PROFILE_QUERY);
  const logoutButton = useRef<View>(null);
  const isLeaving = useRef(false);
  const hasLeft = useRef(false);
  const confirmationCount = useRef(0);
  // Which confirmation is open. Numbered, because a sheet dragged closed reports
  // it only after settling, when the player may have asked for the next one.
  const [confirmation, setConfirmation] = useState<number | null>(null);
  // Null until read, so the block never flashes the wrong account state.
  const [accountKind, setAccountKind] = useState<AccountKind | 'unknown' | null>(null);

  // On focus, not on mount: the tab stays mounted while the player links an email.
  useFocusEffect(
    useCallback(() => {
      let isCurrent = true;
      getAccountKind()
        .catch(() => null)
        .then((kind) => {
          if (isCurrent) setAccountKind(kind ?? 'unknown');
        });
      return () => {
        isCurrent = false;
        setConfirmation(null);
      };
    }, []),
  );

  const logout = useMutation({
    mutationFn: () =>
      apiRequest<unknown>('/auth/logout', { method: 'POST' }, { authenticated: true }),
    // Without a connection the default mode would wait for one, and never leave.
    networkMode: 'always',
    onSettled: async () => {
      await clearTokens();
      hasLeft.current = true;
      router.replace('/auth/login');
    },
  });

  // The next account must not open on this one's data. Only once the tabs are
  // gone: a screen still mounted would ask for it again, without a session.
  useEffect(
    () => () => {
      if (!hasLeft.current) return;
      queryClient.clear();
      useCameraStore.getState().clearSelection();
    },
    [queryClient],
  );

  const kind = accountKind ?? 'unknown';
  const hasProfile = profileQuery.data !== undefined;
  const account = accountKind && ACCOUNT_BLOCK[accountKind];

  // `isPending` only disables the buttons on the next render, too late for two
  // presses at once.
  function leave() {
    if (isLeaving.current) return;
    isLeaving.current = true;
    logout.mutate(undefined, {
      onSettled: () => {
        isLeaving.current = hasLeft.current;
      },
    });
  }

  function askToLogout() {
    if (kind === 'guest' || kind === 'unknown') setConfirmation(++confirmationCount.current);
    else leave();
  }

  const cancelLogout = useCallback(() => {
    if (confirmation !== confirmationCount.current) return;
    setConfirmation(null);
    if (Platform.OS === 'web') logoutButton.current?.focus();
  }, [confirmation]);

  const styles = StyleSheet.create({
    section: { gap: theme.spacing.xs },
    identity: { gap: theme.spacing.md },
    identityHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    identityCopy: { flex: 1, gap: theme.spacing.xs },
  });

  return (
    <View style={{ flex: 1 }}>
      <TabQueryScreen
        query={profileQuery}
        title={t('profile.title')}
        loadingMessage={t('profile.loading')}
        staleMessage={t('profile.stale')}
        footer={
          <>
            {logout.error && <ActionError message={t(errorKey(logout.error))} />}
            <Button
              ref={logoutButton}
              title={logout.isPending ? t('profile.logging_out') : t('profile.logout')}
              onPress={askToLogout}
              disabled={logout.isPending}
              variant="danger"
              // With nothing loaded, trying again is the main action.
              {...(!hasProfile && { style: { alignSelf: 'center' } })}
            />
          </>
        }
      >
        {(profile) => (
          <>
            <Card style={styles.identity}>
              <View style={styles.identityHeader}>
                <View style={styles.identityCopy}>
                  <Text variant="heading">{profile.player.name}</Text>
                  <Text variant="caption" color={theme.color.text.secondary}>
                    {t('profile.player')}
                  </Text>
                </View>
                <Badge label={t('profile.active')} variant="success" />
              </View>
            </Card>

            {account && (
              <Card style={styles.identity}>
                <View style={styles.identityHeader}>
                  <Text variant="heading">{t('profile.account')}</Text>
                  {account.badge && (
                    <Badge label={t(account.badge.label)} variant={account.badge.variant} />
                  )}
                </View>
                <Text>{t(account.copy)}</Text>
                {account.canLink && (
                  <Button title={t('profile.link_email')} onPress={() => router.push('/auth/upgrade')} />
                )}
              </Card>
            )}

            <Card style={styles.section}>
              <Text variant="heading">{t('profile.world')}</Text>
              <Text>{profile.world.name}</Text>
              <Text variant="caption" color={theme.color.text.secondary}>
                {t('profile.world_code', { code: profile.world.code })}
              </Text>
            </Card>

            <Card style={styles.section}>
              <Text variant="heading">{t('profile.city')}</Text>
              <Text>{t(profile.city.name_key)}</Text>
              <Text variant="caption" color={theme.color.text.secondary}>
                {t('world.coordinates', { x: profile.city.x, y: profile.city.y })}
              </Text>
            </Card>
          </>
        )}
      </TabQueryScreen>

      {confirmation !== null && (kind === 'guest' || kind === 'unknown') && (
        <LogoutConfirm
          key={confirmation}
          accountKind={kind}
          isLoggingOut={logout.isPending}
          onLink={() => router.push('/auth/upgrade')}
          onLogout={leave}
          onCancel={cancelLogout}
        />
      )}
    </View>
  );
}
