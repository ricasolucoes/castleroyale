import { useEffect } from 'react';
import { Image, Platform, View, type ImageSourcePropType, type ImageURISource } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetHandle,
  useBottomSheet,
  type BottomSheetBackdropProps,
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
 */
const WORLD_ART = [
  [
    {
      labelKey: 'world.art_world_overview',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/world-overview.png'),
    },
    {
      labelKey: 'world.art_marker_atlas',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/marker-atlas.png'),
    },
  ],
  [
    {
      labelKey: 'world.art_region_detail',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/region-detail.png'),
    },
    {
      labelKey: 'world.art_terrain_atlas',
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      source: require('../../../../assets/map/terrain-atlas.png'),
    },
  ],
] as const;

const BACKDROP_OPACITY = 0.72;
/** Just short of closed (-1), so the map takes touches as soon as the sheet is out of sight. */
const BACKDROP_RELEASE_INDEX = -0.95;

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

/** Unlike a tile's sheet, this one is not about the map behind it, so the map is held still. */
function AtlasBackdrop(props: BottomSheetBackdropProps) {
  const theme = useTheme();
  // The darkest tone of each theme: `bg.*` is light on the light one.
  const color = theme.name === 'light' ? theme.color.text.primary : theme.color.bg.sunken;

  return (
    <BottomSheetBackdrop
      {...props}
      // Hidden from screen readers: the header already has a translated way out.
      accessible={false}
      accessibilityRole={null}
      accessibilityLabel={null}
      appearsOnIndex={0}
      disappearsOnIndex={BACKDROP_RELEASE_INDEX}
      opacity={BACKDROP_OPACITY}
      pressBehavior="close"
      style={[props.style, { backgroundColor: color }]}
    />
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

  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <BottomSheet
      accessibilityViewIsModal
      enablePanDownToClose
      handleComponent={AtlasHandle}
      backdropComponent={AtlasBackdrop}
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
            {row.map(({ labelKey, source }) => {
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
                    style={{ width: '100%', height: 'auto', aspectRatio: ratio }}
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
