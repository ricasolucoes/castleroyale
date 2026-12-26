import { useState } from 'react';
import { router } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { GameBootstrap, WorldList, WorldOption } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '@/api/client';
import { Badge, type BadgeProps } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { REALM_ART } from '@/shared/components/buildingArt';
import { Card } from '@/shared/components/Card';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { FittedArt } from '@/shared/components/FittedArt';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { SpokenAlert } from '@/shared/components/SpokenAlert';
import { SheetText } from '@/shared/components/SheetContent';
import { TextField } from '@/shared/components/TextField';
import { describeFailure, type Failure } from '@/shared/utils/failure';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsAwaitingConnection } from '@/shared/utils/useIsAwaitingConnection';
import { useIsOutdated } from '@/shared/utils/useIsOutdated';
import { useIsTablet } from '@/shared/utils/useIsTablet';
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
  const isTablet = useIsTablet();
  const { fontScale } = useWindowDimensions();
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
    // On a tablet, wide enough for the subtitle to fit on one line in every language.
    maxWidth: theme.spacing['3xl'] * (isTablet ? 15 : 12),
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
      // What the illustration cannot use is shared above it and below the worlds.
      flexGrow: 1,
      justifyContent: 'center',
      ...(isTablet && { paddingBottom: insets.bottom + theme.spacing.lg }),
    },
    // On a tablet, content and button are one group, centred in what the screen leaves.
    group: { flexGrow: 1, justifyContent: 'center', gap: theme.spacing.xl },
    groupActions: { gap: theme.spacing.md },
    // One line is always kept: what is missing goes away, or a short failure comes, and
    // nothing moves.
    notes: {
      minHeight: theme.spacing['2xl'] * Math.max(1, fontScale),
      justifyContent: 'flex-end',
      gap: theme.spacing.sm,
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
    return <SceneMessage tone="working" title={t('auth.worlds_loading')} art={REALM_ART} />;
  }

  const retry = (
    <Button
      isLarge={isTablet}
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
        art={REALM_ART}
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
        art={REALM_ART}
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

  const failure = enterError && (
    <SpokenAlert message={t(enterError.message)} style={styles.error}>
      <MaterialCommunityIcons
        aria-hidden
        name={enterError.icon}
        size={theme.spacing.xl}
        color={enterError.cause === 'offline' ? theme.color.text.secondary : theme.color.danger}
      />
      <SheetText style={styles.errorText}>{t(enterError.message)}</SheetText>
    </SpokenAlert>
  );
  const missingText = missing && (
    <SheetText variant="label" color={theme.color.text.secondary}>
      {t(missing)}
    </SheetText>
  );

  const content = (
    <>
      <FittedArt testID="onboarding-art" art={REALM_ART} isCompact />
      <View style={styles.heading}>
        <SheetText accessibilityRole="header" variant="display">
          {t('auth.onboarding_title')}
        </SheetText>
        {openWorlds.length > 0 && (
          <SheetText color={theme.color.text.secondary}>{t('auth.onboarding_subtitle')}</SheetText>
        )}
      </View>
      {openWorlds.length > 0 && (
        <TextField
          isLarge={isTablet}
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
                  size={theme.spacing[isTablet ? '2xl' : 'xl']}
                  color={selected ? theme.color.accent.bronze : theme.color.text.secondary}
                />
                <View style={styles.worldCopy}>
                  <SheetText
                    variant="heading"
                    color={unavailable ? theme.color.text.secondary : theme.color.text.primary}
                  >
                    {world.name}
                  </SheetText>
                  <SheetText variant="label" color={theme.color.text.secondary}>
                    {population}
                  </SheetText>
                </View>
                <Badge isLarge={isTablet} label={status} variant={STATUS_BADGE[world.status]} />
              </Card>
            </Pressable>
          );
        })}
      </View>
    </>
  );

  const actions =
    openWorlds.length === 0 ? (
      <>
        {failure}
        <SheetText>{t('auth.worlds_none_open')}</SheetText>
        <SheetText variant="label" color={theme.color.text.secondary}>
          {t('auth.worlds_retry_later')}
        </SheetText>
        {retry}
      </>
    ) : (
      <>
        {isTablet ? (
          <View style={styles.notes}>
            {failure}
            {missingText}
          </View>
        ) : (
          <>
            {failure}
            {missingText}
          </>
        )}
        <Button
          isLarge={isTablet}
          title={isEntering ? t('auth.entering_world') : t('auth.enter_world')}
          accessibilityHint={missing ? t(missing) : undefined}
          loading={isEntering}
          disabled={missing !== null}
          onPress={() => void enterWorld()}
        />
      </>
    );

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {isTablet ? (
          <View style={styles.group}>
            {content}
            <View style={styles.groupActions}>{actions}</View>
          </View>
        ) : (
          content
        )}
      </ScrollView>

      {!isTablet && (
        <View style={styles.footer}>
          <View style={styles.footerContent}>{actions}</View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
