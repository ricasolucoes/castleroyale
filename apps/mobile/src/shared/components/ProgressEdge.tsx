import { View } from 'react-native';

import { useTheme } from '@/theme';

/** A progress bar along the bottom edge of its parent, which has to clip it. */
export function ProgressEdge({ percent }: { percent: number }) {
  const theme = useTheme();

  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: theme.spacing.xs,
        borderRadius: theme.radius.full,
        overflow: 'hidden',
        backgroundColor: theme.color.border.subtle,
      }}
    >
      <View
        style={{
          width: `${percent}%`,
          height: '100%',
          backgroundColor: theme.color.accent.bronze,
        }}
      />
    </View>
  );
}
