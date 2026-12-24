import { useWindowDimensions } from 'react-native';

import { useTheme } from '@/theme';

/**
 * Wider than the app's reading column both ways, the same line `SceneMessage`
 * draws. A phone on its side is not one: it has no height to spare.
 */
export function useIsTablet(): boolean {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  return Math.min(width, height) > theme.spacing['3xl'] * 12;
}
