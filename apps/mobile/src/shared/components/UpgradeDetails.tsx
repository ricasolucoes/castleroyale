import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ResourceBundle } from '@castleroyale/contracts';

import { COST_SHORTFALL_ICON } from '@/shared/components/buildingIcons';
import { DetailRow } from '@/shared/components/DetailRow';
import { formatResourceAmount, formatResourceCost } from '@/shared/components/ResourceCounter';
import { RESOURCE_ICONS, RESOURCE_KEYS } from '@/shared/components/resourceIcons';
import { SheetText } from '@/shared/components/SheetContent';
import { formatDuration } from '@/shared/components/Timer';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * How much of each resource a cost still lacks; covered resources are absent.
 * `available` is the last server snapshot, never the ticking bar.
 */
export function missingResources(
  cost: Partial<ResourceBundle>,
  available: Partial<ResourceBundle>,
): Partial<ResourceBundle> {
  const missing: Partial<ResourceBundle> = {};
  for (const resource of RESOURCE_KEYS) {
    const gap = (cost[resource] ?? 0) - (available[resource] ?? 0);
    if (gap > 0) missing[resource] = gap;
  }
  return missing;
}

export type UpgradeDetailsProps = {
  nextLevel: number;
  /** Translation key of the title, which takes `level`. Buildings use the default. */
  titleKey?: string;
  /** One already-formatted line per effect. */
  effects?: string[];
  cost: Partial<ResourceBundle>;
  missing: Partial<ResourceBundle>;
  durationSeconds: number;
};

/** What the next level gives, costs and takes. Shared by buildings and technologies. */
export function UpgradeDetails({
  nextLevel,
  titleKey = 'progression.next_level',
  effects = [],
  cost,
  missing,
  durationSeconds,
}: UpgradeDetailsProps) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const iconSize = theme.spacing[useIsTablet() ? 'xl' : 'lg'];
  const resourceName = (resource: string) => t(`resources.${resource}`);

  const title = t(titleKey, { level: nextLevel });
  const costText = formatResourceCost(cost, resourceName) || t('progression.no_cost');
  const duration = formatDuration(durationSeconds * 1000);
  // Exact, unlike the cost: "1.5K" would hide how many are really left to earn.
  const missingText = RESOURCE_KEYS.filter((resource) => missing[resource] !== undefined)
    .map((resource) => `${resourceName(resource)} ${formatInteger(missing[resource] ?? 0, locale)}`)
    .join(' · ');

  const spoken = [
    title,
    ...effects.map((effect) => `${t('progression.effect')}: ${effect}`),
    `${t('progression.cost')}: ${costText}`,
    ...(missingText ? [`${t('progression.missing')}: ${missingText}`] : []),
    `${t('progression.duration')}: ${duration}`,
  ].join('. ');

  return (
    <View accessible accessibilityLabel={spoken} style={{ gap: theme.spacing.sm }}>
      <SheetText variant="label">{title}</SheetText>
      {effects.length > 0 && (
        <DetailRow label={t('progression.effect')}>
          {effects.map((effect) => (
            <SheetText key={effect} variant="label">
              {effect}
            </SheetText>
          ))}
        </DetailRow>
      )}
      <DetailRow label={t('progression.cost')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.md }}>
          {RESOURCE_KEYS.filter((resource) => (cost[resource] ?? 0) > 0).map((resource) => (
            <View
              key={resource}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}
            >
              <MaterialCommunityIcons
                name={RESOURCE_ICONS[resource]}
                size={iconSize}
                color={theme.resourceColors[resource]}
              />
              <SheetText variant="numeric">{formatResourceAmount(cost[resource] ?? 0)}</SheetText>
              {missing[resource] !== undefined && (
                <MaterialCommunityIcons
                  name={COST_SHORTFALL_ICON}
                  size={iconSize}
                  color={theme.color.text.secondary}
                />
              )}
            </View>
          ))}
          {RESOURCE_KEYS.every((resource) => (cost[resource] ?? 0) === 0) && (
            <SheetText variant="label">{costText}</SheetText>
          )}
        </View>
      </DetailRow>
      {missingText !== '' && (
        <DetailRow label={t('progression.missing')}>
          <SheetText variant="label">{missingText}</SheetText>
        </DetailRow>
      )}
      <DetailRow label={t('progression.duration')}>
        <SheetText variant="numeric">{duration}</SheetText>
      </DetailRow>
    </View>
  );
}
