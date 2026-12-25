import { createContext, use, type Ref } from 'react';
import { View } from 'react-native';

import { Text, type TextVariant } from '@/shared/components/Text';

/** Given by a `BottomSheet` that takes the focus to its title. */
export const SheetTitleContext = createContext<Ref<View> | null>(null);

/** The title of a sheet. Only an element of its own can take the focus. */
export function SheetTitle({ title, variant }: { title: string; variant: TextVariant }) {
  const ref = use(SheetTitleContext);

  if (ref === null) {
    return (
      <Text accessibilityRole="header" variant={variant}>
        {title}
      </Text>
    );
  }
  return (
    <View ref={ref} accessible accessibilityRole="header" tabIndex={-1}>
      <Text variant={variant}>{title}</Text>
    </View>
  );
}
