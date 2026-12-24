import { useRef, useState } from 'react';
import { Pressable, ScrollView, View, type NativeScrollEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ResourceBundle } from '@castleroyale/contracts';

import { ResourceBar } from '@/features/economy/components/ResourceBar';
import { useCityQuery } from '@/features/city/api/useCityQuery';
import { useTechnologyQuery } from '@/features/technology/api/useTechnologyQuery';
import { ActiveResearchRow } from '@/features/technology/components/ActiveResearchRow';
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
import { scrollTo } from '@/shared/utils/scrollTo';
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
 * this screen builds its own header row, same as `military.tsx`. It covers the
 * tabs and their `ResourceBar`, so it mounts one, which owns the top inset here too.
 */
export default function TechnologyTreeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const scrollViewRef = useRef<ScrollView>(null);
  const sectionOffsets = useRef<Partial<Record<string, number>>>({});
  const treeRef = useRef<View>(null);
  const activeCardRef = useRef<View>(null);
  // A chosen section near the end never reaches the top. It stays the current one
  // for as long as the scroll does not move away from where it was sent.
  const chosen = useRef<{ category: string; y: number; distance: number } | null>(null);

  const [treeWidth, setTreeWidth] = useState(0);
  const [scrolledCategory, setScrolledCategory] = useState<string | null>(null);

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
        paddingTop: theme.spacing.sm,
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
        <ResourceBar />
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
  const sectionGap = theme.spacing.lg;
  const columns = Math.max(
    1,
    Math.floor((treeWidth + sectionGap) / (minSectionWidth + sectionGap)),
  );
  const currentCategory =
    scrolledCategory ??
    CATEGORY_ORDER.find((category) => data.technologies.some((tech) => tech.category === category)) ??
    null;

  function trackCategory({ contentOffset, contentSize, layoutMeasurement }: NativeScrollEvent) {
    const scrolled = contentOffset.y;
    if (chosen.current) {
      const left = Math.abs(chosen.current.y - scrolled);
      if (left <= chosen.current.distance) {
        chosen.current.distance = left;
        return;
      }
      chosen.current = null;
    }

    // The last sections never reach the top. The line a section has to reach goes
    // down with the scroll: the top of the view at the start, its bottom at the end.
    const scrollable = contentSize.height - layoutMeasurement.height;
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, scrolled / scrollable)) : 0;
    const line = scrolled + progress * layoutMeasurement.height + sectionGap;
    // The web rounds the offset, so the end can be a fraction of a point short.
    const atEnd = scrollable > 0 && scrollable - scrolled <= 1;

    // The lowest section above the line. Side by side, the first one, but the
    // last one at the end of the scroll.
    let top: string | null = null;
    let topOffset = -1;
    for (const category of CATEGORY_ORDER) {
      const offset = sectionOffsets.current[category];
      if (
        offset !== undefined &&
        offset <= line &&
        (offset > topOffset || (atEnd && offset === topOffset))
      ) {
        top = category;
        topOffset = offset;
      }
    }
    setScrolledCategory(top);
  }

  function goTo(category: string, y: number) {
    chosen.current = { category, y, distance: Infinity };
    setScrolledCategory(category);
    void scrollTo(scrollViewRef.current, { y });
  }

  function jumpTo(category: string) {
    const y = sectionOffsets.current[category];
    if (y !== undefined) goTo(category, y);
  }

  function openActiveResearch() {
    if (!data.research) return;
    selectTechnology(data.research.technology_code);
    const category = technologyByCode.get(data.research.technology_code)?.category;
    if (category && treeRef.current) {
      activeCardRef.current?.measureLayout(treeRef.current, (_x, y) => {
        // Only the gap above the card stays in view: with the tree's whole padding,
        // the end of the heading or of the card before it would show too.
        goTo(category, y + theme.spacing.lg - theme.spacing.sm);
      });
    }
  }

  const sectionWidth = Math.floor((treeWidth - sectionGap * (columns - 1)) / columns);

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.base }}>
      <ResourceBar />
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

      {data.research && (
        <ActiveResearchRow
          research={data.research}
          technology={technologyByCode.get(data.research.technology_code)}
          clockSkewMs={clockSkewMs}
          onPress={openActiveResearch}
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
          <CategoryJumpStrip current={currentCategory} onSelect={jumpTo} />
          <ScrollView
            ref={scrollViewRef}
            onScroll={(event) => trackCategory(event.nativeEvent)}
            scrollEventThrottle={16}
            contentContainerStyle={{
              padding: theme.spacing.lg,
              paddingBottom: insets.bottom + theme.spacing['2xl'],
            }}
          >
            <View
              ref={treeRef}
              testID="technology-tree"
              onLayout={(event) => setTreeWidth(event.nativeEvent.layout.width)}
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                // A short category keeps its own height beside a taller one.
                alignItems: 'flex-start',
                gap: sectionGap,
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
                  selectedCode={selected?.code ?? null}
                  activeCardRef={activeCardRef}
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
