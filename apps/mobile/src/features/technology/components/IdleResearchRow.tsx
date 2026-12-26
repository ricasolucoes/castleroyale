import type { ComponentProps } from 'react';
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
} as const;

export type IdleResearchRowProps = {
  /** The button, while it is one. */
  ref?: ComponentProps<typeof Pressable>['ref'];
  hint: IdleResearchHint;
  /** The research nearest to being paid for, said when `hint` is `cannot_afford`. */
  closestResearch: Shortfall | null;
  onSelectTechnology: (code: string) => void;
};

/**
 * In the place of `ActiveResearchRow` while nothing is under research: what to do about it.
 * When it names a research, it is the button to it.
 */
export function IdleResearchRow({
  ref,
  hint,
  closestResearch,
  onSelectTechnology,
}: IdleResearchRowProps) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const isTablet = useIsTablet();
  const isOffline = useIsDeviceOffline();

  // Only the invitation to tap depends on the connection: the rest is still true without it.
  // The notice above says that research takes one.
  if (isOffline && hint === 'ready') return null;

  const icon =
    hint === 'ready' ? (
      <UpgradeArrow size={theme.spacing.xl} />
    ) : (
      <MaterialCommunityIcons
        aria-hidden
        name={HINT_ICONS[hint]}
        size={theme.spacing.xl}
        color={hint === 'cannot_afford' ? theme.color.warning : theme.color.text.secondary}
      />
    );

  if (hint === 'cannot_afford' && closestResearch !== null) {
    return (
      <Pressable
        ref={ref}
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
              // Its glyph has air around it. The longest names need that room at 320 pt.
              style={{ marginLeft: -theme.spacing.sm, marginRight: -theme.spacing.md }}
            />
          </ResearchBand>
        )}
      </Pressable>
    );
  }

  return <ResearchBand testID="idle-research" icon={icon} text={t(`technology.idle_${hint}`)} />;
}
