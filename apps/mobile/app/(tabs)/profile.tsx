import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GameBootstrap } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '@/api/client';
import { clearTokens, getAccountKind, type AccountKind } from '@/features/auth/SecureStorage';
import { useCameraStore } from '@/features/world/state/cameraStore';
import { ActionError } from '@/shared/components/ActionError';
import { BehindSheet } from '@/shared/components/BehindSheet';
import { PALACE_ART } from '@/shared/components/buildingArt';
import { Badge, type BadgeProps } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { DeleteAccountConfirm } from '@/shared/components/DeleteAccountConfirm';
import { FittedArt } from '@/shared/components/FittedArt';
import { LinkAccountButton } from '@/shared/components/LinkAccountButton';
import { LogoutConfirm } from '@/shared/components/LogoutConfirm';
import { TabQueryScreen } from '@/shared/components/TabQueryScreen';
import { Text } from '@/shared/components/Text';
import { errorKey } from '@/shared/utils/failure';
import { useFocusReturn } from '@/shared/utils/useFocusReturn';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useScreenReader } from '@/shared/utils/useScreenReader';
import { useTabQuery } from '@/shared/utils/useTabQuery';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * A POST that is safe to repeat: for an account that already has a player, the
 * server changes nothing in the game, as in `GET /game/city`, which runs the same
 * service. It does keep one idempotency record per call.
 */
// The policy the server publishes, in the language the app is showing.
const PRIVACY_URL = 'https://castleroyale.ricasolucoes.com.br/privacy';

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
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const profileQuery = useTabQuery(PROFILE_QUERY);
  const isTablet = useIsTablet();
  const { width, fontScale } = useWindowDimensions();
  // What `describeFailure` calls offline. A server that fails is not.
  const isDeviceOffline = useIsDeviceOffline();
  const isOffline = isDeviceOffline || profileQuery.isPaused;
  const sheetFocus = useFocusReturn(useScreenReader());
  const logoutButton = useRef<View>(null);
  const isLeaving = useRef(false);
  const hasLeft = useRef(false);
  const confirmationCount = useRef(0);
  // Which confirmation is open. Numbered, because a sheet dragged closed reports
  // it only after settling, when the player may have asked for the next one.
  const [confirmation, setConfirmation] = useState<number | null>(null);
  const deleteButton = useRef<View>(null);
  const isDeleting = useRef(false);
  const deletionCount = useRef(0);
  // Numbered for the same reason.
  const [deletion, setDeletion] = useState<number | null>(null);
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
        setDeletion(null);
      };
    }, []),
  );

  async function leaveForLogin() {
    await clearTokens();
    hasLeft.current = true;
    router.replace('/auth/login');
  }

  const logout = useMutation({
    mutationFn: () =>
      apiRequest<unknown>('/auth/logout', { method: 'POST' }, { authenticated: true }),
    // Without a connection the default mode would wait for one, and never leave.
    networkMode: 'always',
    onSettled: leaveForLogin,
  });

  // Unlike leaving, a failure here keeps the player: the account still exists.
  const erasure = useMutation({
    mutationFn: () =>
      apiRequest<unknown>('/auth/account', { method: 'DELETE' }, { authenticated: true }),
    networkMode: 'always',
    onSuccess: leaveForLogin,
    // The server no longer knows the session: there is no account to stay in.
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 401) await leaveForLogin();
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
    if (isLeaving.current) return;
    if (kind === 'guest' || kind === 'unknown') {
      sheetFocus.openedBy(() => logoutButton.current);
      setConfirmation(++confirmationCount.current);
    } else leave();
  }

  const cancelLogout = useCallback(() => {
    if (confirmation !== confirmationCount.current) return;
    sheetFocus.closing();
    setConfirmation(null);
  }, [confirmation, sheetFocus]);

  function askToDelete() {
    erasure.reset();
    setConfirmation(null);
    sheetFocus.openedBy(() => deleteButton.current);
    setDeletion(++deletionCount.current);
  }

  function deleteAccount() {
    if (isDeleting.current) return;
    isDeleting.current = true;
    erasure.mutate(undefined, {
      onSettled: () => {
        isDeleting.current = hasLeft.current;
      },
    });
  }

  const cancelDeletion = useCallback(() => {
    if (deletion !== deletionCount.current) return;
    sheetFocus.closing();
    setDeletion(null);
  }, [deletion, sheetFocus]);

  const nameVariant = isTablet ? 'title' : 'heading';
  const textVariant = isTablet ? 'heading' : 'body';
  // One size up, but still the weight of running text.
  const textStyle = { fontWeight: theme.typography.body.weight } as const;
  const smallVariant = isTablet ? 'heading' : 'caption';
  // Text enlarged past what half the width can hold, with the longest button label on
  // one line, goes back to a single column.
  const columnWidth = (width - theme.spacing.lg * 3) / 2;
  const isSplit = isTablet && columnWidth >= theme.spacing['3xl'] * 6 * fontScale;

  const styles = StyleSheet.create({
    // Side by side on a tablet; on a phone, one column in the same order.
    columns: { flexDirection: isSplit ? 'row' : 'column', gap: theme.spacing.lg },
    column: { gap: theme.spacing.lg, ...(isSplit && { flex: 1 }) },
    card: { gap: theme.spacing.md },
    // Level with the account beside it, so both columns end on one line.
    placeCard: {
      gap: theme.spacing.md,
      ...(isSplit && { flexGrow: 1, justifyContent: 'space-evenly' }),
    },
    playerCard: { gap: theme.spacing.xs },
    accountHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    // The label over its value on a tablet, which has the height for it.
    row: isTablet
      ? {}
      : { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.md },
    rowLabel: { ...textStyle, ...(!isTablet && { minWidth: theme.spacing['3xl'] + theme.spacing.lg }) },
    rowValue: { gap: theme.spacing.xs, ...(!isTablet && { flex: 1 }) },
  });

  // With the confirmation open, its button is the one that was pressed.
  const isLeavingHere = logout.isPending && confirmation === null;
  const openLink = () => router.push('/auth/upgrade');
  const placeRow = (label: string, value: string, detail?: string) => (
    <View style={styles.row}>
      <Text variant={textVariant} color={theme.color.text.secondary} style={styles.rowLabel}>
        {label}
      </Text>
      <View style={styles.rowValue}>
        <Text
          variant={isTablet ? 'title' : 'body'}
          // As large as the title of the account on a tablet, so lighter than it.
          style={{ fontWeight: theme.typography[isTablet ? 'label' : 'body'].weight }}
        >
          {value}
        </Text>
        {detail !== undefined && (
          <Text variant={smallVariant} color={theme.color.text.secondary} style={textStyle}>
            {detail}
          </Text>
        )}
      </View>
    </View>
  );

  const wayOut = (
    <>
      {logout.error && <ActionError isLarge={isTablet} message={t(errorKey(logout.error))} />}
      <Button
        // With nothing loaded, never larger than the button that tries again.
        isLarge={isTablet && hasProfile}
        ref={logoutButton}
        title={isLeavingHere ? t('profile.logging_out') : t('profile.logout')}
        onPress={askToLogout}
        loading={isLeavingHere}
        variant="secondary"
        // With nothing loaded, trying again is the main action.
        {...(!hasProfile && { style: { alignSelf: 'center' } })}
      />
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      <BehindSheet style={{ flex: 1 }}>
        <TabQueryScreen
          query={profileQuery}
          title={t('profile.title')}
          loadingMessage={t('profile.loading')}
          staleMessage={t('profile.stale')}
          fillsWidth={isTablet}
          // With a profile it goes under the account, in the same column.
          footer={!hasProfile && wayOut}
        >
          {(profile) => (
            <>
              {isTablet && <FittedArt testID="profile-art" art={PALACE_ART} />}
              <View testID="profile-columns" style={styles.columns}>
                <View style={styles.column}>
                  <Card style={styles.playerCard}>
                    <Text variant={isTablet ? 'display' : 'heading'}>{profile.player.name}</Text>
                    <Text variant={smallVariant} color={theme.color.text.secondary} style={textStyle}>
                      {t('profile.player')}
                    </Text>
                  </Card>

                  <Card style={styles.placeCard}>
                    {placeRow(t('profile.world'), profile.world.name)}
                    {placeRow(
                      t('profile.city'),
                      t(profile.city.name_key),
                      t('world.coordinates', { x: profile.city.x, y: profile.city.y }),
                    )}
                  </Card>
                </View>

                <View style={styles.column}>
                  {account && (
                    <Card style={styles.card}>
                      <View style={styles.accountHeader}>
                        <Text accessibilityRole="header" variant={nameVariant}>{t('profile.account')}</Text>
                        {account.badge && (
                          <Badge isLarge={isTablet} label={t(account.badge.label)} variant={account.badge.variant} />
                        )}
                      </View>
                      <Text variant={textVariant} style={textStyle}>
                        {t(account.copy)}
                      </Text>
                      {account.canLink && <LinkAccountButton isOffline={isOffline} onPress={openLink} />}
                      <Button
                        isLarge={isTablet}
                        title={t('profile.privacy')}
                        onPress={() => void Linking.openURL(`${PRIVACY_URL}?locale=${locale}`)}
                        variant="secondary"
                      />
                    </Card>
                  )}
                  {wayOut}
                  {account && (
                    <Button
                      ref={deleteButton}
                      isLarge={isTablet}
                      title={t('profile.delete_account')}
                      onPress={askToDelete}
                      variant="danger"
                      // Beyond the gap of the column: the one action here that has no way back.
                      style={{ marginTop: theme.spacing.lg }}
                    />
                  )}
                </View>
              </View>
            </>
          )}
        </TabQueryScreen>
      </BehindSheet>

      {confirmation !== null && (kind === 'guest' || kind === 'unknown') && (
        <LogoutConfirm
          key={confirmation}
          accountKind={kind}
          isOffline={isOffline}
          isLoggingOut={logout.isPending}
          onLink={openLink}
          onLogout={leave}
          onCancel={cancelLogout}
        />
      )}

      {deletion !== null && (
        <DeleteAccountConfirm
          key={deletion}
          isDeleting={erasure.isPending}
          {...(erasure.error && { error: t(errorKey(erasure.error)) })}
          onDelete={deleteAccount}
          onCancel={cancelDeletion}
        />
      )}
    </View>
  );
}
