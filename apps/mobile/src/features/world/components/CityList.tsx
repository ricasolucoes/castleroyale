import { useMemo, type RefObject } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { WorldMapCity } from '@castleroyale/contracts';

import { allianceFact, cityTitle, distanceFact, tilesBetween } from '@/features/world/cityFacts';
import { castleMarker, playerAllianceTag } from '@/features/world/rendering/castle';
import { RowList } from '@/shared/components/RowList';
import { Text } from '@/shared/components/Text';
import { selectionFeedback } from '@/shared/feedback/haptics';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** The key of a place, and of its city's row in `rowRefs`. */
export const placeKey = (x: number, y: number) => `${x},${y}`;

export type CityListProps = {
  cities: readonly WorldMapCity[];
  playerX: number;
  playerY: number;
  selectedX: number | null;
  selectedY: number | null;
  onSelect: (x: number, y: number) => void;
  /** Filled with the row of each city on the list, by `placeKey`. */
  rowRefs: RefObject<Map<string, View>>;
};

/**
 * The cities of the map as buttons, for who uses a screen reader: on the map they are only
 * drawn. In the screen's flow, below the map and never over it, and scrollable past a third
 * of the screen, so the map keeps room for the sheet a city opens.
 */
export function CityList({
  cities,
  playerX,
  playerY,
  selectedX,
  selectedY,
  onSelect,
  rowRefs,
}: CityListProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const factVariant = isTablet ? 'body' : 'label';

  // The player's own first, then the nearest. Ties keep one order whatever the server's is.
  const rows = useMemo(
    () =>
      cities
        .map((city) => ({ city, distance: tilesBetween(city, { x: playerX, y: playerY }) }))
        .sort(
          (a, b) =>
            Number(b.city.is_player_city) - Number(a.city.is_player_city) ||
            a.distance - b.distance ||
            a.city.y - b.city.y ||
            a.city.x - b.city.x,
        ),
    [cities, playerX, playerY],
  );
  const playerTag = playerAllianceTag(cities);

  return (
    <ScrollView
      testID="city-list"
      style={{
        flexGrow: 0,
        flexShrink: 0,
        maxHeight: '35%',
        borderTopWidth: 1,
        borderTopColor: theme.color.hud.edge,
      }}
      contentContainerStyle={{
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
      }}
    >
      <Text accessibilityRole="header" variant={isTablet ? 'title' : 'heading'}>
        {t('world.city_list')}
      </Text>
      {rows.length > 0 && (
        <RowList label={t('world.city_list')}>
          {rows.map(({ city, distance }) => {
            const title = cityTitle(city, t);
            const facts = [
              allianceFact(city, castleMarker(city, playerTag), t),
              t('world.coordinates', { x: city.x, y: city.y }),
              distanceFact(distance, t),
            ].filter((fact) => fact !== null);
            const isSelected = city.x === selectedX && city.y === selectedY;

            return (
              <View key={city.id} role="listitem">
                <Pressable
                  ref={(row) => {
                    const key = placeKey(city.x, city.y);
                    if (row) rowRefs.current.set(key, row);
                    else rowRefs.current.delete(key);
                  }}
                  accessibilityRole="button"
                  // Coordinates have a comma of their own.
                  accessibilityLabel={[title, ...facts].join('. ')}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    selectionFeedback();
                    onSelect(city.x, city.y);
                  }}
                  style={({ pressed }) => ({
                    minHeight: theme.minTouchTarget,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.spacing.sm,
                    paddingHorizontal: theme.spacing.md,
                    paddingVertical: theme.spacing.sm,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <View style={{ flex: 1 }}>
                    <Text variant={isTablet ? 'heading' : 'body'}>{title}</Text>
                    <View
                      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.md }}
                    >
                      {facts.map((fact) => (
                        <Text key={fact} variant={factVariant} color={theme.color.text.secondary}>
                          {fact}
                        </Text>
                      ))}
                    </View>
                  </View>
                  {isSelected && (
                    <MaterialCommunityIcons
                      aria-hidden
                      name="check"
                      size={theme.spacing.xl}
                      color={theme.color.text.primary}
                    />
                  )}
                </Pressable>
              </View>
            );
          })}
        </RowList>
      )}
      {!cities.some((city) => !city.is_player_city) && (
        <Text variant={factVariant} color={theme.color.text.secondary}>
          {t('world.city_list_alone')}
        </Text>
      )}
    </ScrollView>
  );
}
