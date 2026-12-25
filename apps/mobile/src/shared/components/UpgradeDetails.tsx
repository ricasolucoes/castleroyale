import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ResourceBundle } from '@castleroyale/contracts';
import type { Locale } from '@castleroyale/localization';

import { COST_SHORTFALL_ICON } from '@/shared/components/buildingIcons';
import { DetailRow } from '@/shared/components/DetailRow';
import { formatResourceAmount, formatResourceCost } from '@/shared/components/ResourceCounter';
import { RESOURCE_ICONS, RESOURCE_KEYS } from '@/shared/components/resourceIcons';
import { SheetText } from '@/shared/components/SheetContent';
import { formatDuration } from '@/shared/components/Timer';
import { formatInteger } from '@/shared/utils/formatInteger';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation, type TranslateFn } from '@/i18n/useTranslation';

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

export type Shortfall = {
  /** What opens the option: the plot of a building, the code of a technology. */
  id: string;
  /** Translation key of the building or technology. */
  nameKey: string;
  missing: Partial<ResourceBundle>;
};

/**
 * Of what cannot be paid for yet, the one that lacks the least in all. The first wins a
 * tie, so `options` come in the order of the screen. Null when nothing is lacking.
 */
export function closestShortfall(
  options: readonly { id: string; nameKey: string; cost: Partial<ResourceBundle> }[],
  available: Partial<ResourceBundle>,
): Shortfall | null {
  let closest: Shortfall | null = null;
  let least = Infinity;
  for (const { id, nameKey, cost } of options) {
    const missing = missingResources(cost, available);
    const total = totalOf(missing);
    if (total > 0 && total < least) {
      closest = { id, nameKey, missing };
      least = total;
    }
  }
  return closest;
}

function totalOf(bundle: Partial<ResourceBundle>): number {
  return RESOURCE_KEYS.reduce((total, resource) => total + (bundle[resource] ?? 0), 0);
}

/** "Wood 1,200 · Iron 80". Exact, unlike a cost: "1.5K" would hide how many are left to earn. */
function formatMissing(missing: Partial<ResourceBundle>, t: TranslateFn, locale: Locale): string {
  return RESOURCE_KEYS.filter((resource) => missing[resource] !== undefined)
    .map((resource) => `${t(`resources.${resource}`)} ${formatInteger(missing[resource] ?? 0, locale)}`)
    .join(' · ');
}

/** "Missing", in the number of what is lacking. */
function lacksText(missing: Partial<ResourceBundle>, t: TranslateFn): string {
  return t(totalOf(missing) === 1 ? 'progression.missing_one' : 'progression.missing');
}

/** `ShortfallNote` in words, for the button around it. */
export function shortfallLabel({ nameKey, missing }: Shortfall, t: TranslateFn, locale: Locale): string {
  return `${t('progression.closest', { name: t(nameKey) })} ${lacksText(missing, t)}: ${formatMissing(missing, t, locale)}`;
}

/**
 * The closest option and what it still lacks, for a band. Every part wraps on its own, so
 * a narrow screen or a larger system font takes another line instead of cutting a number.
 * "Missing" goes with the first resource: alone at the end of a line, it says nothing.
 * The band is a button that opens the option, and speaks for it with `shortfallLabel`.
 */
export function ShortfallNote({ nameKey, missing }: Pick<Shortfall, 'nameKey' | 'missing'>) {
  const theme = useTheme();
  const { t, locale } = useTranslation();
  const iconSize = theme.spacing[useIsTablet() ? 'xl' : 'lg'];
  const [first, ...others] = RESOURCE_KEYS.filter((resource) => missing[resource] !== undefined);

  const amount = (resource: (typeof RESOURCE_KEYS)[number]) => (
    <View
      key={resource}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs / 2 }}
    >
      {/* An icon's own line is taller than its glyph, and would grow the band. */}
      <View style={{ height: iconSize, justifyContent: 'center' }}>
        <MaterialCommunityIcons
          name={RESOURCE_ICONS[resource]}
          size={iconSize}
          color={theme.resourceColors[resource]}
        />
      </View>
      <SheetText variant="label">{formatInteger(missing[resource] ?? 0, locale)}</SheetText>
    </View>
  );

  return (
    <View
      testID="shortfall-note"
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: theme.spacing.sm,
      }}
    >
      <SheetText variant="label">{t('progression.closest', { name: t(nameKey) })}</SheetText>
      {/* It still breaks inside when the font is so large that the pair alone overflows. */}
      <View
        testID="shortfall-first"
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: theme.spacing.sm,
          maxWidth: '100%',
        }}
      >
        <SheetText variant="label">{lacksText(missing, t)}</SheetText>
        {first && amount(first)}
      </View>
      {others.map(amount)}
    </View>
  );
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
  const missingText = formatMissing(missing, t, locale);

  const spoken = [
    title,
    ...effects.map((effect) => `${t('progression.effect')}: ${effect}`),
    `${t('progression.cost')}: ${costText}`,
    ...(missingText ? [`${lacksText(missing, t)}: ${missingText}`] : []),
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
        <DetailRow label={lacksText(missing, t)}>
          <SheetText variant="label">{missingText}</SheetText>
        </DetailRow>
      )}
      <DetailRow label={t('progression.duration')}>
        <SheetText variant="numeric">{duration}</SheetText>
      </DetailRow>
    </View>
  );
}
