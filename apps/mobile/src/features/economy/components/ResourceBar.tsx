import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { CityData, ResourceBundle } from '@castleroyale/contracts';

import { useCityQuery } from '@/features/city/api/useCityQuery';
import {
  interpolateResources,
  type ResourceSnapshot,
} from '@/features/economy/interpolation/interpolateResources';
import { RESOURCE_ICONS, RESOURCE_KEYS } from '@/shared/components/resourceIcons';
import {
  ResourceCounter,
  resourceAmountLength,
  useResourceCounterHeight,
} from '@/shared/components/ResourceCounter';
import { Skeleton } from '@/shared/components/Skeleton';
import { useIsOutdated } from '@/shared/utils/useIsOutdated';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * When each reading was frozen, until the next successful one. Shared, so that a bar
 * mounted during an outage (the research screen's) shows the same values as the one
 * behind it: its own query looks like it is fetching before it pauses again.
 */
const freezes = new WeakMap<CityData, { capturedAt: number; at: number }>();

/**
 * The persistent HUD strip mounted above the tab navigator
 * (see `app/(tabs)/_layout.tsx`) and on the research screen, which covers the
 * tabs. Player-level chrome, not a city-tab-only concern — see 08-UI-SPEC.md
 * § Placement.
 *
 * Owns the top safe-area inset: `CityScene` used to add `insets.top` itself,
 * but this bar now sits above every tab, so it is the one place the notch is
 * accounted for.
 */
export function ResourceBar() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const cityQuery = useCityQuery();
  const isOutdated = useIsOutdated(cityQuery);
  const isTablet = useIsTablet();
  const counterHeight = useResourceCounterHeight();
  const [displayed, setDisplayed] = useState<ResourceBundle | null>(null);

  useEffect(() => {
    const data = cityQuery.data;
    if (!data) return;

    const snapshot: ResourceSnapshot = {
      current: data.resources.current,
      capacity: data.resources.capacity,
      rate: data.resources.rate,
      capturedAt: cityQuery.dataUpdatedAt,
    };

    // Rule 4: a failed or paused background poll freezes the last computed values —
    // never extrapolate across a connectivity gap the server has not
    // confirmed it was accruing through. The bar keeps its colours: the screen's own
    // notice says that the data is not current.
    let freeze = freezes.get(data);
    if (freeze?.capturedAt !== snapshot.capturedAt) freeze = undefined;
    if (isOutdated && !freeze) {
      freeze = { capturedAt: snapshot.capturedAt, at: Date.now() };
      freezes.set(data, freeze);
    }

    // Rule 1 (08-UI-SPEC.md): every successful read resets the baseline
    // instantly, with no easing toward the corrected value.
    setDisplayed(interpolateResources(snapshot, freeze?.at ?? Date.now()));
    if (freeze) return;

    const interval = setInterval(() => {
      setDisplayed(interpolateResources(snapshot, Date.now()));
    }, 1000);

    return () => clearInterval(interval);
  }, [cityQuery.data, cityQuery.dataUpdatedAt, isOutdated]);

  const containerStyle = {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    paddingTop: insets.top + theme.spacing.xs,
    paddingBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    gap: theme.spacing.xs,
    backgroundColor: theme.color.surface.raised,
    borderBottomWidth: 1,
    borderBottomColor: theme.color.border.strong,
  };

  // First load: no cached data yet, a fetch is in flight. Once it has failed or
  // paused the screen says so, and the bar stays out until there is data. The count
  // covers a bar mounted after that (the research screen's), which saw no failure.
  if (cityQuery.isPending && !isOutdated && cityQuery.errorUpdateCount === 0) {
    return (
      <View accessibilityLabel={t('resources.bar_accessibility')} style={containerStyle}>
        {RESOURCE_KEYS.map((resource) => (
          <Skeleton key={resource} height={counterHeight} borderRadius={theme.radius.sm} style={{ flex: 1 }} />
        ))}
      </View>
    );
  }

  // The query has never succeeded (first load failed) — the underlying
  // screen already owns full-screen error + retry messaging, so the bar has
  // no redundant retry affordance of its own to offer. The inset is still its
  // to give: without it the screen below would start under the notch.
  if (!cityQuery.data || !displayed) {
    return insets.top > 0 ? (
      <View style={{ height: insets.top, backgroundColor: theme.color.bg.base }} />
    ) : null;
  }

  const { capacity, rate } = cityQuery.data.resources;
  const isStorageFull = (resource: (typeof RESOURCE_KEYS)[number]) =>
    (capacity[resource] ?? 0) > 0 && (displayed[resource] ?? 0) >= (capacity[resource] ?? 0);
  const longestLength = Math.max(
    ...RESOURCE_KEYS.map((resource) =>
      resourceAmountLength(
        displayed[resource] ?? 0,
        (rate[resource] ?? 0) !== 0 && !isStorageFull(resource),
      ),
    ),
  );

  return (
    <View accessibilityLabel={t('resources.bar_accessibility')} style={containerStyle}>
      {RESOURCE_KEYS.map((resource) => {
        const amount = displayed[resource] ?? 0;
        const resourceCapacity = capacity[resource] ?? 0;
        const isFull = isStorageFull(resource);
        const resourceName = t(`resources.${resource}`);

        return (
          <ResourceCounter
            key={resource}
            resource={resource}
            amount={amount}
            capacity={resourceCapacity}
            isFull={isFull}
            fullLabel={t('resources.storage_full_short')}
            longestLength={longestLength}
            icon={
              <MaterialCommunityIcons
                name={RESOURCE_ICONS[resource]}
                size={isTablet ? theme.spacing.xl : 16}
                color={theme.resourceColors[resource]}
              />
            }
            style={{ flex: 1 }}
            accessible
            accessibilityLabel={
              isFull
                ? t('resources.accessible_full', { resource: resourceName, capacity: resourceCapacity })
                : t('resources.accessible_reading', {
                    resource: resourceName,
                    amount,
                    capacity: resourceCapacity,
                  })
            }
          />
        );
      })}
    </View>
  );
}
