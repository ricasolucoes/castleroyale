import { useState, type ReactNode } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import type { CityData } from '@castleroyale/contracts';

import { computeCityLayout, computeSlotLayout, WALL_RATIO } from '@/features/city/rendering/grid';
import { useCitySelectionStore } from '@/features/city/state/citySelectionStore';
import { idleHintFor, upgradeState } from '@/features/city/upgradeState';
import { CitySlot, usePlotCaption } from './CitySlot';
import { CitySlotDetailSheet } from './CitySlotDetailSheet';
import { ConstructionQueueStrip } from './ConstructionQueueStrip';
import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * How many plots span the frame's width.
 *
 * Four, not "as many as fit": the plot is a picture of a building, and more
 * columns turn the city into a sheet of icons. It holds on a tablet too: there
 * five columns give a 173pt picture and three, with six rows, a 162pt one, against
 * 203pt with four. `computeSlotLayout` still drops a column rather than
 * ship an unhittable plot — this only sets the target.
 */
const PLOTS_ACROSS = 4;

/** Full names on two lines stay while the picture keeps this share of the plot's width. */
const FULL_NAME_PICTURE = 0.9;

export type CitySceneProps = {
  city: CityData;
  /** Device time at which `city` arrived. A cached city keeps its original one. */
  receivedAt: number;
  /** Shown between the city's identity and the scene. */
  notice?: ReactNode;
  isRefreshing: boolean;
  onRefresh: () => void;
};

export function CityScene({ city, receivedAt, notice, isRefreshing, onRefresh }: CitySceneProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const selectedSlot = useCitySelectionStore((state) => state.selectedSlot);
  const selectSlot = useCitySelectionStore((state) => state.selectSlot);
  const clearSelection = useCitySelectionStore((state) => state.clearSelection);

  const layout = computeSlotLayout(
    frame.width,
    city.slots.length,
    Math.max(theme.spacing['3xl'], frame.width / PLOTS_ACROSS),
    theme.minTouchTarget,
  );
  // The device clock is never trusted as the source of the deadline. The skew is
  // taken when the snapshot arrived, not now: measured on each render, a city
  // kept on screen without a connection would restart its own countdowns.
  const clockSkewMs = receivedAt - Date.parse(city.server_time);

  const constructionByCode = new Map(
    city.constructions.map((construction) => [construction.building_code, construction]),
  );

  const captionFor = usePlotCaption(layout.tileSize);
  const wallHeight = frame.width * WALL_RATIO;
  const layoutWith = (isShort: boolean) => {
    const captions = Array.from({ length: layout.rows }, (_, row) =>
      Math.max(
        0,
        ...city.slots
          .slice(row * layout.columns, (row + 1) * layout.columns)
          .map(({ building }) =>
            building === null
              ? 0
              : captionFor(building, { isBuilding: constructionByCode.has(building.code), isShort })
                  .height,
          ),
      ),
    );
    return computeCityLayout({
      visibleHeight: frame.height,
      width: layout.tileSize,
      captions,
      gap: theme.spacing.md,
      wallHeight,
      minTouchTarget: theme.minTouchTarget,
    });
  };
  const withFullNames = layoutWith(false);
  const usesShortNames = withFullNames.picture < layout.tileSize * FULL_NAME_PICTURE;
  const { picture, rowHeights, wallTop } = usesShortNames ? layoutWith(true) : withFullNames;
  const groves =
    city.slots.length === 0 ? 0 : layout.rows * layout.columns - city.slots.length;

  const queueFreeAt =
    city.constructions.length > 0
      ? Math.min(...city.constructions.map(({ finishes_at }) => Date.parse(finishes_at))) +
        clockSkewMs
      : null;

  const upgradeStates = new Map(
    city.slots.flatMap(({ slot, building }) => {
      if (building === null) return [];
      const state = upgradeState(building, {
        isUnderConstruction: constructionByCode.has(building.code),
        resources: city.resources.current,
        activeConstructions: city.constructions.length,
        queueLimit: city.queue_limit,
      });
      return [[slot, state] as const];
    }),
  );

  // One pass over the roster serves both queue-strip resolvers: a pip knows only
  // a building_code, but tapping it must open that building's plot.
  const plotByBuildingCode = new Map(
    city.slots
      .filter((slot) => slot.building !== null)
      .map((slot) => [
        slot.building!.code,
        { slot: slot.slot, nameKey: slot.building!.name_key },
      ]),
  );

  const selected = city.slots.find((s) => s.slot === selectedSlot) ?? null;
  const selectedConstruction =
    selected?.building ? (constructionByCode.get(selected.building.code) ?? null) : null;

  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.color.bg.base },
    scroll: { flex: 1 },
    // `flexGrow` so a city with few plots still paints ground to the bottom
    // edge instead of leaving the app background showing under the last row.
    scrollContent: { flexGrow: 1 },
    ground: {
      // `flexGrow`, never `flex: 1`. Inside a scroll container `flex: 1` pins
      // this to exactly the viewport height, and a wrapping row that overflows
      // a fixed height gets clipped instead of scrolling — the last rows of
      // plots would simply not exist. `flexGrow` with the default `auto` basis
      // sizes to the plots and still paints ground to the bottom edge when a
      // small city leaves space over.
      flexGrow: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignContent: 'flex-start',
      // The last lots end the scene, not the transparent foot of their pictures:
      // on the web it would leave a few points to scroll.
      overflow: 'hidden',
    },
    // The explicit size matters: a bundled image carries its file's own
    // 1024x1024 as a default style, which beats the insets of `absoluteFill`
    // and made the scene scroll past the last plot into empty ground.
    groundArt: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
    // Cut by the bottom edge of the scene, never stretched to it nor past it.
    wall: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
    grove: { width: layout.tileSize, height: rowHeights.at(-1), alignItems: 'center' },
    // In flow above the scene, like the queue below it: a panel floating here
    // hid the first row of plots and their timers at every scroll position.
    identity: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: theme.spacing.sm,
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: theme.spacing.xs,
      backgroundColor: theme.color.hud.panel,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.hud.edge,
    },
  });

  return (
    <View style={styles.root}>
      <View testID="city-identity" style={styles.identity}>
        <Text variant={isTablet ? 'heading' : 'label'}>{t(city.city.name_key)}</Text>
        <Text variant={isTablet ? 'body' : 'caption'} color={theme.color.text.secondary}>
          {t('city.location', { x: city.city.x, y: city.city.y })}
        </Text>
      </View>

      {notice}

      {/* Measured here and not on the ground, which is as tall as the plots
          make it. Both sides come in one event, so no plot is drawn before. */}
      <ScrollView
        testID="city-scroll"
        onLayout={({ nativeEvent: { layout: area } }) =>
          setFrame({ width: area.width, height: area.height })
        }
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={theme.color.accent.bronze}
          />
        }
      >
        <View
          accessibilityLabel={t('city.scene_accessibility')}
          style={styles.ground}
        >
          {/* Full-bleed: the ground is the scene, not a texture behind a grid
              of opaque cards. */}
          <Image
            testID="city-ground"
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            source={require('../../../../assets/city/city_ground_3d.jpg')}
            resizeMode="cover"
            style={styles.groundArt}
          />
          {wallTop !== null && (
            <View testID="city-wall" pointerEvents="none" style={[styles.wall, { top: wallTop }]}>
              <Image
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                source={require('../../../../assets/city/city_wall.png')}
                style={{ width: frame.width, height: wallHeight }}
              />
            </View>
          )}
          {picture > 0 &&
            city.slots.map((slot, index) => {
              const construction = slot.building
                ? (constructionByCode.get(slot.building.code) ?? null)
                : null;

              return (
                <CitySlot
                  key={slot.slot}
                  slot={slot}
                  size={layout.tileSize}
                  height={rowHeights[Math.floor(index / layout.columns)] ?? 0}
                  picture={picture}
                  usesShortName={usesShortNames}
                  isBuilding={construction !== null}
                  canUpgrade={upgradeStates.get(slot.slot) === 'ready'}
                  isSelected={selectedSlot === slot.slot}
                  constructionFinishTimestamp={
                    construction ? Date.parse(construction.finishes_at) + clockSkewMs : null
                  }
                  onPress={selectSlot}
                />
              );
            })}
          {/* What the last row has over: trees, so the scene does not end in a hole. */}
          {picture > 0 &&
            Array.from({ length: groves }, (_, index) => (
              <View
                key={index}
                testID="city-grove"
                aria-hidden
                importantForAccessibility="no-hide-descendants"
                pointerEvents="none"
                style={styles.grove}
              >
                <Image
                  // eslint-disable-next-line @typescript-eslint/no-require-imports
                  source={require('../../../../assets/city/lot_grove.png')}
                  style={{ width: picture, height: picture }}
                />
              </View>
            ))}
        </View>
      </ScrollView>

      <ConstructionQueueStrip
        constructions={city.constructions}
        queueLimit={city.queue_limit}
        idleHint={idleHintFor([...upgradeStates.values()])}
        slotForBuildingCode={(code) => plotByBuildingCode.get(code)?.slot ?? null}
        nameKeyForBuildingCode={(code) => plotByBuildingCode.get(code)?.nameKey ?? null}
        clockSkewMs={clockSkewMs}
        onSelectSlot={selectSlot}
      />

      <CitySlotDetailSheet
        slot={selected}
        construction={selectedConstruction}
        clockSkewMs={clockSkewMs}
        receivedAt={receivedAt}
        resources={city.resources.current}
        activeConstructions={city.constructions.length}
        constructionNameKeys={city.constructions.map(
          ({ building_code: code }) => plotByBuildingCode.get(code)?.nameKey ?? `buildings.${code}`,
        )}
        queueLimit={city.queue_limit}
        queueFreeAt={queueFreeAt}
        open={selectedSlot !== null}
        onClose={clearSelection}
        onConstructionFinish={onRefresh}
      />
    </View>
  );
}
