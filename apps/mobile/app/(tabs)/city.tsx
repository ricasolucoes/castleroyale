import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/api/client';
import { Button } from '@/shared/components/Button';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { CityScene } from '@/features/city/components/CityScene';
import { useCityQuery } from '@/features/city/api/useCityQuery';
import { useCityRealtime } from '@/features/city/realtime/useCityRealtime';
import { useIsOutdated } from '@/shared/utils/useIsOutdated';
import { useTranslation } from '@/i18n/useTranslation';

function errorKey(error: unknown): string {
  return error instanceof ApiError ? `errors.${error.code}` : 'errors.network';
}

export default function CityScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const cityQuery = useCityQuery();
  const isOutdated = useIsOutdated(cityQuery);

  // Stable, because a finished timer reports again whenever its callback changes.
  const { refetch } = cityQuery;
  const refresh = useCallback(() => void refetch(), [refetch]);

  // With no data yet, `refetch` joins the paused first load instead of replacing it.
  const retryFirstLoad = useCallback(async () => {
    await queryClient.cancelQueries({ queryKey: ['game', 'city'] });
    await refetch();
  }, [queryClient, refetch]);

  // Hook order must stay stable across renders, so this is called
  // unconditionally above the pending/error early returns below.
  useCityRealtime(cityQuery.data?.city.id ?? null, cityQuery.data?.realtime ?? null);

  const isPaused = cityQuery.fetchStatus === 'paused';

  if (cityQuery.isPending && !isPaused) {
    return <SceneMessage tone="working" title={t('city.loading')} />;
  }

  if (!cityQuery.data) {
    return (
      <SceneMessage
        tone="problem"
        title={t(errorKey(cityQuery.error))}
        action={
          <Button
            variant="secondary"
            title={t('common.retry')}
            onPress={() => void retryFirstLoad()}
          />
        }
      />
    );
  }

  // A failed or paused refresh keeps the last city the server confirmed on screen.
  const refusal = !isPaused && cityQuery.error instanceof ApiError ? cityQuery.error : null;

  return (
    <CityScene
      city={cityQuery.data}
      receivedAt={cityQuery.dataUpdatedAt}
      notice={
        isOutdated && (
          <StaleDataNotice
            message={t(refusal ? 'city.stale' : 'city.offline')}
            detail={t(refusal ? errorKey(refusal) : 'city.stale')}
            isRetrying={cityQuery.isRefetching}
            onRetry={refresh}
          />
        )
      }
      isRefreshing={cityQuery.isRefetching}
      onRefresh={refresh}
    />
  );
}
