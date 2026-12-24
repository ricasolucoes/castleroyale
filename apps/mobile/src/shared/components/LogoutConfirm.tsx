import { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import { BottomSheetBackdrop, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';

import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type LogoutConfirmProps = {
  /** `unknown` may already have a login, so it is only told what it could lose. */
  accountKind: 'guest' | 'unknown';
  isLoggingOut: boolean;
  onLink: () => void;
  onLogout: () => void;
  onCancel: () => void;
};

const BACKDROP_OPACITY = 0.72;
/**
 * Just short of closed (-1): the spring takes a moment to settle once the sheet
 * is out of sight, and the backdrop must not swallow a tap meanwhile.
 */
const BACKDROP_RELEASE_INDEX = -0.95;

/** Stands between a player with no known login and losing the city for good. */
export function LogoutConfirm({
  accountKind,
  isLoggingOut,
  onLink,
  onLogout,
  onCancel,
}: LogoutConfirmProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const heading = useRef<View>(null);

  useEffect(() => {
    if (!heading.current) return;
    if (Platform.OS === 'web') {
      // The sheet is still below the screen here. Scrolling to it would shift the
      // sheet's clipped container for good, and leave a gap under the last button.
      (heading.current as unknown as HTMLElement).focus({ preventScroll: true });
    } else AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || isLoggingOut) return;
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', cancelOnEscape);
    return () => document.removeEventListener('keydown', cancelOnEscape);
  }, [isLoggingOut, onCancel]);

  // The darkest tone of each theme: `bg.*` is light on the light one.
  const backdropColor = theme.name === 'light' ? theme.color.text.primary : theme.color.bg.sunken;
  // Hidden from screen readers: "Cancel" already does the same, with a translated name.
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        accessible={false}
        accessibilityRole={null}
        accessibilityLabel={null}
        appearsOnIndex={0}
        disappearsOnIndex={BACKDROP_RELEASE_INDEX}
        opacity={BACKDROP_OPACITY}
        pressBehavior={isLoggingOut ? 'none' : 'close'}
        style={[props.style, { backgroundColor: backdropColor }]}
      />
    ),
    [backdropColor, isLoggingOut],
  );

  return (
    <BottomSheet
      accessibilityViewIsModal
      enablePanDownToClose={!isLoggingOut}
      // A drag that ends outside the browser window would leave it stuck above its place.
      enableOverDrag={false}
      onClose={onCancel}
      backdropComponent={renderBackdrop}
      handleIndicatorStyle={{ backgroundColor: theme.color.text.secondary }}
    >
      <View
        testID="logout-confirm"
        style={{
          width: '100%',
          maxWidth: theme.spacing['3xl'] * 12,
          alignSelf: 'center',
          gap: theme.spacing.md,
          paddingTop: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.lg,
        }}
      >
        <View ref={heading} accessible accessibilityRole="header" tabIndex={-1}>
          <Text variant="heading">{t('profile.logout_confirm_title')}</Text>
        </View>
        <Text>{t(`profile.logout_confirm_${accountKind}`)}</Text>
        <Button title={t('profile.link_email')} disabled={isLoggingOut} onPress={onLink} />
        <Button
          title={isLoggingOut ? t('profile.logging_out') : t('profile.logout_anyway')}
          variant="danger"
          disabled={isLoggingOut}
          onPress={onLogout}
        />
        <Button
          title={t('common.cancel')}
          variant="secondary"
          disabled={isLoggingOut}
          onPress={onCancel}
        />
      </View>
    </BottomSheet>
  );
}
