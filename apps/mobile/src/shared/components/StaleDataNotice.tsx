import { useState } from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Button } from '@/shared/components/Button';
import { SpokenAlert } from '@/shared/components/SpokenAlert';
import { SheetText } from '@/shared/components/SheetContent';
import { describeFailure, type Failure } from '@/shared/utils/failure';
import { useFailedAgain } from '@/shared/utils/useFailedAgain';
import { useIsAwaitingConnection } from '@/shared/utils/useIsAwaitingConnection';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type StaleDataNoticeProps = {
  error: unknown;
  /** The refresh is waiting for the device to be back online. */
  isPaused: boolean;
  /** Says that this screen's data may be old. */
  staleMessage: string;
  /**
   * What the player can do here only with a connection. Said in place of `staleMessage`
   * while the device is known to have none.
   */
  offlineMessage?: string | undefined;
  isRetrying: boolean;
  onRetry: () => void;
  /** The side margin of the content below: `sm` on the city and the map, `lg` on the lists. */
  margin?: 'sm' | 'lg';
};

/**
 * The failure the notice shows. A new attempt clears the pause before it has an answer,
 * so the reason on screen is held until then. A device known to have no connection is
 * the reason whatever the last attempt met, and at once. It stops being the reason with the
 * connection, and that failure comes back then: the reread usually starts first.
 */
function useNoticeFailure({
  error,
  isPaused,
  isRetrying,
}: Pick<StaleDataNoticeProps, 'error' | 'isPaused' | 'isRetrying'>): Failure {
  const isOffline = useIsDeviceOffline();
  const current = describeFailure(error, isPaused || isOffline);
  const [failure, setFailure] = useState(current);
  // What a paused query would be waiting for, though the new attempt has ended the pause.
  const hasNoConnection = useIsAwaitingConnection({ fetchStatus: 'paused' });
  // Connected again, only a real failure takes the place of the missing connection.
  const isOver = failure.cause === 'offline' && !hasNoConnection && Boolean(error);
  const isHeld = isRetrying && !isOffline && !isOver;
  if (!isHeld && current.message !== failure.message) setFailure(current);
  return failure;
}

/**
 * Says that what is on screen comes from an earlier read. A band in the screen's
 * flow, so it takes height from the scene instead of covering it. It is two lines at
 * 360 pt, the cause on top; a server's own reason is never shortened. On a tablet its
 * text and its button go one size up, as in the sheets.
 */
export function StaleDataNotice({
  error,
  isPaused,
  staleMessage,
  offlineMessage,
  isRetrying,
  onRetry,
  margin = 'sm',
}: StaleDataNoticeProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const isOffline = useIsDeviceOffline();
  const failure = useNoticeFailure({ error, isPaused, isRetrying });
  const detail = (isOffline && failure.cause === 'offline' && offlineMessage) || staleMessage;

  const lines = [
    failure.notice ? t(failure.notice) : detail,
    failure.notice ? detail : t(failure.message),
  ] as const;
  const [attempt, noteAttempt] = useFailedAgain(lines.join(' '), !isRetrying);

  return (
    <View
      testID="stale-data-notice"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing[margin],
        paddingVertical: theme.spacing.xs,
        backgroundColor: theme.color.hud.panel,
        borderBottomWidth: 1,
        borderBottomColor: theme.color.hud.edge,
      }}
    >
      <MaterialCommunityIcons
        aria-hidden
        name={failure.icon}
        size={theme.spacing.xl}
        color={theme.color.text.secondary}
      />
      <SpokenAlert
        isPolite
        message={lines}
        attempt={attempt}
        style={{ flex: 1, marginRight: theme.spacing.sm }}
      >
        <SheetText variant="label">{lines[0]}</SheetText>
        <SheetText variant="caption" color={theme.color.text.secondary}>
          {lines[1]}
        </SheetText>
      </SpokenAlert>
      <Button
        variant="secondary"
        isLarge={isTablet}
        // The same label while it retries, so the notice keeps its size.
        title={t('common.refresh_stale')}
        loading={isRetrying}
        onPress={() => {
          noteAttempt();
          onRetry();
        }}
      />
    </View>
  );
}
