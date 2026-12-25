import { MaterialCommunityIcons } from '@expo/vector-icons';

import { useTheme } from '@/theme';

/**
 * "This building can be upgraded now." The same arrow on the plot and beside the
 * hint that explains it. Meant for `hud.panel`, where the accent of each theme
 * stays above 4.5:1; over the art it needs that plate behind it.
 *
 * Without a connection the order cannot be sent, so whoever draws it leaves it out.
 */
export function UpgradeArrow({ size }: { size: number }) {
  const theme = useTheme();
  const accent = theme.name === 'light' ? theme.color.accent.bronze : theme.color.accent.gold;
  return (
    <MaterialCommunityIcons
      aria-hidden
      name="arrow-up-bold"
      size={size}
      color={accent}
    />
  );
}
