import { MaterialCommunityIcons } from '@expo/vector-icons';

import { UpgradeArrow } from '@/features/city/components/UpgradeArrow';
import type { IdleResearchHint } from '@/features/technology/researchState';
import { COST_SHORTFALL_ICON } from '@/shared/components/buildingIcons';
import { ShortfallNote, type Shortfall } from '@/shared/components/UpgradeDetails';
import { useIsDeviceOffline } from '@/shared/utils/useIsDeviceOffline';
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
  /** The notice above already says that there is no connection. */
  isOfflineExplained: boolean;
};

/** In the place of `ActiveResearchRow` while nothing is under research: what to do about it. */
export function IdleResearchRow({
  hint,
  closestResearch,
  isOfflineExplained,
}: IdleResearchRowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  // Only the invitation to tap depends on the connection: the rest is still true without it.
  const isOffline = useIsDeviceOffline() && hint === 'ready';
  const shown = isOffline ? 'offline' : hint;

  if (isOffline && isOfflineExplained) return null;

  return (
    <ResearchBand
      testID="idle-research"
      icon={
        shown === 'ready' ? (
          <UpgradeArrow size={theme.spacing.xl} />
        ) : (
          <MaterialCommunityIcons
            aria-hidden
            name={HINT_ICONS[shown]}
            size={theme.spacing.xl}
            color={theme.color.text.secondary}
          />
        )
      }
      text={
        shown === 'cannot_afford' && closestResearch !== null ? (
          <ShortfallNote {...closestResearch} />
        ) : (
          t(shown === 'offline' ? 'technology.research_offline' : `technology.idle_${shown}`)
        )
      }
    />
  );
}
