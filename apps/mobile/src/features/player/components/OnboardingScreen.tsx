import { useState } from 'react';
import { router } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { GameBootstrap, WorldList, WorldOption } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '@/api/client';
import { Badge, type BadgeProps } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { Text } from '@/shared/components/Text';
import { TextField } from '@/shared/components/TextField';
import { describeFailure, type Failure } from '@/shared/utils/failure';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsAwaitingConnection } from '@/shared/utils/useIsAwaitingConnection';
import { useIsOutdated } from '@/shared/utils/useIsOutdated';
import { useQueryRetry } from '@/shared/utils/useQueryRetry';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

const STATUS_BADGE: Record<WorldOption['status'], NonNullable<BadgeProps['variant']>> = {
  open: 'success',
  full: 'warning',
  closed: 'danger',
};

const WORLDS_KEY = ['game', 'worlds'];

/** What still keeps the player from entering, as a translation key. */
function missingKey(hasName: boolean, hasWorld: boolean): string | null {
  if (!hasName && !hasWorld) return 'auth.missing_name_and_world';
  if (!hasName) return 'auth.missing_name';
  return hasWorld ? null : 'auth.missing_world';
}

export function OnboardingScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t, locale } = useTranslation();
  const [chosenWorldId, setChosenWorldId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [isEntering, setIsEntering] = useState(false);
  const [enterError, setEnterError] = useState<Failure | null>(null);
  const worldsQuery = useQuery({
    queryKey: WORLDS_KEY,
    queryFn: () => apiRequest<WorldList>('/game/worlds', {}, { authenticated: true }),
    networkMode: 'offlineFirst',
  });
  const isOutdated = useIsOutdated(worldsQuery);
  const isPaused = useIsAwaitingConnection(worldsQuery);
  const retryFirstLoad = useQueryRetry(WORLDS_KEY, worldsQuery);

  const column = {
    width: '100%',
    maxWidth: theme.spacing['3xl'] * 12,
    alignSelf: 'center',
    paddingHorizontal: theme.spacing.lg,
  } as const;
  const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.color.bg.base },
    content: {
      ...column,
      gap: theme.spacing.lg,
      paddingTop: insets.top + theme.spacing.lg,
      paddingBottom: theme.spacing.lg,
    },
    heading: { gap: theme.spacing.xs },
    worlds: { gap: theme.spacing.sm },
    world: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    selected: { borderColor: theme.color.accent.bronze },
    unavailable: { backgroundColor: theme.color.bg.sunken, elevation: theme.elevation.flat },
    worldCopy: { flex: 1, gap: theme.spacing.xs },
    footer: { borderTopWidth: 1, borderTopColor: theme.color.border.subtle },
    footerContent: {
      ...column,
      gap: theme.spacing.sm,
      paddingTop: theme.spacing.md,
      paddingBottom: insets.bottom + theme.spacing.lg,
    },
    error: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
    errorText: { flex: 1 },
  });

  if (!worldsQuery.data && !isOutdated) {
    return <SceneMessage tone="working" title={t('auth.worlds_loading')} />;
  }

  const retry = (
    <Button
      title={worldsQuery.isFetching ? t('auth.worlds_loading') : t('common.retry')}
      loading={worldsQuery.isFetching}
      onPress={() => void worldsQuery.refetch()}
    />
  );

  // A failed refresh keeps the list already on screen; the server re-checks the choice anyway.
  if (!worldsQuery.data) {
    return (
      <FailureMessage
        error={worldsQuery.error}
        isPaused={isPaused}
        onRetry={retryFirstLoad}
      />
    );
  }

  const { worlds } = worldsQuery.data;
  if (worlds.length === 0) {
    return (
      <SceneMessage
        tone="empty"
        title={t('auth.worlds_empty')}
        detail={t('auth.worlds_retry_later')}
        action={retry}
      />
    );
  }

  const openWorlds = worlds.filter((world) => world.status === 'open');
  const onlyOpenWorld = openWorlds.length === 1 ? openWorlds[0] : undefined;
  // Looked up among the open ones, so a world that fills up stops being the choice.
  const selectedWorld = openWorlds.find((world) => world.id === chosenWorldId) ?? onlyOpenWorld;
  const missing = missingKey(name.trim().length > 0, selectedWorld !== undefined);

  async function enterWorld() {
    if (!selectedWorld || missing || isEntering) return;

    setIsEntering(true);
    setEnterError(null);
    try {
      await apiRequest<GameBootstrap>(
        `/game/worlds/${encodeURIComponent(selectedWorld.id)}/select`,
        { method: 'POST', body: JSON.stringify({ world_id: selectedWorld.id, name }) },
        { authenticated: true },
      );
      router.replace('/(tabs)/city');
    } catch (error) {
      setEnterError(describeFailure(error));
      if (error instanceof ApiError && ['WORLD_FULL', 'WORLD_CLOSED'].includes(error.code)) {
        void worldsQuery.refetch();
      }
    } finally {
      setIsEntering(false);
    }
  }

  function worldIcon(world: WorldOption) {
    if (world.status === 'full') return 'account-group';
    if (world.status === 'closed') return 'lock';
    return world.id === selectedWorld?.id ? 'check-circle' : 'circle-outline';
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <Text variant="display">{t('auth.onboarding_title')}</Text>
          {openWorlds.length > 0 && (
            <Text color={theme.color.text.secondary}>{t('auth.onboarding_subtitle')}</Text>
          )}
        </View>
        {openWorlds.length > 0 && (
          <TextField
            label={t('auth.player_name')}
            hint={t('auth.player_name_hint')}
            autoCapitalize="words"
            autoCorrect={false}
            editable={!isEntering}
            onChangeText={(value) => {
              setName(value);
              setEnterError(null);
            }}
            placeholder={t('auth.player_name_placeholder')}
            returnKeyType="done"
            value={name}
          />
        )}
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('auth.worlds_label')}
          style={styles.worlds}
        >
          {worlds.map((world) => {
            const unavailable = world.status !== 'open';
            const selected = world.id === selectedWorld?.id;
            const status = t(`auth.world_${world.status}`);
            const population = t('auth.world_population', {
              population: formatInteger(world.population, locale),
              capacity: formatInteger(world.capacity, locale),
            });
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={`${world.name}, ${status}, ${population}`}
                aria-checked={selected}
                aria-disabled={unavailable}
                disabled={unavailable || isEntering}
                key={world.id}
                onPress={() => {
                  setChosenWorldId(world.id);
                  setEnterError(null);
                }}
              >
                <Card
                  style={{
                    ...styles.world,
                    ...(selected ? styles.selected : {}),
                    ...(unavailable ? styles.unavailable : {}),
                  }}
                >
                  <MaterialCommunityIcons
                    name={worldIcon(world)}
                    size={theme.spacing.xl}
                    color={selected ? theme.color.accent.bronze : theme.color.text.secondary}
                  />
                  <View style={styles.worldCopy}>
                    <Text
                      variant="heading"
                      color={unavailable ? theme.color.text.secondary : theme.color.text.primary}
                    >
                      {world.name}
                    </Text>
                    <Text variant="label" color={theme.color.text.secondary}>
                      {population}
                    </Text>
                  </View>
                  <Badge label={status} variant={STATUS_BADGE[world.status]} />
                </Card>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.footerContent}>
          {enterError && (
            <View accessibilityLiveRegion="polite" style={styles.error}>
              <MaterialCommunityIcons
                aria-hidden
                name={enterError.icon}
                size={theme.spacing.xl}
                color={
                  enterError.cause === 'offline' ? theme.color.text.secondary : theme.color.danger
                }
              />
              <Text style={styles.errorText}>{t(enterError.message)}</Text>
            </View>
          )}
          {openWorlds.length === 0 ? (
            <>
              <Text>{t('auth.worlds_none_open')}</Text>
              <Text variant="label" color={theme.color.text.secondary}>
                {t('auth.worlds_retry_later')}
              </Text>
              {retry}
            </>
          ) : (
            <>
              {missing && (
                <Text variant="label" color={theme.color.text.secondary}>
                  {t(missing)}
                </Text>
              )}
              <Button
                title={isEntering ? t('auth.entering_world') : t('auth.enter_world')}
                accessibilityHint={missing ? t(missing) : undefined}
                loading={isEntering}
                disabled={missing !== null}
                onPress={() => void enterWorld()}
              />
            </>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
