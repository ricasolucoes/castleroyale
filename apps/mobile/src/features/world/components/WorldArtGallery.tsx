import {
  Image,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type ImageURISource,
} from 'react-native';
import {
  BottomSheetHandle,
  useBottomSheet,
  type BottomSheetHandleProps,
} from '@gorhom/bottom-sheet';

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CastleFigure } from './CastleFigure';
import { castleInk } from '@/features/world/rendering/castle';
import { breakLines } from '@/features/city/rendering/caption';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { SheetContent, SheetText } from '@/shared/components/SheetContent';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * Two to a row on a tablet, one under the other on a phone. The square one comes third: on a
 * phone the bottom edge cuts it, which shows that the list goes on. The two PNG fade out at
 * the edges, straight onto the sheet.
 */
const WORLD_ART = [
  [
    {
      id: 'world',
      captionKey: 'world.art_world_overview',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/world-overview.jpg'),
    },
    {
      id: 'castles',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/marker-atlas-cutout.png'),
    },
  ],
  [
    {
      id: 'region',
      captionKey: 'world.art_region_detail',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/region-detail.jpg'),
    },
    {
      id: 'terrains',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/terrain-atlas-cutout.png'),
    },
  ],
] as const;

/** The castles of the picture, from left to right. */
const CASTLES = [
  { marker: 'ally', icon: 'flag-variant', nameKey: 'world.art_ally_city' },
  { marker: 'player', icon: 'crown', nameKey: 'world.your_city' },
  { marker: 'city', icon: 'castle', nameKey: 'world.other_city' },
] as const;

/** Each side of the picture, over its width: thirds of the rest have a castle in the middle. */
const CASTLES_MARGIN = 0.055;

/** The terrains of the picture, by row, and where each row is in it, over its height. */
const TERRAINS = [
  ['plains', 'forest', 'hills'],
  ['mountains', 'river', 'road'],
] as const;
const TERRAIN_ROW_TOPS = [30 / 760, 380 / 760] as const;
const TERRAIN_ROW_HEIGHT = 344 / 760;

/** Width over height. On the web a bundled image already is its own description. */
function ratioOf(asset: ImageSourcePropType): number {
  const { width, height } =
    typeof asset === 'number' ? Image.resolveAssetSource(asset) : (asset as ImageURISource);
  return width && height ? width / height : 1;
}

/** A whole illustration. The text under it is what a screen reader reads. */
function Picture({ source }: { source: ImageSourcePropType }) {
  return (
    <View aria-hidden>
      <Image
        source={source}
        // A bundled image carries its file's own size as a default style, and
        // that height beats `aspectRatio` on web and native alike.
        style={{ width: '100%', height: 'auto', aspectRatio: ratioOf(source) }}
      />
    </View>
  );
}

/** No word of these names has to break to fit in `width`. */
function holdsWords(names: readonly string[], fontSize: number, width: number): boolean {
  // With an empty word after it, a word too long for the line takes two.
  return names
    .flatMap((name) => name.split(' '))
    .every((word) => breakLines([word, ''], fontSize, width).length === 1);
}

type NamedArtProps = {
  source: ImageSourcePropType;
  /** Points the picture has across. */
  width: number;
  /** Of the names, in points on the screen. */
  fontSize: number;
};

/** Whose each castle is, under it. Text too large for that goes in a list, with a castle each. */
function CastleArt({ source, width, fontSize }: NamedArtProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const names = CASTLES.map(({ nameKey }) => t(nameKey));
  const margin = width * CASTLES_MARGIN;
  const nameWidth = (width - margin * 2) / CASTLES.length - theme.spacing.sm;
  const isUnder = holdsWords(names, fontSize, nameWidth);
  const home = castleInk('player', theme);

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <Picture source={source} />
      <View
        testID="castle-names"
        style={
          isUnder
            ? { flexDirection: 'row', paddingHorizontal: margin }
            : { gap: theme.spacing.sm }
        }
      >
        {CASTLES.map(({ marker, nameKey, icon }) =>
          isUnder ? (
            <View
              key={marker}
              style={{ flex: 1, paddingHorizontal: theme.spacing.xs, gap: theme.spacing.xs }}
            >
              <View
                aria-hidden
                testID={`atlas-symbol-${marker}`}
                style={{
                  alignSelf: 'center',
                  borderRadius: theme.radius.sm,
                  paddingHorizontal: theme.spacing.sm,
                  paddingVertical: theme.spacing.xs,
                  backgroundColor: marker === 'player' ? home.fill : theme.color.hud.panel,
                }}
              >
                <MaterialCommunityIcons
                  name={icon}
                  size={theme.typography.heading.size}
                  color={marker === 'player' ? home.edge : theme.color.text.primary}
                />
              </View>
              <SheetText variant="label" style={{ textAlign: 'center' }}>
                {t(nameKey)}
              </SheetText>
            </View>
          ) : (
            <View
              key={marker}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
            >
              <CastleFigure marker={marker} tileSize={theme.minTouchTarget} ground="sheet" />
              <SheetText variant="label" style={{ flex: 1 }}>
                {t(nameKey)}
              </SheetText>
            </View>
          ),
        )}
      </View>
    </View>
  );
}

/** The picture cut into its six terrains, each over its name. Larger text takes fewer columns. */
function TerrainArt({ source, width, fontSize }: NamedArtProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const terrains = TERRAINS.flatMap((row, rowIndex) =>
    row.map((terrain, column) => ({
      terrain,
      name: t(`world.terrain_name_${terrain}`),
      column,
      top: TERRAIN_ROW_TOPS[rowIndex]!,
    })),
  );
  const names = terrains.map(({ name }) => name);
  const columns = [3, 2].find((count) => holdsWords(names, fontSize, width / count)) ?? 1;
  const ratio = ratioOf(source);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.spacing.md }}>
      {terrains.map(({ terrain, name, column, top }) => (
        <View
          key={terrain}
          testID="terrain"
          style={{ width: `${100 / columns}%`, gap: theme.spacing.xs }}
        >
          <View
            aria-hidden
            style={{
              overflow: 'hidden',
              aspectRatio: ratio / TERRAINS[0].length / TERRAIN_ROW_HEIGHT,
            }}
          >
            <Image
              source={source}
              style={{
                position: 'absolute',
                left: `${-100 * column}%`,
                top: `${(-100 * top) / TERRAIN_ROW_HEIGHT}%`,
                width: `${100 * TERRAINS[0].length}%`,
                height: 'auto',
                aspectRatio: ratio,
              }}
            />
          </View>
          <SheetText variant="label" style={{ textAlign: 'center' }}>
            {name}
          </SheetText>
        </View>
      ))}
    </View>
  );
}

/** The title and the way out stay in place while the illustrations scroll under them. */
function AtlasHandle(props: BottomSheetHandleProps) {
  const { t } = useTranslation();
  const { close } = useBottomSheet();

  return (
    <>
      <BottomSheetHandle {...props} />
      <SheetContent title={t('world.art_title')} onClose={() => close()}>
        {null}
      </SheetContent>
    </>
  );
}

export type WorldArtGalleryProps = {
  open: boolean;
  onClose: () => void;
};

export function WorldArtGallery({ open, onClose }: WorldArtGalleryProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const { width: windowWidth, fontScale } = useWindowDimensions();

  if (!open) return null;

  const maxWidth = theme.spacing['3xl'] * 12;
  const roomWidth = isTablet
    ? windowWidth - theme.spacing.lg * 3
    : Math.min(windowWidth, maxWidth) - theme.spacing.lg * 2;
  const fontSize = theme.typography[isTablet ? 'heading' : 'label'].size * fontScale;

  return (
    <BottomSheet
      // Unlike a tile's sheet, this one is not about the map behind it.
      isModal
      enablePanDownToClose
      handleComponent={AtlasHandle}
      onClose={onClose}
    >
      <View
        style={{
          // The width and margins of `SheetContent`, which holds the title above.
          width: '100%',
          ...(!isTablet && { maxWidth, alignSelf: 'center' }),
          gap: theme.spacing.lg,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.lg,
        }}
      >
        {WORLD_ART.map((row) => {
          const rowRatio = row.reduce((sum, { source }) => sum + ratioOf(source), 0);
          return (
            <View
              key={row[0].id}
              style={{ flexDirection: isTablet ? 'row' : 'column', gap: theme.spacing.lg }}
            >
              {row.map((art) => {
                const ratio = ratioOf(art.source);
                const named = {
                  source: art.source,
                  width: isTablet ? (roomWidth * ratio) / rowRatio : roomWidth,
                  fontSize,
                };
                return (
                  <View
                    key={art.id}
                    testID={`art-${art.id}`}
                    // Widths in proportion to the ratios give the row a single height.
                    style={{ gap: theme.spacing.xs, ...(isTablet && { flex: ratio }) }}
                  >
                    {art.id === 'castles' && <CastleArt {...named} />}
                    {art.id === 'terrains' && <TerrainArt {...named} />}
                    {'captionKey' in art && (
                      <>
                        <Picture source={art.source} />
                        <SheetText variant="caption">{t(art.captionKey)}</SheetText>
                      </>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
    </BottomSheet>
  );
}
