import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';

import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type ResearchBandProps = ViewProps & {
  icon: ReactNode;
  text: string;
  /** After the text: the countdown and the progress of a research under way. */
  children?: ReactNode;
};

/** The band above the tree, the same with a research under way and without one. */
export function ResearchBand({ icon, text, children, style, ...rest }: ResearchBandProps) {
  const theme = useTheme();

  return (
    <View
      {...rest}
      style={[
        {
          minHeight: theme.minTouchTarget,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          // The progress bar takes the bottom edge.
          paddingTop: theme.spacing.xs,
          paddingBottom: theme.spacing.sm,
          overflow: 'hidden',
          backgroundColor: theme.color.surface.raised,
        },
        style,
      ]}
    >
      {icon}
      <View style={{ flex: 1 }}>
        <Text variant="label">{text}</Text>
      </View>
      {children}
    </View>
  );
}
