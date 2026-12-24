import type { ReactNode, Ref } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { Button } from '@/shared/components/Button';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { Text } from '@/shared/components/Text';
import type { TabQuery } from '@/shared/utils/useTabQuery';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

function errorKey(error: unknown): string {
  return error instanceof ApiError ? `errors.${error.code}` : 'errors.network';
}

export type TabQueryScreenProps<TData> = {
  query: TabQuery<TData>;
  title: string;
  loadingMessage: string;
  /** Says that this tab's data may be old. */
  staleMessage: string;
  scrollRef?: Ref<ScrollView>;
  onScrollLayout?: () => void;
  children: (data: TData) => ReactNode;
};

/**
 * A tab that lists server data in one scrolling column: loading, failure, old
 * data and pull-to-refresh, in the same order and words as the city.
 *
 * `ResourceBar` sits above every tab and owns the top inset, so none is added here.
 */
export function TabQueryScreen<TData>({
  query,
  title,
  loadingMessage,
  staleMessage,
  scrollRef,
  onScrollLayout,
  children,
}: TabQueryScreenProps<TData>) {
  const theme = useTheme();
  const { t } = useTranslation();

  if (query.data === undefined) {
    if (!query.error && !query.isPaused) {
      return <SceneMessage tone="working" title={loadingMessage} />;
    }
    return (
      <SceneMessage
        tone="problem"
        title={t(errorKey(query.error))}
        action={
          <Button
            variant="secondary"
            title={t('common.retry')}
            onPress={() => void query.retry()}
          />
        }
      />
    );
  }

  // A failed or paused refresh keeps the last data the server confirmed on screen.
  const refusal = !query.isPaused && query.error instanceof ApiError ? query.error : null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.base }}>
      {query.isOutdated && (
        <StaleDataNotice
          message={refusal ? staleMessage : t('common.offline')}
          detail={refusal ? t(errorKey(refusal)) : staleMessage}
          isRetrying={query.isFetching}
          onRetry={() => void query.retry()}
        />
      )}
      <ScrollView
        ref={scrollRef}
        onLayout={onScrollLayout}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          // Lets an empty state fill what the title leaves over.
          flexGrow: 1,
          width: '100%',
          maxWidth: theme.spacing['3xl'] * 12,
          alignSelf: 'center',
          gap: theme.spacing.lg,
          paddingTop: theme.spacing.lg,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing['2xl'],
        }}
        refreshControl={
          <RefreshControl
            refreshing={query.isPulling}
            onRefresh={query.pull}
            tintColor={theme.color.accent.bronze}
          />
        }
      >
        <Text accessibilityRole="header" variant="display">
          {title}
        </Text>
        {children(query.data)}
      </ScrollView>
    </View>
  );
}
