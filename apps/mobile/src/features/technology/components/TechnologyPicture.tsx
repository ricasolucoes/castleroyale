import { Image, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Technology } from '@castleroyale/contracts';
import { MIN_TOUCH_TARGET } from '@castleroyale/tooling/design-tokens';

import { technologyArt } from '@/features/technology/technologyArt';
import { technologyCategoryIcon } from '@/shared/components/technologyIcons';
import { useTheme, type AppTheme } from '@/theme';

/** The side of a card's picture. A tablet's sits beside the name, clear of the card's edges. */
export function technologyPictureSize(spacing: AppTheme['spacing'], isLarge = false): number {
  return spacing['3xl'] + spacing[isLarge ? 'xl' : '2xl'];
}

/**
 * The side of the picture beside a sheet's title on a phone, or 0 when there is no room
 * for one: with the system's font enlarged, the longest word of a name
 * ("Weaponsmithing") needs the width, or it would break.
 */
export function sheetPictureSize(
  spacing: AppTheme['spacing'],
  windowWidth: number,
  fontScale: number,
): number {
  const longestWord = spacing['3xl'] * 3 * fontScale;
  const closeButton = MIN_TOUCH_TARGET - spacing.sm;
  const left = Math.floor(windowWidth - spacing.lg * 2 - closeButton - spacing.sm * 2 - longestWord);
  return left < spacing['3xl'] ? 0 : Math.min(left, technologyPictureSize(spacing));
}

export type TechnologyPictureProps = {
  technology: Pick<Technology, 'code' | 'category'>;
  size: number;
};

/**
 * What a technology looks like, on its card and in its sheet. The name is always
 * beside it, so a screen reader skips it. One this version has no picture of shows
 * its category's glyph, in the same square.
 */
export function TechnologyPicture({ technology, size }: TechnologyPictureProps) {
  const theme = useTheme();
  const art = technologyArt(technology.code);

  if (art !== null) {
    return (
      <Image
        testID="technology-art"
        aria-hidden
        source={art}
        resizeMode="contain"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <View
      testID="technology-glyph"
      aria-hidden
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <MaterialCommunityIcons
        name={technologyCategoryIcon(technology.category)}
        size={size / 2}
        color={theme.color.text.secondary}
      />
    </View>
  );
}
