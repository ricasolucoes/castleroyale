import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type ZoomControlsProps = {
  /** The limit the map is at, whose button has nothing left to do. */
  limit: 'min' | 'max' | null;
  onStep: (direction: 1 | -1) => void;
};

const STEPS = [
  { direction: 1, limit: 'max', icon: 'plus', label: 'world.zoom_in', testID: 'map-zoom-in' },
  { direction: -1, limit: 'min', icon: 'minus', label: 'world.zoom_out', testID: 'map-zoom-out' },
] as const;

/**
 * Zoom without a pinch, for a hand that holds the phone.
 *
 * It sits in the top corner opposite the panel, which never reaches this far: the
 * bottom one belongs to the way back to the city, which comes and goes with the
 * first zoom and would move the buttons from under the finger.
 *
 * One plate with no gap, and a fill of its own: a touch that misses a button by
 * little, or lands on a disabled one, stops here instead of selecting a tile.
 */
export function ZoomControls({ limit, onStep }: ZoomControlsProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();

  return (
    <View
      style={{
        position: 'absolute',
        top: theme.spacing.lg,
        right: theme.spacing.lg,
        borderRadius: theme.radius.md,
        overflow: 'hidden',
        backgroundColor: theme.color.hud.panel,
      }}
    >
      {STEPS.map((step, index) => {
        const isDisabled = limit === step.limit;
        return (
          <Pressable
            key={step.icon}
            testID={step.testID}
            accessibilityRole="button"
            accessibilityLabel={t(step.label)}
            accessibilityState={{ disabled: isDisabled }}
            disabled={isDisabled}
            onPress={() => onStep(step.direction)}
            style={({ pressed }) => ({
              minWidth: theme.minTouchTarget,
              minHeight: theme.minTouchTarget,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDisabled ? theme.color.bg.sunken : theme.color.hud.panel,
              opacity: pressed ? 0.75 : 1,
              ...(index > 0 && { borderTopWidth: 1, borderTopColor: theme.color.hud.edge }),
            })}
          >
            <MaterialCommunityIcons
              aria-hidden
              name={step.icon}
              size={theme.spacing[isTablet ? '2xl' : 'xl']}
              color={isDisabled ? theme.color.text.secondary : theme.color.text.primary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
