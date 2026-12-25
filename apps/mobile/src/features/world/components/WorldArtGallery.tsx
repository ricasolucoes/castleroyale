import { Image, View, type ImageSourcePropType, type ImageURISource } from 'react-native';
import {
  BottomSheetHandle,
  useBottomSheet,
  type BottomSheetHandleProps,
} from '@gorhom/bottom-sheet';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { SheetContent, SheetText } from '@/shared/components/SheetContent';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/**
 * Two to a row on a tablet, one under the other on a phone. The two widest shapes come first:
 * on a phone that leaves the third cut by the bottom edge, which shows that the list goes on.
 * A `cutout` has no background of its own.
 */
const WORLD_ART = [
  [
    {
      labelKey: 'world.art_world_overview',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/world-overview.jpg'),
      cutout: false,
    },
    {
      labelKey: 'world.art_marker_atlas',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/marker-atlas-cutout.png'),
      cutout: true,
    },
  ],
  [
    {
      labelKey: 'world.art_region_detail',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/region-detail.jpg'),
      cutout: false,
    },
    {
      labelKey: 'world.art_terrain_atlas',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/terrain-atlas-cutout.png'),
      cutout: true,
    },
  ],
] as const;

/** Width over height. On the web a bundled image already is its own description. */
function ratioOf(asset: ImageSourcePropType): number {
  const { width, height } =
    typeof asset === 'number' ? Image.resolveAssetSource(asset) : (asset as ImageURISource);
  return width && height ? width / height : 1;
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
  // The white flag and the snow need a sand behind them on the light theme. On the dark one
  // the sheet's own colour serves, so no box shows.
  const cutoutColor =
    theme.name === 'light' ? theme.color.border.strong : theme.color.surface.raised;

  if (!open) return null;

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
          ...(!isTablet && { maxWidth: theme.spacing['3xl'] * 12, alignSelf: 'center' }),
          gap: theme.spacing.lg,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.lg,
        }}
      >
        {WORLD_ART.map((row) => (
          <View
            key={row[0].labelKey}
            style={{ flexDirection: isTablet ? 'row' : 'column', gap: theme.spacing.lg }}
          >
            {row.map(({ labelKey, source, cutout }) => {
              const ratio = ratioOf(source);
              return (
                <View
                  key={labelKey}
                  // Widths in proportion to the ratios give the row a single height.
                  style={{ gap: theme.spacing.xs, ...(isTablet && { flex: ratio }) }}
                >
                  <Image
                    accessibilityLabel={t(labelKey)}
                    source={source}
                    // A bundled image carries its file's own size as a default style, and
                    // that height beats `aspectRatio` on web and native alike.
                    style={{
                      width: '100%',
                      height: 'auto',
                      aspectRatio: ratio,
                      ...(cutout && { backgroundColor: cutoutColor }),
                    }}
                  />
                  <SheetText variant="caption">{t(labelKey)}</SheetText>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}
