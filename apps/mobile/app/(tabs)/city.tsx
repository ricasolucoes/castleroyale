import { useCallback } from 'react';
import { useIsFocused } from 'expo-router';

import { PALACE_ART } from '@/shared/components/buildingArt';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { CityScene } from '@/features/city/components/CityScene';
import { useCityQuery } from '@/features/city/api/useCityQuery';
import { useCityRealtime } from '@/features/city/realtime/useCityRealtime';
import { useIsAwaitingConnection } from '@/shared/utils/useIsAwaitingConnection';
import { useIsOutdated } from '@/shared/utils/useIsOutdated';
import { useQueryRetry } from '@/shared/utils/useQueryRetry';
import { useTranslation } from '@/i18n/useTranslation';

const CITY_KEY = ['game', 'city'];

export default function CityScreen() {
  const { t } = useTranslation();
  const isInView = useIsFocused();
  const cityQuery = useCityQuery();
  const isOutdated = useIsOutdated(cityQuery);

  // Stable, because a finished timer reports again whenever its callback changes.
  const { refetch } = cityQuery;
  const refresh = useCallback(() => void refetch(), [refetch]);

  const retryFirstLoad = useQueryRetry(CITY_KEY, cityQuery);

  // Hook order must stay stable across renders, so this is called
  // unconditionally above the pending/error early returns below.
  useCityRealtime(cityQuery.data?.city.id ?? null, cityQuery.data?.realtime ?? null);

  const isPaused = useIsAwaitingConnection(cityQuery);

  if (!cityQuery.data) {
    return isOutdated ? (
      <FailureMessage
        error={cityQuery.error}
        isPaused={isPaused}
        art={PALACE_ART}
        onRetry={retryFirstLoad}
      />
    ) : (
      <SceneMessage tone="working" title={t('city.loading')} art={PALACE_ART} />
    );
  }

  // Without a connection, or after a failed refresh, the last city the server confirmed
  // stays on screen.
  return (
    <CityScene
      city={cityQuery.data}
      receivedAt={cityQuery.dataUpdatedAt}
      notice={(saysUpgradeOffline) =>
        isOutdated && (
          <StaleDataNotice
            error={cityQuery.error}
            isPaused={isPaused}
            staleMessage={t('city.stale')}
            offlineMessage={saysUpgradeOffline ? t('building.upgrade_offline_short') : undefined}
            // A request held back by the background is still an attempt under way.
            isRetrying={cityQuery.fetchStatus !== 'idle' && !isPaused}
            onRetry={refresh}
          />
        )
      }
      isRefreshing={cityQuery.isRefetching}
      isInView={isInView}
      onRefresh={refresh}
    />
  );
}
