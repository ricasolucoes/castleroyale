import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type StaleDataNoticeProps = {
  message: string;
  detail: string;
  isRetrying: boolean;
  onRetry: () => void;
};

/**
 * Says that what is on screen comes from an earlier read. A band in the screen's
 * flow, so it takes height from the scene instead of covering it.
 */
export function StaleDataNotice({ message, detail, isRetrying, onRetry }: StaleDataNoticeProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View
      testID="stale-data-notice"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        backgroundColor: theme.color.hud.panel,
        borderBottomWidth: 1,
        borderBottomColor: theme.color.hud.edge,
      }}
    >
      <MaterialCommunityIcons
        aria-hidden
        name="cloud-off-outline"
        size={theme.spacing.xl}
        color={theme.color.text.secondary}
      />
      <View accessibilityRole="alert" style={{ flex: 1 }}>
        <Text variant="label">{message}</Text>
        <Text variant="caption" color={theme.color.text.secondary}>
          {detail}
        </Text>
      </View>
      <Button
        variant="secondary"
        title={isRetrying ? t('common.retrying') : t('common.retry')}
        disabled={isRetrying}
        onPress={onRetry}
      />
    </View>
  );
}
