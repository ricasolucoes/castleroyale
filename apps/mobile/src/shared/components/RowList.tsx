import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme';

/** Rows in one frame, split by hairlines. Each child brings its own `role="listitem"`. */
export function RowList({ label, children }: { label: string; children: ReactNode }) {
  const theme = useTheme();

  return (
    <View
      role="list"
      aria-label={label}
      style={{
        borderWidth: 1,
        borderColor: theme.color.border.subtle,
        borderRadius: theme.radius.md,
        backgroundColor: theme.color.surface.raised,
      }}
    >
      {Children.map(children, (row, index) => (
        <View
          style={
            index > 0 && { borderTopWidth: 1, borderTopColor: theme.color.border.subtle }
          }
        >
          {row}
        </View>
      ))}
    </View>
  );
}
