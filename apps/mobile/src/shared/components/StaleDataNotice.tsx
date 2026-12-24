import { useState } from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { describeFailure } from '@/shared/utils/failure';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type StaleDataNoticeProps = {
  error: unknown;
  /** The refresh is waiting for the device to be back online. */
  isPaused: boolean;
  /** Says that this screen's data may be old. */
  staleMessage: string;
  isRetrying: boolean;
  onRetry: () => void;
  /** The side margin of the content below: `sm` on the city and the map, `lg` on the lists. */
  margin?: 'sm' | 'lg';
};

/**
 * Says that what is on screen comes from an earlier read. A band in the screen's
 * flow, so it takes height from the scene instead of covering it. Without an answer
 * it is two lines at 360 pt; a server's own reason is never shortened.
 */
export function StaleDataNotice({
  error,
  isPaused,
  staleMessage,
  isRetrying,
  onRetry,
  margin = 'sm',
}: StaleDataNoticeProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  // A new attempt clears the pause before it has an answer, so the reason on
  // screen is held until then.
  const current = describeFailure(error, isPaused);
  const [failure, setFailure] = useState(current);
  if (!isRetrying && current.message !== failure.message) setFailure(current);

  const isAnswer = failure.cause === 'server';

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
      <View accessibilityRole="alert" style={{ flex: 1, marginRight: theme.spacing.sm }}>
        <Text variant="label">{isAnswer ? staleMessage : t(failure.title)}</Text>
        <Text variant="caption" color={theme.color.text.secondary}>
          {isAnswer ? t(failure.message) : staleMessage}
        </Text>
      </View>
      <Button
        variant="secondary"
        // The same label while it retries, so the notice keeps its size.
        title={t('common.refresh_stale')}
        loading={isRetrying}
        onPress={onRetry}
      />
    </View>
  );
}
