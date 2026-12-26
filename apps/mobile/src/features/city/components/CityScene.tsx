import { Fragment, memo, useRef, useState, type ReactNode } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import type { CityData } from '@castleroyale/contracts';

import { cityOrder, computeCityLayout, LOT, LOTS_ACROSS, type Rect } from '@/features/city/rendering/grid';
import { useCitySelectionStore } from '@/features/city/state/citySelectionStore';
import { idleHintFor, needsUpgradeNotice, upgradeState } from '@/features/city/upgradeState';
import { CityFolk } from './CityFolk';
import { CitySlot, CitySlotArt, usePlotCaption } from './CitySlot';
import { CitySlotDetailSheet } from './CitySlotDetailSheet';
import { ConstructionQueueStrip } from './ConstructionQueueStrip';
import { Text } from '@/shared/components/Text';
import { closestShortfall } from '@/shared/components/UpgradeDetails';
import { useFocusReturn } from '@/shared/utils/useFocusReturn';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useScreenReader } from '@/shared/utils/useScreenReader';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** Full names on two lines stay while the picture keeps this share of the plot's width. */
const FULL_NAME_PICTURE = 0.9;

/* eslint-disable @typescript-eslint/no-require-imports */
const STREETS = {
  a: require('../../../../assets/city/via_alta.png'),
  b: require('../../../../assets/city/via_baixa.png'),
};
const EDGES = {
  left: require('../../../../assets/city/edge_grove_a.png'),
  right: require('../../../../assets/city/edge_grove_b.png'),
};
const PLAZA = require('../../../../assets/city/city_plaza.png');
const GATE_ROAD = require('../../../../assets/city/city_gate_road.png');
const WALL = require('../../../../assets/city/city_wall.png');
const GROVE = require('../../../../assets/city/lot_grove.png');
/* eslint-enable @typescript-eslint/no-require-imports */

type PieceProps = { testID: string; source: ImageSourcePropType; rect: Rect };

/** One picture of the scenery. Streets are flat ground, and stretch to the step of the rows. */
function Piece({ testID, source, rect }: PieceProps) {
  return (
    <Image
      testID={testID}
      source={source}
      resizeMode="stretch"
      style={{ position: 'absolute', ...rect }}
    />
  );
}

/** Footings in the 1640 × 246 wall artwork. Leave the cobbled entrance in sunlight. */
function WallContact({ wall }: { wall: Rect }) {
  const scale = wall.width / 1640;
  const footing = (left: number, bottom: number, width: number) => (
    <View
      key={left}
      style={{
        position: 'absolute',
        left: left * scale,
        top: (bottom - 24) * scale,
        width: width * scale,
        height: 29 * scale,
        borderRadius: 14 * scale,
        backgroundColor: 'rgba(25, 20, 13, 0.46)',
        boxShadow: [{
          offsetX: 9 * scale,
          offsetY: 3 * scale,
          blurRadius: 13 * scale,
          color: 'rgba(26, 19, 11, 0.62)',
        }],
      }}
    />
  );
  return (
    <View style={{ position: 'absolute', ...wall, overflow: 'hidden' }}>
      {footing(0, 205, 722)}
      {footing(918, 205, 722)}
      {[230, 488, 1152, 1410].map((x) => footing(x - 47, 220, 99))}
      {[710, 930].map((x) => footing(x - 45, 225, 90))}
    </View>
  );
}

// Reuse the existing stonework and tree silhouettes at the scale of a side street.
// All props are scalar so selection and timer updates leave this layer alone.
const District = memo(function District({
  x, y, side, index, paved, vacant,
}: {
  x: number;
  y: number;
  side: number;
  index: number;
  paved: boolean;
  vacant: boolean;
}) {
  // One verge per lane. Neighbouring gardens used to occupy the same gap.
  const pair = LOTS_ACROSS * 2 - 1;
  const longRow = index % pair < LOTS_ACROSS;
  const east = Math.floor(index / pair) % 2 === (longRow ? 0 : 1);
  const conifers = vacant && index % 3 === 0;
  const narrow = conifers || (!vacant && index % 3 === 1);
  const extent = side * (vacant ? 0.96 : narrow ? 0.9 : 0.68 + (index % 3) * 0.07);
  const diameter = side * (longRow ? 1.16 : 1.08);
  const width = narrow ? extent / 2 : extent;
  return (
    <>
      {paved && (
        <Piece
          testID="district-court"
          source={PLAZA}
          rect={{
            left: x - diameter / 2,
            top: y - diameter * 0.46,
            width: diameter,
            height: diameter,
          }}
        />
      )}
      <Piece
        testID="district-garden"
        source={conifers ? EDGES.right : narrow ? EDGES.left : GROVE}
        rect={{
          left: x + (east ? 1 : -1) * (vacant ? 0.25 : 0.41) * side - width / 2,
          top: y - side * (vacant ? 0.12 : 0.055) - extent * 0.76,
          width,
          height: extent,
        }}
      />
    </>
  );
});

export type CitySceneProps = {
  city: CityData;
  /** Device time at which `city` arrived. A cached city keeps its original one. */
  receivedAt: number;
  /**
   * Shown between the city's identity and the scene. It is told whether it is the one to
   * say that upgrading takes a connection.
   */
  notice?: (saysUpgradeOffline: boolean) => ReactNode;
  isRefreshing: boolean;
  /** The tab is the one on the screen. Behind another, the people of the city stand still. */
  isInView?: boolean;
  onRefresh: () => void;
};

export function CityScene({ city, receivedAt, notice, isRefreshing, isInView = true, onRefresh }: CitySceneProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [pressedSlot, setPressedSlot] = useState<string | null>(null);
  const selectedSlot = useCitySelectionStore((state) => state.selectedSlot);
  const selectSlot = useCitySelectionStore((state) => state.selectSlot);
  const clearSelection = useCitySelectionStore((state) => state.clearSelection);
  const isScreenReaderOn = useScreenReader();
  const sheetFocus = useFocusReturn(isScreenReaderOn);
  const plotButtons = useRef(new Map<string, View>());

  const openSlot = (slot: string, findButton?: () => View | null | undefined) => {
    // What opened it from the queue may leave with the work it stood for.
    sheetFocus.openedBy(() => findButton?.() ?? plotButtons.current.get(slot));
    selectSlot(slot);
  };

  // The device clock is never trusted as the source of the deadline. The skew is
  // taken when the snapshot arrived, not now: measured on each render, a city
  // kept on screen without a connection would restart its own countdowns.
  const clockSkewMs = receivedAt - Date.parse(city.server_time);

  const constructionByCode = new Map(
    city.constructions.map((construction) => [construction.building_code, construction]),
  );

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

  const cell = frame.width / LOTS_ACROSS;
  const measurePlot = usePlotCaption(cell);
  const { order, hasPalace } = cityOrder(
    city.slots.length,
    city.slots.findIndex(({ building }) => building?.code === 'palace'),
  );
  // From the top of the screen down, which is also the order a screen reader follows.
  const plots = order.map((index) => {
    const slot = city.slots[index]!;
    const construction = slot.building
      ? (constructionByCode.get(slot.building.code) ?? null)
      : null;
    return { slot, construction, canUpgrade: upgradeStates.get(slot.slot) === 'ready' };
  });
  const closestUpgrade = closestShortfall(
    plots.flatMap(({ slot: { slot, building } }) =>
      building !== null && upgradeStates.get(slot) === 'cannot_afford'
        ? [{ id: slot, nameKey: building.name_key, cost: building.next_level_cost }]
        : [],
    ),
    city.resources.current,
  );
  const layoutWith = (isShort: boolean) =>
    computeCityLayout({
      width: frame.width,
      visibleHeight: frame.height,
      plates: plots.map(({ slot: { building }, construction }) =>
        building === null
          ? null
          : measurePlot(building, { isBuilding: construction !== null, isShort }).plate,
      ),
      hasPalace,
      gap: { rows: theme.spacing.md, wall: theme.spacing.xs },
      minTouchTarget: theme.minTouchTarget,
    });
  const withFullNames = layoutWith(false);
  const isTight =
    withFullNames !== null &&
    (withFullNames.scrolls || withFullNames.picture < cell * FULL_NAME_PICTURE);
  const withShortNames = isTight ? layoutWith(true) : null;
  // A scene that scrolls all the same has room for the full ones.
  const usesShortNames = withShortNames !== null && !withShortNames.scrolls;
  const layout = usesShortNames ? withShortNames : withFullNames;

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
      height: layout?.height,
      // The scene ends with the wall. On the web, whatever passed it would leave a few
      // points to scroll.
      overflow: 'hidden',
    },
    // The explicit size matters: a bundled image carries its file's own
    // 1024x1024 as a default style, which beats the insets of `absoluteFill`
    // and made the scene scroll past the last plot into empty ground.
    groundArt: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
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

      {notice?.(needsUpgradeNotice([...upgradeStates.values()], city.constructions.length))}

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
          {layout !== null && (
            // The buttons over it say all there is to say of the pictures.
            <View
              testID="city-art"
              aria-hidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            >
              {/* No key comes from a position: a scene that changes height would mount its
                  pictures again, and they would blink. */}
              {layout.streets.map(({ kind, rect }, index) => (
                <Piece key={index} testID="city-street" source={STREETS[kind]} rect={rect} />
              ))}
              {layout.plots.length > 0 && (
                <Piece testID="city-gate-road" source={GATE_ROAD} rect={layout.gateRoad} />
              )}
              {layout.plaza !== null && (
                <Piece testID="city-plaza" source={PLAZA} rect={layout.plaza} />
              )}
              {layout.plots.map(({ picture }, index) => {
                const building = plots[index]!.slot.building;
                if (building?.code === 'palace') return null;
                return (
                  <District
                    key={plots[index]!.slot.slot}
                    x={picture.left + picture.width / 2}
                    y={picture.top + picture.height * LOT.middle}
                    side={picture.width}
                    index={index}
                    paved={building !== null && [
                      'academy', 'warehouse', 'barracks', 'marketplace', 'tavern', 'walls',
                    ].includes(building.code)}
                    vacant={building === null}
                  />
                );
              })}
              {/* A staggered tree line behind the parapet. Scale with the masonry,
                  keeping the centre clear for the road and the gate towers. */}
              {layout.plots.length > 0 &&
                [
                  { x: 0.085, size: 0.63, source: EDGES.left, aspect: 0.5 },
                  { x: 0.237, size: 1.14, source: GROVE, aspect: 1 },
                  { x: 0.313, size: 0.79, source: EDGES.left, aspect: 0.5 },
                  { x: 0.696, size: 0.96, source: EDGES.right, aspect: 0.5 },
                  { x: 0.77, size: 0.89, source: GROVE, aspect: 1 },
                  { x: 0.944, size: 0.81, source: EDGES.left, aspect: 0.5 },
                ].map(({ x, size, source, aspect }) => {
                  const height = layout.wall.height * size;
                  const width = height * aspect;
                  return (
                    <Piece
                      key={x}
                      testID="city-rampart-trees"
                      source={source}
                      rect={{
                        left: layout.wall.width * x - width / 2,
                        top: layout.wall.top + layout.wall.height * 0.49 - height * 0.8,
                        width,
                        height,
                      }}
                    />
                  );
                })}
              <WallContact wall={layout.wall} />
              <Piece testID="city-wall" source={WALL} rect={layout.wall} />
              {layout.edges.map(({ side, rect }, index) => (
                <Piece
                  key={index}
                  testID="city-edge"
                  source={EDGES[side]}
                  rect={rect}
                />
              ))}
              {plots.map(({ slot, construction }, index) => {
                // Whoever walks a street is in front of the row behind it, and behind the next.
                const row = layout.streets.findIndex(
                  (_, street) => layout.rowStarts[street + 1] === index,
                );
                return (
                  <Fragment key={slot.slot}>
                    {row >= 0 && (
                      <CityFolk
                        street={layout.streets[row]!}
                        row={row}
                        picture={layout.picture}
                        isInView={isInView}
                      />
                    )}
                    <CitySlotArt
                      slot={slot}
                      plot={layout.plots[index]!}
                      isBuilding={construction !== null}
                      isSelected={selectedSlot === slot.slot}
                      isPressed={pressedSlot === slot.slot}
                    />
                  </Fragment>
                );
              })}
              {/* What the last row has over: trees, so the scene does not end in a hole. */}
              {layout.groves.map((rect, index) => (
                <Piece key={index} testID="city-grove" source={GROVE} rect={rect} />
              ))}
            </View>
          )}
          {layout !== null &&
            plots.map(({ slot, construction, canUpgrade }, index) => (
              <CitySlot
                key={slot.slot}
                ref={(button) => {
                  if (button) plotButtons.current.set(slot.slot, button);
                  else plotButtons.current.delete(slot.slot);
                }}
                slot={slot}
                plot={layout.plots[index]!}
                size={cell}
                usesShortName={usesShortNames}
                isBuilding={construction !== null}
                canUpgrade={canUpgrade}
                isSelected={selectedSlot === slot.slot}
                constructionFinishTimestamp={
                  construction ? Date.parse(construction.finishes_at) + clockSkewMs : null
                }
                onPress={openSlot}
                onPressedChange={(pressed, isPressed) => setPressedSlot(isPressed ? pressed : null)}
              />
            ))}
        </View>
      </ScrollView>

      <ConstructionQueueStrip
        constructions={city.constructions}
        queueLimit={city.queue_limit}
        idleHint={idleHintFor([...upgradeStates.values()])}
        closestUpgrade={closestUpgrade}
        slotForBuildingCode={(code) => plotByBuildingCode.get(code)?.slot ?? null}
        nameKeyForBuildingCode={(code) => plotByBuildingCode.get(code)?.nameKey ?? null}
        clockSkewMs={clockSkewMs}
        onSelectSlot={openSlot}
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
        isScreenReaderOn={isScreenReaderOn}
        onClose={() => {
          sheetFocus.closing();
          clearSelection();
        }}
        onConstructionFinish={onRefresh}
      />
    </View>
  );
}
