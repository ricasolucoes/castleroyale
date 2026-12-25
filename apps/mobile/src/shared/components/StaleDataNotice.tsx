import { useState } from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Button } from '@/shared/components/Button';
import { SheetText } from '@/shared/components/SheetContent';
import { describeFailure } from '@/shared/utils/failure';
import { useIsTablet } from '@/shared/utils/useIsTablet';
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
 * flow, so it takes height from the scene instead of covering it. It is two lines at
 * 360 pt, the cause on top; a server's own reason is never shortened. On a tablet its
 * text and its button go one size up, as in the sheets.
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
  const isTablet = useIsTablet();

  // A new attempt clears the pause before it has an answer, so the reason on
  // screen is held until then.
  const current = describeFailure(error, isPaused);
  const [failure, setFailure] = useState(current);
  if (!isRetrying && current.message !== failure.message) setFailure(current);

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
        <SheetText variant="label">{failure.notice ? t(failure.notice) : staleMessage}</SheetText>
        <SheetText variant="caption" color={theme.color.text.secondary}>
          {failure.notice ? staleMessage : t(failure.message)}
        </SheetText>
      </View>
      <Button
        variant="secondary"
        isLarge={isTablet}
        // The same label while it retries, so the notice keeps its size.
        title={t('common.refresh_stale')}
        loading={isRetrying}
        onPress={onRetry}
      />
    </View>
  );
}
