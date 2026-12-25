import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { SheetHeader, type SheetHeaderProps } from '@/shared/components/SheetHeader';
import { Text, type TextProps, type TextVariant } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';

export type SheetContentProps = SheetHeaderProps & { children: ReactNode };

/**
 * The body of a detail sheet. On a tablet it keeps the side margins of the screen
 * behind it, and `SheetColumns` uses the width. A phone on its side has no columns,
 * so there the body stops growing before a label and its value drift apart.
 */
export function SheetContent({ title, detail = null, figure, onClose, children }: SheetContentProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();

  return (
    <View
      style={{
        width: '100%',
        ...(!isTablet && { maxWidth: theme.spacing['3xl'] * 12, alignSelf: 'center' }),
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.lg,
      }}
    >
      <SheetHeader title={title} detail={detail} figure={figure} onClose={onClose} />
      {children}
    </View>
  );
}

export type SheetColumnsProps = {
  /** What the sheet is about. Alone, it takes the whole width. */
  main: ReactNode;
  /** What follows it: beside it on a tablet, below it on a phone. */
  side?: ReactNode;
  /** The buttons, last. On a tablet they stay at the bottom of the second column. */
  actions?: ReactNode;
  /** Gives the first column two thirds, when the second only has a button. */
  hasWideMain?: boolean;
};

/**
 * Two columns on a tablet, read first to last in the order a phone stacks them.
 * What `side` says stands right above the buttons it explains.
 * Text enlarged past what half the width can hold goes back to a single column.
 */
export function SheetColumns({ main, side, actions, hasWideMain = false }: SheetColumnsProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();
  const { width, fontScale } = useWindowDimensions();

  if (!isTablet) {
    return (
      <>
        {main}
        {side}
        {actions}
      </>
    );
  }

  const gap = theme.spacing.md;
  const columnWidth = (width - theme.spacing.lg * 3) / 2;
  const minColumnWidth = theme.spacing['3xl'] * 5 * fontScale;
  const isSplit = columnWidth >= minColumnWidth;

  return (
    <View
      testID="sheet-columns"
      style={isSplit ? { flexDirection: 'row', gap: theme.spacing.lg } : { gap }}
    >
      <View style={{ gap, ...(isSplit && { flex: hasWideMain ? 2 : 1 }) }}>{main}</View>
      {(side || actions) && (
        <View
          style={{
            gap,
            ...(isSplit && { flex: 1, minWidth: minColumnWidth }),
            ...(actions && { justifyContent: 'flex-end' }),
          }}
        >
          {side}
          {actions && (
            <View
              testID="sheet-actions"
              style={{ width: '100%', maxWidth: theme.spacing['3xl'] * 8, gap }}
            >
              {actions}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const TABLET_VARIANT: Record<TextVariant, TextVariant> = {
  display: 'display',
  title: 'display',
  heading: 'title',
  body: 'heading',
  label: 'heading',
  numeric: 'heading',
  caption: 'body',
};

/** The text of a detail sheet: larger on a tablet, but still the weight of its own variant. */
export function SheetText({ variant = 'body', style, ...rest }: TextProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();

  if (!isTablet) return <Text variant={variant} style={style} {...rest} />;
  return (
    <Text
      variant={TABLET_VARIANT[variant]}
      style={[
        { fontWeight: theme.typography[variant].weight },
        variant === 'numeric' && { fontVariant: [theme.typography.numeric.variant] },
        style,
      ]}
      {...rest}
    />
  );
}
