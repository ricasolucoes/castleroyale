import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { GameBootstrap } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '@/api/client';
import { clearTokens, getAccountKind, type AccountKind } from '@/features/auth/SecureStorage';
import { Badge, type BadgeProps } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { Skeleton } from '@/shared/components/Skeleton';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

function errorKey(error: unknown): string {
  return error instanceof ApiError ? `errors.${error.code}` : 'errors.network';
}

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
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [logoutError, setLogoutError] = useState<string | null>(null);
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
      };
    }, []),
  );

  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.color.bg.base },
    content: {
      flexGrow: 1,
      width: '100%',
      maxWidth: theme.spacing['3xl'] * 12,
      alignSelf: 'center',
      gap: theme.spacing.lg,
      paddingHorizontal: theme.spacing.lg,
      paddingBottom: theme.spacing['2xl'],
    },
    heading: { gap: theme.spacing.xs },
    identity: { gap: theme.spacing.md },
    identityHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    identityCopy: { flex: 1, gap: theme.spacing.xs },
    loading: { gap: theme.spacing.md },
    error: { gap: theme.spacing.md },
    errorRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
    errorText: { flex: 1 },
  });
  const profileQuery = useQuery({
    queryKey: ['game', 'profile'],
    queryFn: () =>
      apiRequest<GameBootstrap>('/game/bootstrap', { method: 'POST' }, { authenticated: true }),
  });
  const logout = useMutation({
    mutationFn: () =>
      apiRequest<unknown>('/auth/logout', { method: 'POST' }, { authenticated: true }),
    onError: (error) => setLogoutError(errorKey(error)),
    onSettled: async () => {
      await clearTokens();
      router.replace('/auth/login');
    },
  });

  // `danger` marks the icon only: as text it stays under 4.5:1 on the dark theme.
  const errorMessage = (key: string) => (
    <View accessibilityLiveRegion="polite" style={styles.errorRow}>
      <MaterialCommunityIcons
        aria-hidden
        name="alert-circle-outline"
        size={theme.spacing.xl}
        color={theme.color.danger}
      />
      <Text style={styles.errorText}>{t(key)}</Text>
    </View>
  );

  if (profileQuery.isPending) {
    return (
      <View
        style={[
          styles.loading,
          { flex: 1, backgroundColor: theme.color.bg.base, padding: insets.top + theme.spacing.lg },
        ]}
      >
        <Skeleton height={theme.spacing['2xl']} />
        <Skeleton height={theme.spacing['3xl'] * 2} />
        <Skeleton height={theme.spacing['3xl']} />
      </View>
    );
  }

  if (profileQuery.error || !profileQuery.data) {
    return (
      <View
        style={[
          styles.error,
          { flex: 1, backgroundColor: theme.color.bg.base, padding: insets.top + theme.spacing.lg },
        ]}
      >
        {errorMessage(errorKey(profileQuery.error))}
        <Button
          title={t('common.retry')}
          variant="secondary"
          onPress={() => void profileQuery.refetch()}
        />
      </View>
    );
  }

  const profile = profileQuery.data;
  const account = accountKind && ACCOUNT_BLOCK[accountKind];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + theme.spacing.lg }]}
    >
      <View style={styles.heading}>
        <Text variant="display">{t('profile.title')}</Text>
        <Text color={theme.color.text.secondary}>{t('profile.subtitle')}</Text>
      </View>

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

      <Card style={styles.heading}>
        <Text variant="heading">{t('profile.world')}</Text>
        <Text>{profile.world.name}</Text>
        <Text variant="caption" color={theme.color.text.secondary}>
          {t('profile.world_code', { code: profile.world.code })}
        </Text>
      </Card>

      <Card style={styles.heading}>
        <Text variant="heading">{t('profile.city')}</Text>
        <Text>{t(profile.city.name_key)}</Text>
        <Text variant="caption" color={theme.color.text.secondary}>
          {t('world.coordinates', { x: profile.city.x, y: profile.city.y })}
        </Text>
      </Card>

      {logoutError && errorMessage(logoutError)}
      <Button
        title={logout.isPending ? t('profile.logging_out') : t('profile.logout')}
        variant="danger"
        onPress={() => {
          setLogoutError(null);
          logout.mutate();
        }}
        disabled={logout.isPending}
      />
      {logout.isPending && <ActivityIndicator color={theme.color.accent.bronze} />}
    </ScrollView>
  );
}
