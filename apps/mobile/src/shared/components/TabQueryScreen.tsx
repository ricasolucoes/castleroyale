import type { ReactNode, Ref } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { FailureMessage } from '@/shared/components/FailureMessage';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { Text } from '@/shared/components/Text';
import type { TabQuery } from '@/shared/utils/useTabQuery';
import { useTheme } from '@/theme';

export type TabQueryScreenProps<TData> = {
  query: TabQuery<TData>;
  title: string;
  loadingMessage: string;
  /** Says that this tab's data may be old. */
  staleMessage: string;
  scrollRef?: Ref<ScrollView>;
  onScrollLayout?: () => void;
  /** Stays under a failed first load too, for what must not depend on the data. */
  footer?: ReactNode;
  /** Uses the whole width, between the same margins, instead of one reading column. */
  fillsWidth?: boolean;
  children: (data: TData) => ReactNode;
};

/**
 * A tab that lists server data in one scrolling column: loading, failure, old
 * data and pull-to-refresh, in the same order and words as the city. The title
 * is there from the start, so nothing jumps when the data arrives.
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
  footer,
  fillsWidth = false,
  children,
}: TabQueryScreenProps<TData>) {
  const theme = useTheme();
  const hasData = query.data !== undefined;
  const isLoading = !hasData && !query.error && !query.isPaused;

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.base }}>
      {/* A failed or paused refresh keeps the last data the server confirmed on screen. */}
      {hasData && query.isOutdated && (
        <StaleDataNotice
          error={query.error}
          isPaused={query.isPaused}
          margin="lg"
          staleMessage={staleMessage}
          isRetrying={query.isFetching}
          onRetry={() => void query.retry()}
        />
      )}
      <ScrollView
        ref={scrollRef}
        onLayout={onScrollLayout}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          // Lets a message fill what the title leaves over.
          flexGrow: 1,
          width: '100%',
          ...(!fillsWidth && { maxWidth: theme.spacing['3xl'] * 12 }),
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
        {isLoading && <SceneMessage tone="working" title={loadingMessage} />}
        {!hasData && !isLoading && (
          // The message brings its own margins.
          <View style={{ flex: 1, marginHorizontal: -theme.spacing.lg }}>
            <FailureMessage
              error={query.error}
              isPaused={query.isPaused}
              onRetry={() => void query.retry()}
            />
          </View>
        )}
        {query.data !== undefined && children(query.data)}
        {!isLoading && footer}
      </ScrollView>
    </View>
  );
}
