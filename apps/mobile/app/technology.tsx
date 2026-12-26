import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type NativeScrollEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { ResourceBar } from '@/features/economy/components/ResourceBar';
import { useCityQuery } from '@/features/city/api/useCityQuery';
import { useTechnologyQuery } from '@/features/technology/api/useTechnologyQuery';
import { ActiveResearchRow } from '@/features/technology/components/ActiveResearchRow';
import { CategoryJumpStrip, CATEGORY_ORDER } from '@/features/technology/components/CategoryJumpStrip';
import { IdleResearchRow } from '@/features/technology/components/IdleResearchRow';
import {
  inTierOrder,
  minTechnologyCardWidth,
  TechnologyCategorySection,
} from '@/features/technology/components/TechnologyCategorySection';
import { TechnologyDetailSheet } from '@/features/technology/components/TechnologyDetailSheet';
import { idleResearchHintFor, researchState } from '@/features/technology/researchState';
import { useTechnologySelectionStore } from '@/features/technology/state/technologySelectionStore';
import { useCardAboveSheet } from '@/features/technology/useCardAboveSheet';
import { ACADEMY_ART } from '@/shared/components/buildingArt';
import { FailureMessage } from '@/shared/components/FailureMessage';
import { SceneMessage } from '@/shared/components/SceneMessage';
import { StaleDataNotice } from '@/shared/components/StaleDataNotice';
import { Text } from '@/shared/components/Text';
import { closestShortfall } from '@/shared/components/UpgradeDetails';
import { scrollTo } from '@/shared/utils/scrollTo';
import { useFocusReturn } from '@/shared/utils/useFocusReturn';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useScreenReader } from '@/shared/utils/useScreenReader';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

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
  // A chosen section near the end never reaches the top, nor does that of the card
  // open in the sheet. It stays the current one for as long as the scroll does not
  // move away from where it was sent.
  const chosen = useRef<{ category: string | null; y: number; distance: number } | null>(null);

  // The window's width is the tree's before the first layout, so the first pass
  // already has the right columns and the height it measures is the final one.
  const window = useWindowDimensions();
  const isTablet = useIsTablet();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const treeWidth = measuredWidth || window.width - theme.spacing.lg * 2;
  const [treeHeight, setTreeHeight] = useState(0);
  const [bodyHeight, setBodyHeight] = useState(0);
  const [scrolledCategory, setScrolledCategory] = useState<string | null>(null);
  const [cardsShown, setCardsShown] = useState(0);

  const technologyQuery = useTechnologyQuery();
  const cityQuery = useCityQuery();
  const selectedTechnology = useTechnologySelectionStore((state) => state.selectedTechnology);
  const selectTechnology = useTechnologySelectionStore((state) => state.selectTechnology);
  const clearSelection = useTechnologySelectionStore((state) => state.clearSelection);

  const isScreenReaderOn = useScreenReader();
  const sheetFocus = useFocusReturn(isScreenReaderOn);
  const bandButton = useRef<View>(null);
  /** The button of the band above the tree, when it is what opened the sheet. */
  const openedByBand = useRef<View | null>(null);

  // The store outlives the screen, and the account.
  useEffect(() => clearSelection, [clearSelection]);

  const technologies = technologyQuery.data?.technologies ?? [];
  const technologyByCode = new Map(technologies.map((tech) => [tech.code, tech]));
  const selected = selectedTechnology ? (technologyByCode.get(selectedTechnology) ?? null) : null;
  const currentCategory =
    scrolledCategory ??
    CATEGORY_ORDER.find((category) => technologies.some((tech) => tech.category === category)) ??
    null;

  // Neither height depends on the strip or on an open sheet, so hiding the strip
  // cannot bring it back.
  const isMeasured = bodyHeight > 0 && treeHeight > 0;
  const showsStrip = !isMeasured || theme.spacing.lg * 2 + treeHeight + insets.bottom > bodyHeight;
  // The strip already brings part of the gap above the tree. A tree that scrolls ends
  // well clear of the edge; one that is whole on screen has the same gap on both sides.
  const treePadding = {
    top: theme.spacing[showsStrip ? 'sm' : 'lg'],
    bottom: insets.bottom + theme.spacing[showsStrip ? '2xl' : 'lg'],
  };
  const cardAboveSheet = useCardAboveSheet({
    openCode: selected?.code ?? null,
    paddingTop: treePadding.top,
    paddingBottom: treePadding.bottom,
    gap: theme.spacing.sm,
    onReveal: (code, y) => {
      goTo(technologyByCode.get(code)?.category ?? null, y);
      setCardsShown((count) => count + 1);
    },
    onInView: (code, y) => {
      choose(technologyByCode.get(code)?.category ?? null, y, 0);
      setCardsShown((count) => count + 1);
    },
    onRelease: (y) => goTo(currentCategory, y),
  });

  /** `distance` is how far from `y` the tree is: Infinity when it is about to be sent there. */
  function choose(category: string | null, y: number, distance: number) {
    chosen.current = { category, y, distance };
    setScrolledCategory(category);
  }

  function goTo(category: string | null, y: number) {
    choose(category, y, Infinity);
    void scrollTo(scrollViewRef.current, { y });
  }

  const headerRow = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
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
    return (
      <View style={{ flex: 1, backgroundColor: theme.color.bg.base }}>
        <ResourceBar />
        {headerRow}
        {technologyQuery.isOutdated ? (
          <FailureMessage
            error={technologyQuery.error}
            isPaused={technologyQuery.isPaused}
            art={ACADEMY_ART}
            onRetry={technologyQuery.retry}
          />
        ) : (
          <SceneMessage tone="working" title={t('technology.loading')} art={ACADEMY_ART} />
        )}
      </View>
    );
  }

  const data = technologyQuery.data;
  const { research } = data;
  const resources = cityQuery.data?.resources.current ?? null;
  const researchStates = new Map(
    data.technologies.map((tech) => [
      tech.code,
      researchState(tech, { technologyByCode, activeResearch: data.research, resources }),
    ]),
  );
  const idleHint = idleResearchHintFor([...researchStates.values()]);
  const researchableCodes = new Set(
    [...researchStates].filter(([, state]) => state === 'ready').map(([code]) => code),
  );
  const closestResearch =
    resources &&
    closestShortfall(
      CATEGORY_ORDER.flatMap((category) =>
        inTierOrder(data.technologies.filter((tech) => tech.category === category)),
      )
        .filter(({ code }) => researchStates.get(code) === 'cannot_afford')
        .map((tech) => ({
          id: tech.code,
          nameKey: tech.name_key,
          cost: tech.next_level?.cost ?? {},
        })),
      resources,
    );
  // Measured when the snapshot arrived, not on each render: see CityScene.
  const clockSkewMs = technologyQuery.dataUpdatedAt - Date.parse(data.server_time);

  // As many category columns as the measured width can hold, each wide enough
  // for its row of cards: one column on a phone, two on a tablet.
  const sectionGap = theme.spacing.lg;
  const columnsOf = (cardWidth: number, cardsPerRow: number) => {
    const rowWidth = cardWidth * cardsPerRow + theme.spacing.sm * (cardsPerRow - 1);
    return Math.max(1, Math.floor((treeWidth + sectionGap) / (rowWidth + sectionGap)));
  };
  const largeCardWidth = minTechnologyCardWidth(theme.spacing, window.fontScale, true);
  // One size up on a tablet, unless that would leave it a phone's single column.
  const isLarge = isTablet && columnsOf(largeCardWidth, 1) > 1;
  const minCardWidth = isLarge
    ? largeCardWidth
    : minTechnologyCardWidth(theme.spacing, window.fontScale);
  const columns = columnsOf(minCardWidth, isLarge ? 1 : 2);

  function trackCategory({ contentOffset, contentSize, layoutMeasurement }: NativeScrollEvent) {
    const scrolled = contentOffset.y;
    if (chosen.current) {
      const left = Math.abs(chosen.current.y - scrolled);
      // Up to a point is not the player: the web rounds the offset, and closing the
      // sheet can trim the end of the scroll by as much.
      if (left <= chosen.current.distance + 1) {
        chosen.current.distance = Math.min(left, chosen.current.distance);
        return;
      }
      chosen.current = null;
    }

    // The first section whose title is whole in view. Two side by side share a line, and
    // the first of them is also the first in the order. The room added for an open sheet
    // is behind it, so the view ends where it starts.
    const titleHeight = theme.typography[isLarge ? 'title' : 'heading'].lineHeight;
    const bottom = scrolled + layoutMeasurement.height - cardAboveSheet.room;
    let top: string | null = null;
    for (const category of CATEGORY_ORDER) {
      const offset = sectionOffsets.current[category];
      if (offset === undefined) continue;
      const title = treePadding.top + offset;
      // The web rounds the offset, so a title at the very edge can be a fraction past it.
      if (title >= scrolled - 1) {
        // None in view: what fills it is the section before.
        if (top === null || title + titleHeight <= bottom) top = category;
        break;
      }
      top = category;
    }
    // The last title never reaches the top of the view: the end of the scroll is its place.
    if (scrolled + layoutMeasurement.height >= contentSize.height - 1) {
      top = CATEGORY_ORDER.findLast((category) => category in sectionOffsets.current) ?? top;
    }
    setScrolledCategory(top);
  }

  function jumpTo(category: string) {
    const y = sectionOffsets.current[category];
    if (y !== undefined) goTo(category, y);
  }

  /** From the band above the tree. */
  function openFromBand(code: string) {
    // Opening its sheet brings the card into view. Already open, the player may
    // have scrolled away from it.
    openedByBand.current = bandButton.current;
    if (selected?.code === code) cardAboveSheet.reveal();
    else selectTechnology(code);
  }

  function openFromTree(code: string) {
    openedByBand.current = null;
    selectTechnology(code);
  }

  function closeSheet() {
    const band = openedByBand.current;
    const card = cardAboveSheet.cardRef.current;
    // The band changes with the research: by now its button may be another one.
    sheetFocus.openedBy(() => (band !== null && band === bandButton.current ? band : card));
    sheetFocus.closing();
    clearSelection();
  }

  const sectionWidth = Math.floor((treeWidth - sectionGap * (columns - 1)) / columns);

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg.base }}>
      <ResourceBar />
      {/* Right under the resources, as on the tabs. */}
      {technologyQuery.isOutdated && (
        <StaleDataNotice
          error={technologyQuery.error}
          isPaused={technologyQuery.isPaused}
          margin="lg"
          staleMessage={t('technology.stale')}
          offlineMessage={
            // Said only when nothing but the connection is in the way.
            idleHint === 'ready' ? t('technology.research_offline_short') : undefined
          }
          isRetrying={technologyQuery.isFetching}
          onRetry={() => void technologyQuery.retry()}
        />
      )}
      {headerRow}
      {research ? (
        <ActiveResearchRow
          ref={bandButton}
          research={research}
          technology={technologyByCode.get(research.technology_code)}
          clockSkewMs={clockSkewMs}
          onPress={() => openFromBand(research.technology_code)}
        />
      ) : (
        data.technologies.length > 0 && (
          <IdleResearchRow
            ref={bandButton}
            hint={idleHint}
            closestResearch={closestResearch}
            onSelectTechnology={openFromBand}
          />
        )
      )}

      {data.technologies.length === 0 ? (
        <SceneMessage
          tone="empty"
          title={t('technology.tree_empty')}
          detail={t('technology.tree_empty_hint')}
          art={ACADEMY_ART}
        />
      ) : (
        <View
          testID="technology-body"
          onLayout={(event) => setBodyHeight(event.nativeEvent.layout.height)}
          // Drawn once it is known whether the strip stays, or it would blink.
          style={{ flex: 1, opacity: isMeasured ? 1 : 0 }}
        >
          {/* Nothing to jump to when the whole tree is on screen. */}
          {showsStrip && (
            <CategoryJumpStrip current={currentCategory} cardsShown={cardsShown} onSelect={jumpTo} />
          )}
          <ScrollView
            ref={scrollViewRef}
            onLayout={(event) => cardAboveSheet.setFrameHeight(event.nativeEvent.layout.height)}
            onScroll={(event) => {
              trackCategory(event.nativeEvent);
              cardAboveSheet.trackScroll(event.nativeEvent);
            }}
            onScrollEndDrag={cardAboveSheet.release}
            scrollEventThrottle={16}
            contentContainerStyle={{
              paddingHorizontal: theme.spacing.lg,
              paddingTop: treePadding.top,
              paddingBottom: treePadding.bottom + cardAboveSheet.room,
            }}
          >
            <View
              ref={cardAboveSheet.treeRef}
              testID="technology-tree"
              onLayout={(event) => {
                setMeasuredWidth(event.nativeEvent.layout.width);
                setTreeHeight(event.nativeEvent.layout.height);
                cardAboveSheet.setTreeHeight(event.nativeEvent.layout.height);
              }}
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
                  minCardWidth={minCardWidth}
                  isLarge={isLarge}
                  technologies={data.technologies.filter((tech) => tech.category === category)}
                  technologyByCode={technologyByCode}
                  activeResearch={data.research}
                  researchableCodes={researchableCodes}
                  selectedCode={selected?.code ?? null}
                  selectedCardRef={cardAboveSheet.cardRef}
                  clockSkewMs={clockSkewMs}
                  onSelectTechnology={openFromTree}
                  onLayout={(event) => {
                    sectionOffsets.current[category] = event.nativeEvent.layout.y;
                  }}
                />
              ))}
            </View>
          </ScrollView>
        </View>
      )}

      <TechnologyDetailSheet
        technology={selected}
        technologyByCode={technologyByCode}
        activeResearch={data.research}
        clockSkewMs={clockSkewMs}
        resources={resources}
        open={selected !== null}
        onHeightChange={cardAboveSheet.setSheetHeight}
        isScreenReaderOn={isScreenReaderOn}
        onClose={closeSheet}
      />
    </View>
  );
}
