import { Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { UpgradeArrow } from '@/features/city/components/UpgradeArrow';
import type { IdleResearchHint } from '@/features/technology/researchState';
import { COST_SHORTFALL_ICON } from '@/shared/components/buildingIcons';
import { ShortfallNote, shortfallLabel, type Shortfall } from '@/shared/components/UpgradeDetails';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

import { ResearchBand } from './ResearchBand';

const HINT_ICONS = {
  cannot_afford: COST_SHORTFALL_ICON,
  max_level: 'check-circle-outline',
  free: 'clock-outline',
  offline: 'cloud-off-outline',
} as const;

export type IdleResearchRowProps = {
  hint: IdleResearchHint;
  /** The research nearest to being paid for, said when `hint` is `cannot_afford`. */
  closestResearch: Shortfall | null;
  /** The notice above already says that research takes a connection. */
  isOfflineExplained: boolean;
  onSelectTechnology: (code: string) => void;
};

/**
 * In the place of `ActiveResearchRow` while nothing is under research: what to do about it.
 * When it names a research, it is the button to it.
 */
export function IdleResearchRow({
  hint,
  closestResearch,
  isOfflineExplained,
  onSelectTechnology,
}: IdleResearchRowProps) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const isTablet = useIsTablet();
  // Only the invitation to tap depends on the connection: the rest is still true without it.
  const isOffline = useIsDeviceOffline() && hint === 'ready';
  const shown = isOffline ? 'offline' : hint;

  if (isOffline && isOfflineExplained) return null;

  const icon =
    shown === 'ready' ? (
      <UpgradeArrow size={theme.spacing.xl} />
    ) : (
      <MaterialCommunityIcons
        aria-hidden
        name={HINT_ICONS[shown]}
        size={theme.spacing.xl}
        color={theme.color.text.secondary}
      />
    );

  if (shown === 'cannot_afford' && closestResearch !== null) {
    return (
      <Pressable
        testID="idle-research"
        accessibilityRole="button"
        accessibilityLabel={shortfallLabel(closestResearch, t, locale)}
        onPress={() => onSelectTechnology(closestResearch.id)}
        style={{ minHeight: theme.minTouchTarget }}
      >
        {({ pressed }) => (
          <ResearchBand
            style={{ opacity: pressed ? 0.75 : 1 }}
            icon={icon}
            text={<ShortfallNote {...closestResearch} />}
          >
            <MaterialCommunityIcons
              name="chevron-right"
              size={theme.spacing[isTablet ? 'xl' : 'lg']}
              color={theme.color.text.secondary}
              // Its glyph has air around it. The name keeps that room at 320 pt.
              style={{ marginLeft: -theme.spacing.xs, marginRight: -theme.spacing.sm }}
            />
          </ResearchBand>
        )}
      </Pressable>
    );
  }

  return (
    <ResearchBand
      testID="idle-research"
      icon={icon}
      text={t(shown === 'offline' ? 'technology.research_offline' : `technology.idle_${shown}`)}
    />
  );
}
