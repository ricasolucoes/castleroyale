import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ActiveResearch, Technology } from '@castleroyale/contracts';

import { ProgressEdge } from '@/shared/components/ProgressEdge';
import { Text } from '@/shared/components/Text';
import { Timer } from '@/shared/components/Timer';
import { progressPercent, useTickingNow } from '@/shared/utils/serverProgress';
import { spokenDuration, useMinutesLeft } from '@/shared/utils/spokenDuration';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

import { ResearchBand } from './ResearchBand';

export type ActiveResearchRowProps = {
  ref?: ComponentProps<typeof Pressable>['ref'];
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
  ref,
  research,
  technology,
  clockSkewMs,
  onPress,
}: ActiveResearchRowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const nowMs = useTickingNow(true);

  const finishTimestamp = Date.parse(research.finishes_at) + clockSkewMs;
  const percent = progressPercent(research.started_at, research.finishes_at, nowMs, clockSkewMs);
  const progress = nowMs < finishTimestamp && Date.parse(research.started_at) < Date.parse(research.finishes_at)
    ? `${Math.floor(percent)}%`
    : undefined;
  const minutesLeft = useMinutesLeft(finishTimestamp);
  const target = {
    technology: technology ? t(technology.name_key) : research.technology_code,
    level: research.target_level,
  };

  return (
    <Pressable
      ref={ref}
      testID="active-research"
      accessibilityValue={progress ? { text: progress } : undefined}
      accessibilityRole="button"
      // Its time can be up before the server says so.
      accessibilityLabel={[
        t('technology.busy_with', target),
        ...(minutesLeft > 0
          ? [`${t('technology.finishes_in')} ${spokenDuration(minutesLeft * 60, t)}`]
          : []),
      ].join('. ')}
      onPress={onPress}
      style={{ minHeight: theme.minTouchTarget }}
    >
      {({ pressed }) => (
        <ResearchBand
          style={{ opacity: pressed ? 0.75 : 1 }}
          icon={
            <View style={{ alignItems: 'center' }}>
              <MaterialCommunityIcons
                name="progress-clock"
                size={progress ? theme.spacing.lg : theme.spacing.xl}
                color={theme.color.text.secondary}
              />
              {progress && (
                <Text variant="caption" color={theme.color.accent.bronze} style={{ fontVariant: ['tabular-nums'] }}>
                  {progress}
                </Text>
              )}
            </View>
          }
          text={t('technology.research_target', target)}
        >
          <Timer targetTimestamp={finishTimestamp} isLarge={isTablet} />
          <ProgressEdge percent={percent} />
        </ResearchBand>
      )}
    </Pressable>
  );
}
