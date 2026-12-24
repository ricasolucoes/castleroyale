import React from 'react';
import { useWindowDimensions, View, type ViewProps } from 'react-native';
import { getLocales } from 'expo-localization';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { resolveLocale, type Locale } from '@castleroyale/localization';
import { Text } from './Text';
import { RESOURCE_KEYS, STORAGE_FULL_ICON } from './resourceIcons';
import { useTheme } from '@/theme';
import type { ResourceKey } from '@castleroyale/tooling/design-tokens';

export interface ResourceCounterProps extends ViewProps {
  resource: ResourceKey;
  amount: number;
  icon?: React.ReactNode;
  /** When present, renders the 4pt capacity meter below the numeral row. */
  capacity?: number;
  /** When true, shows the storage-full glyph and the MAX caption beside the icon. */
  isFull?: boolean;
  /**
   * The localised "storage full" caption (e.g. "MAX"). Passed down rather than
   * looked up here so this component depends on no translation key of its own.
   */
  fullLabel?: string;
}

const deviceLocale = (): Locale => resolveLocale(getLocales()[0]?.languageTag);

/**
 * "1.2M" in English, "1,2M" in Portuguese and Spanish, where the point already
 * separates thousands. The suffix is the same in all three, so the text is no
 * wider in any of them. The language is the device's unless one is given.
 */
export function formatResourceAmount(amount: number, locale: Locale = deviceLocale()): string {
  const shorten = (value: number) =>
    value
      .toFixed(1)
      .replace(/\.0$/, '')
      .replace('.', locale === 'en' ? '.' : ',');

  if (amount >= 1000000) return `${shorten(amount / 1000000)}M`;
  if (amount >= 1000) return `${shorten(amount / 1000)}K`;
  return Math.floor(amount).toString();
}

/**
 * "Wood 120 · Stone 60". Zero-cost resources are omitted; an all-zero cost
 * returns '' and the caller renders `progression.no_cost` instead. Restores,
 * verbatim in behaviour, the `formatCost` helper deleted with the pre-Phase-07
 * card list — exported this time, since the upgrade sheet needs it now and a
 * future screen (Phase 12's training queue) will too.
 */
export function formatResourceCost(
  cost: Partial<Record<ResourceKey, number>>,
  resourceLabel: (resource: ResourceKey) => string,
): string {
  return RESOURCE_KEYS.filter((resource) => (cost[resource] ?? 0) > 0)
    .map((resource) => `${resourceLabel(resource)} ${formatResourceAmount(cost[resource] ?? 0)}`)
    .join(' · ');
}

/** One caption line, at the player's own font size. */
function useCaptionLine(): number {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  return theme.typography.caption.lineHeight * fontScale;
}

/** Height of a metered counter, for the skeleton that stands in for it. */
export function useResourceCounterHeight(): number {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  return useCaptionLine() + theme.typography.numeric.lineHeight * fontScale + theme.spacing.xs * 2;
}

/**
 * The icon and the full-storage signal share the first line, and the numeral has
 * the second to itself: five counters fit a 360pt screen, and a full one is no
 * taller than the rest. The resource's colour stays on the icon and the meter,
 * since not all of them reach 4.5:1 as text in both themes.
 */
export function ResourceCounter({
  resource,
  amount,
  icon,
  capacity,
  isFull,
  fullLabel,
  style,
  ...rest
}: ResourceCounterProps) {
  const theme = useTheme();
  const captionLine = useCaptionLine();
  const hasMeter = typeof capacity === 'number';
  const percent = hasMeter && capacity > 0 ? Math.min(100, Math.max(0, (amount / capacity) * 100)) : 0;

  return (
    <View style={[{ gap: theme.spacing.xs }, style]} {...rest}>
      <View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            // Exact, not a minimum: an icon's own line box is taller than its glyph.
            height: captionLine,
            gap: theme.spacing.xs,
          }}
        >
          {icon}
          {isFull && (
            // Tighter than the gap to the next counter, so the signal reads as this one's.
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.xs / 2,
              }}
            >
              <MaterialCommunityIcons
                name={STORAGE_FULL_ICON}
                size={12}
                color={theme.color.text.secondary}
              />
              {fullLabel && (
                <Text
                  variant="caption"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  color={theme.color.text.secondary}
                  style={{ flexShrink: 1 }}
                >
                  {fullLabel}
                </Text>
              )}
            </View>
          )}
        </View>
        <Text variant="numeric" numberOfLines={1} adjustsFontSizeToFit>
          {formatResourceAmount(amount)}
        </Text>
      </View>
      {hasMeter && (
        <View
          style={{
            height: theme.spacing.xs,
            width: '100%',
            backgroundColor: theme.color.border.subtle,
            borderRadius: theme.radius.full,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: '100%',
              width: `${percent}%`,
              backgroundColor: theme.resourceColors[resource],
            }}
          />
        </View>
      )}
    </View>
  );
}
