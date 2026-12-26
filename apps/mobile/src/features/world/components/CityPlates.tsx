import { useCallback, useMemo, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import type { MapCamera, MapView } from '@/features/world/rendering/camera';
import { castleInk, castleMarker, playerAllianceTag, type CastleMarker } from '@/features/world/rendering/castle';
import type { MapMarker } from '@/features/world/rendering/commands';
import {
  placePlates,
  tilesToNeighbour,
  wrapName,
  type PlateLimits,
  type PlatePlace,
  type PlateSize,
} from '@/features/world/rendering/plate';
import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';

export type NamedMarker = MapMarker & { player_name?: string | null };

/** Room a plate has across, in points of a text at 100%: the usual, and the most for a long name. */
const PLATE_ROOM = { phone: { usual: 144, most: 184 }, tablet: { usual: 168, most: 216 } };

/** Under this width, in points of a text at 100%, the buttons at the bottom take two rows. */
const ONE_ROW_OF_BUTTONS = 320;

type PlateProps = {
  city: NamedMarker;
  name: string;
  marker: CastleMarker;
  /** Tiles to the nearest city of the same row. */
  neighbour: number;
  view: MapView;
  limits: PlateLimits;
  /** Its position in `places`. */
  index: number;
  places: SharedValue<PlatePlace[]>;
  onSize: (size: PlateSize) => void;
};

function CityPlate({
  city,
  name,
  marker,
  neighbour,
  view,
  limits,
  index,
  places,
  onSize,
}: PlateProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();
  const { fontScale } = useWindowDimensions();
  const tag = city.alliance_tag;
  const home = marker === 'player' ? castleInk(marker, theme) : null;
  const ink = home?.edge ?? theme.color.text.primary;
  const variant = isTablet ? 'label' : 'caption';
  const fontSize = theme.typography[variant].size * fontScale;
  const iconSize = theme.typography.caption.size;
  const gap = theme.spacing.xs;

  // What is not text: the padding, the border and the icon, which grows with the text.
  const frame = (gap + 1) * 2 + (marker === 'city' ? 0 : iconSize * fontScale + gap);
  const { text, width } = useMemo(() => {
    const { usual, most } = PLATE_ROOM[isTablet ? 'tablet' : 'phone'];
    const inside = view.frame.width - limits.corner.width - limits.gap * 2;
    return wrapName(tag ? `[${tag}] ${name}` : name, fontSize, {
      start: Math.min(inside, usual * fontScale) - frame,
      beside: neighbour * view.tileSize - gap - frame,
      max: Math.min(inside, most * fontScale) - frame,
    });
  }, [tag, name, neighbour, fontSize, fontScale, isTablet, frame, gap, view, limits]);

  // It follows the city and never grows with it: at any zoom the name has the same size.
  const follow = useAnimatedStyle(() => {
    'worklet';
    const place = places.value[index];
    return {
      opacity: place?.opacity ?? 0,
      transform: [{ translateX: place?.x ?? 0 }, { translateY: place?.y ?? 0 }],
    };
  });

  return (
    <Animated.View
      testID="city-plate"
      onLayout={({ nativeEvent: { layout } }) => onSize(layout)}
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap,
          paddingHorizontal: gap,
          borderRadius: theme.radius.sm,
          borderWidth: 1,
          borderColor: home?.edge ?? theme.color.hud.edge,
          backgroundColor: home?.fill ?? theme.color.hud.panel,
        },
        follow,
      ]}
    >
      {marker !== 'city' && (
        <MaterialCommunityIcons
          name={marker === 'player' ? 'crown' : 'flag-variant'}
          size={iconSize}
          color={ink}
        />
      )}
      <Text variant={variant} color={ink} style={{ maxWidth: width, textAlign: 'center' }}>
        {text}
      </Text>
    </Animated.View>
  );
}

/**
 * Who lives in each city, under its castle. Views and not Skia: in the browser Skia has no
 * font of its own. A screen reader has the same names in the list of cities.
 */
export function CityPlates({
  cities,
  camera,
  view,
}: {
  cities: readonly NamedMarker[];
  camera: SharedValue<MapCamera>;
  view: MapView;
}) {
  const theme = useTheme();
  const isTablet = useIsTablet();
  const { fontScale } = useWindowDimensions();
  const { minX, maxX, minY, maxY } = view.extent;
  const named = useMemo(() => {
    const playerTag = playerAllianceTag(cities);
    return cities.flatMap((city) =>
      // Servers older than the field send no name.
      city.player_name && city.x >= minX && city.x <= maxX && city.y >= minY && city.y <= maxY
        ? [
            {
              city,
              id: `${city.x}:${city.y}`,
              name: city.player_name,
              marker: castleMarker(city, playerTag),
              neighbour: tilesToNeighbour(city, cities),
            },
          ]
        : [],
    );
  }, [cities, minX, maxX, minY, maxY]);
  const { spacing, minTouchTarget } = theme;
  const lineOf = (variant: 'heading' | 'label' | 'body' | 'caption') =>
    theme.typography[variant].lineHeight * fontScale;
  const linkHeight = Math.max(minTouchTarget, lineOf(isTablet ? 'body' : 'caption'));
  const buttonHeight = Math.max(
    minTouchTarget,
    lineOf(isTablet ? 'heading' : 'label') + (spacing.md + 1) * 2,
  );
  // The sizes of `ZoomControls`, of `WorldArtLink` and of the button that returns to the city.
  const hasTwoRows = view.frame.width < ONE_ROW_OF_BUTTONS * fontScale;
  const limits = useMemo<PlateLimits>(
    () => ({
      gap: spacing.sm,
      corner: { width: spacing.lg + minTouchTarget, height: spacing.lg + minTouchTarget * 2 + 1 },
      bottom: {
        home: spacing.lg + linkHeight,
        away: spacing.lg + buttonHeight + (hasTwoRows ? spacing.sm + linkHeight : 0),
      },
    }),
    [spacing, minTouchTarget, linkHeight, buttonHeight, hasTwoRows],
  );

  /** Of every plate measured so far, by the place of its city. */
  const measured = useRef<Record<string, PlateSize>>({});
  const sizes = useSharedValue<Record<string, PlateSize> | null>(null);
  const setSize = useCallback(
    (id: string, { width, height }: PlateSize) => {
      measured.current = { ...measured.current, [id]: { width, height } };
      sizes.value = measured.current;
    },
    [sizes],
  );
  const spots = useMemo(() => named.map(({ city: { x, y }, id }) => ({ x, y, id })), [named]);
  const places = useDerivedValue(() => {
    'worklet';
    const known = sizes.value;
    return placePlates(
      spots,
      spots.map(({ id }) => known?.[id]),
      camera.value,
      view,
      limits,
    );
  });

  return (
    <View
      testID="city-plates"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      {named.map(({ id, ...plate }, index) => (
        <CityPlate
          key={id}
          {...plate}
          view={view}
          limits={limits}
          index={index}
          places={places}
          onSize={(size) => setSize(id, size)}
        />
      ))}
    </View>
  );
}
