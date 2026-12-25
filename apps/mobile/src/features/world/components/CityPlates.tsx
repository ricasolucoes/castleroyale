import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { mapOrigin, type MapCamera, type MapView } from '@/features/world/rendering/camera';
import { castleMarker, playerAllianceTag, type CastleMarker } from '@/features/world/rendering/castle';
import type { MapMarker } from '@/features/world/rendering/commands';
import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';

export type NamedMarker = MapMarker & { player_name?: string | null };

/** Where the plate hangs, in tiles below the middle of the city's own. */
const PLATE_DROP = 0.5;

/** Room a plate has across, in points. A longer name ends in an ellipsis; the sheet has it whole. */
const PLATE_ROOM = { phone: 132, tablet: 208 };

type PlateProps = {
  city: NamedMarker;
  name: string;
  marker: CastleMarker;
  camera: SharedValue<MapCamera>;
  view: MapView;
};

function CityPlate({ city, name, marker, camera, view }: PlateProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();
  const room = isTablet ? PLATE_ROOM.tablet : PLATE_ROOM.phone;
  const { x, y } = city;
  // It follows the city and never grows with it: at any zoom the name has the same size.
  const follow = useAnimatedStyle(() => {
    'worklet';
    const scale = view.tileSize * camera.value.zoom;
    const origin = mapOrigin(camera.value, view);
    return {
      transform: [
        { translateX: origin.x + (x - view.extent.minX + 0.5) * scale - room / 2 },
        { translateY: origin.y + (y - view.extent.minY + 0.5 + PLATE_DROP) * scale },
      ],
    };
  });

  return (
    <Animated.View
      testID="city-plate"
      style={[{ position: 'absolute', left: 0, top: 0, width: room, alignItems: 'center' }, follow]}
    >
      <View
        style={{
          maxWidth: room,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.xs,
          paddingHorizontal: theme.spacing.xs,
          borderRadius: theme.radius.sm,
          borderWidth: 1,
          borderColor: marker === 'player' ? theme.color.accent.gold : theme.color.hud.edge,
          backgroundColor: theme.color.hud.panel,
        }}
      >
        {marker !== 'city' && (
          <MaterialCommunityIcons
            name={marker === 'player' ? 'crown' : 'flag-variant'}
            size={theme.typography.caption.size}
            color={marker === 'player' ? theme.color.accent.gold : theme.color.text.primary}
          />
        )}
        <Text variant={isTablet ? 'label' : 'caption'} numberOfLines={1} style={{ flexShrink: 1 }}>
          {city.alliance_tag ? `[${city.alliance_tag}] ${name}` : name}
        </Text>
      </View>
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
  const playerTag = playerAllianceTag(cities);
  const { minX, maxX, minY, maxY } = view.extent;

  return (
    <View
      testID="city-plates"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      {cities.map((city) =>
        // Servers older than the field send no name.
        city.player_name && city.x >= minX && city.x <= maxX && city.y >= minY && city.y <= maxY ? (
          <CityPlate
            key={`${city.x}:${city.y}`}
            city={city}
            name={city.player_name}
            marker={castleMarker(city, playerTag)}
            camera={camera}
            view={view}
          />
        ) : null,
      )}
    </View>
  );
}
