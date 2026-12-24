import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ResourceBundle } from '@castleroyale/contracts';

import { useCityQuery } from '@/features/city/api/useCityQuery';
import { useTechnologyQuery } from '@/features/technology/api/useTechnologyQuery';
import { CategoryJumpStrip, CATEGORY_ORDER } from '@/features/technology/components/CategoryJumpStrip';
import {
  minTechnologyCardWidth,
  TechnologyCategorySection,
} from '@/features/technology/components/TechnologyCategorySection';
import { TechnologyDetailSheet } from '@/features/technology/components/TechnologyDetailSheet';
import { useTechnologySelectionStore } from '@/features/technology/state/technologySelectionStore';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

const EMPTY_RESOURCES: ResourceBundle = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };

/** Opened by its address on the web, the route has nothing behind it to go back to. */
function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)/city');
}

/**
 * A pushed, non-tab route — same placement as `gallery.tsx`/`onboarding.tsx`.
 * `headerShown: false` is already the global `Stack` default (`app/_layout.tsx`);
 * this screen builds its own header row, same as `military.tsx`.
 */
export default function TechnologyTreeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const scrollViewRef = useRef<ScrollView>(null);
  const sectionOffsets = useRef<Partial<Record<string, number>>>({});

  const [treeWidth, setTreeWidth] = useState(0);

  const technologyQuery = useTechnologyQuery();
  const cityQuery = useCityQuery();
  const selectedTechnology = useTechnologySelectionStore((state) => state.selectedTechnology);
  const selectTechnology = useTechnologySelectionStore((state) => state.selectTechnology);
  const clearSelection = useTechnologySelectionStore((state) => state.clearSelection);

  const headerRow = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingTop: insets.top + theme.spacing.lg,
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.sm,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('technology.back_accessible')}
        hitSlop={theme.spacing.md}
        onPress={goBack}
        style={{
          minWidth: theme.minTouchTarget,
          minHeight: theme.minTouchTarget,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialCommunityIcons name="arrow-left" size={theme.spacing.xl} color={theme.color.text.primary} />
      </Pressable>
      {/* heading, not display — see 10-UI-SPEC.md's Typography section: matching
          military.tsx's display title would put five font sizes on this screen. */}
      <Text accessibilityRole="header" variant="heading">
        {t('technology.tree_title')}
      </Text>
    </View>
  );

  if (!technologyQuery.data) {
    const isLoading = !technologyQuery.error && !technologyQuery.isPaused;
    return (
      <View style={{ flex: 1, backgroundColor: theme.color.bg.base }}>
        {headerRow}
        {isLoading ? (
          <SceneMessage tone="working" title={t('technology.loading')} />
        ) : (
          <FailureMessage
            error={technologyQuery.error}
            isPaused={technologyQuery.isPaused}
            onRetry={() => void technologyQuery.retry()}
          />
        )}
      </View>
    );
  }

  const data = technologyQuery.data;
  // Measured when the snapshot arrived, not on each render: see CityScene.
  const clockSkewMs = technologyQuery.dataUpdatedAt - Date.parse(data.server_time);
  const technologyByCode = new Map(data.technologies.map((tech) => [tech.code, tech]));
  const selected = selectedTechnology ? (technologyByCode.get(selectedTechnology) ?? null) : null;

  // As many category columns as the measured width can hold, each wide enough
  // for two cards side by side: one on a phone, two on a tablet.
  const minSectionWidth = minTechnologyCardWidth(theme.spacing['3xl']) * 2 + theme.spacing.sm;
  const columns = Math.max(
    1,
    Math.floor((treeWidth + theme.spacing.lg) / (minSectionWidth + theme.spacing.lg)),
  );
  const sectionWidth = Math.floor((treeWidth - theme.spacing.lg * (columns - 1)) / columns);

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.base }}>
      {headerRow}
      {technologyQuery.isOutdated && (
        <StaleDataNotice
          error={technologyQuery.error}
          isPaused={technologyQuery.isPaused}
          staleMessage={t('technology.stale')}
          isRetrying={technologyQuery.isFetching}
          onRetry={() => void technologyQuery.retry()}
        />
      )}

      {data.technologies.length === 0 ? (
        <SceneMessage
          tone="empty"
          title={t('technology.tree_empty')}
          detail={t('technology.tree_empty_hint')}
        />
      ) : (
        <>
          <CategoryJumpStrip
            onSelect={(category) => {
              const y = sectionOffsets.current[category];
              if (y !== undefined) scrollViewRef.current?.scrollTo({ y, animated: true });
            }}
          />
          <ScrollView
            ref={scrollViewRef}
            contentContainerStyle={{
              padding: theme.spacing.lg,
              paddingBottom: insets.bottom + theme.spacing['2xl'],
            }}
          >
            <View
              testID="technology-tree"
              onLayout={(event) => setTreeWidth(event.nativeEvent.layout.width)}
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                // A short category keeps its own height beside a taller one.
                alignItems: 'flex-start',
                gap: theme.spacing.lg,
              }}
            >
              {CATEGORY_ORDER.map((category) => (
                <TechnologyCategorySection
                  key={category}
                  category={category}
                  width={sectionWidth}
                  technologies={data.technologies.filter((tech) => tech.category === category)}
                  technologyByCode={technologyByCode}
                  activeResearch={data.research}
                  clockSkewMs={clockSkewMs}
                  onSelectTechnology={selectTechnology}
                  onLayout={(event) => {
                    sectionOffsets.current[category] = event.nativeEvent.layout.y;
                  }}
                />
              ))}
            </View>
          </ScrollView>
        </>
      )}

      <TechnologyDetailSheet
        technology={selected}
        technologyByCode={technologyByCode}
        activeResearch={data.research}
        clockSkewMs={clockSkewMs}
        resources={cityQuery.data?.resources.current ?? EMPTY_RESOURCES}
        open={selected !== null}
        onClose={clearSelection}
      />
    </View>
  );
}
