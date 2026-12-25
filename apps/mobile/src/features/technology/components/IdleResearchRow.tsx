import { MaterialCommunityIcons } from '@expo/vector-icons';

import { UpgradeArrow } from '@/features/city/components/UpgradeArrow';
import type { IdleResearchHint } from '@/features/technology/researchState';
import { COST_SHORTFALL_ICON } from '@/shared/components/buildingIcons';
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

/** In the place of `ActiveResearchRow` while nothing is under research: what to do about it. */
export function IdleResearchRow({ hint }: { hint: IdleResearchHint }) {
  const theme = useTheme();
  const { t } = useTranslation();
  // Only the invitation to tap depends on the connection: the rest is still true without it.
  const isOffline = useIsDeviceOffline() && hint === 'ready';
  const shown = isOffline ? 'offline' : hint;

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
      text={t(shown === 'offline' ? 'technology.research_offline' : `technology.idle_${shown}`)}
    />
  );
}
