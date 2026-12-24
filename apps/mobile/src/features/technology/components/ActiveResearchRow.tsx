import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, Technology } from '@castleroyale/contracts';

import { ProgressEdge } from '@/shared/components/ProgressEdge';
import { Text } from '@/shared/components/Text';
import { formatDuration, Timer } from '@/shared/components/Timer';
import { progressPercent, useTickingNow } from '@/shared/utils/serverProgress';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type ActiveResearchRowProps = {
  research: ActiveResearch;
  /** Undefined when the tree does not hold the technology under research. */
  technology: Technology | undefined;
  /** Device clock minus server clock, measured when the snapshot arrived. */
  clockSkewMs: number;
  onPress: () => void;
};

/**
 * The research in progress, above the tree: its own card may be far down the
 * scroll, and it is what keeps the queue busy. A band in the screen's flow.
 */
export function ActiveResearchRow({
  research,
  technology,
  clockSkewMs,
  onPress,
}: ActiveResearchRowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const nowMs = useTickingNow(true);

  const finishTimestamp = Date.parse(research.finishes_at) + clockSkewMs;
  const target = {
    technology: technology ? t(technology.name_key) : research.technology_code,
    level: research.target_level,
  };

  return (
    <Pressable
      testID="active-research"
      accessibilityRole="button"
      accessibilityLabel={`${t('technology.busy_with', target)}. ${t('technology.finishes_in')} ${formatDuration(finishTimestamp - nowMs)}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: theme.minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        // The progress bar takes the bottom edge.
        paddingTop: theme.spacing.xs,
        paddingBottom: theme.spacing.sm,
        overflow: 'hidden',
        backgroundColor: theme.color.surface.raised,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <MaterialCommunityIcons
        name="progress-clock"
        size={theme.spacing.xl}
        color={theme.color.text.secondary}
      />
      <View style={{ flex: 1 }}>
        <Text variant="label">{t('technology.research_target', target)}</Text>
      </View>
      <Timer targetTimestamp={finishTimestamp} />
      <ProgressEdge
        percent={progressPercent(research.started_at, research.finishes_at, nowMs, clockSkewMs)}
      />
    </Pressable>
  );
}
