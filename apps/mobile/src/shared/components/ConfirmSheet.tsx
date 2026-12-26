import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { ActionError } from '@/shared/components/ActionError';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { Button } from '@/shared/components/Button';
import { LoadingMark } from '@/shared/components/LoadingMark';
import { SheetTitle } from '@/shared/components/SheetTitle';
import { SpokenAlert } from '@/shared/components/SpokenAlert';
import { Text } from '@/shared/components/Text';
import { moveReaderFocus } from '@/shared/utils/moveReaderFocus';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type ConfirmSheetProps = {
  testID?: string;
  title: string;
  titleIcon?: ReactNode;
  message: string;
  /** Why the last attempt failed, already translated. Shows under the message. */
  error?: string | undefined;
  /** Why confirming has to wait, already translated. Takes the place of both. */
  blocked?: string | undefined;
  /** What cannot be undone, in the words of its button. */
  confirmTitle: string;
  /** The choice was made and is under way: only this shows, and the sheet no longer closes. */
  progress?: { title: string; detail: string } | undefined;
  /** The safe area under the sheet, on a screen with no tab bar to cover it. */
  bottomInset?: number;
  onConfirm: () => void;
  onCancel: () => void;
  /** A way out better than cancelling. Its button is the filled one. */
  children?: ReactNode;
  /** Fills the cancel button instead: for when `children` has nothing to press. */
  isCancelMain?: boolean;
};

/**
 * Asks before something the player cannot undo. Mount it to open it.
 *
 * What is safe comes first, with the only filled button. What is not comes last,
 * outlined and set apart.
 *
 * While it runs, the progress takes the place of everything, in a sheet as tall as
 * before. It also takes the focus, which would be lost with the button that was
 * pressed, and which goes back there if the action fails.
 */
export function ConfirmSheet({
  testID,
  title,
  titleIcon,
  message,
  error,
  blocked,
  confirmTitle,
  progress,
  bottomInset = 0,
  onConfirm,
  onCancel,
  children,
  isCancelMain = children === undefined,
}: ConfirmSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const [height, setHeight] = useState(0);
  const [messageHeight, setMessageHeight] = useState(0);
  const progressRef = useRef<View>(null);
  const cancelButton = useRef<View>(null);
  const confirmButton = useRef<View>(null);
  const wasBusy = useRef(false);

  const isBusy = progress !== undefined;
  const isBlocked = blocked !== undefined;

  // Before the effect that announces a failure, or the focus would cut it short.
  useLayoutEffect(() => {
    if (isBusy) {
      moveReaderFocus(progressRef.current);
    } else if (wasBusy.current) {
      moveReaderFocus((isBlocked ? cancelButton : confirmButton).current);
    } else if (isBlocked && globalThis.document?.activeElement === (confirmButton.current as unknown)) {
      // The browser drops the focus of a button that gets disabled.
      moveReaderFocus(cancelButton.current);
    }
    wasBusy.current = isBusy;
  }, [isBusy, isBlocked]);

  const titleVariant = isTablet ? 'title' : 'heading';
  const textVariant = isTablet ? 'heading' : 'body';
  const textStyle = { fontWeight: theme.typography.body.weight };

  return (
    <BottomSheet
      isModal
      enablePanDownToClose={!isBusy}
      // A drag that ends outside the browser window would leave it stuck above its place.
      enableOverDrag={false}
      onClose={onCancel}
      handleIndicatorStyle={{ backgroundColor: theme.color.text.secondary }}
    >
      <View
        testID={testID}
        onLayout={({ nativeEvent }) => {
          if (!isBusy) setHeight(nativeEvent.layout.height);
        }}
        style={{
          width: '100%',
          maxWidth: theme.spacing['3xl'] * 12,
          alignSelf: 'center',
          gap: theme.spacing.md,
          paddingTop: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.lg + bottomInset,
          ...(isBusy && { minHeight: height, justifyContent: 'center' }),
        }}
      >
        {progress ? (
          // One element, so the focus says all of it, once.
          <View
            ref={progressRef}
            accessible
            accessibilityRole="header"
            tabIndex={-1}
            style={{ alignItems: 'center', gap: theme.spacing.md }}
          >
            <LoadingMark color={theme.color.accent.bronze} />
            <Text variant={titleVariant} style={{ textAlign: 'center' }}>
              {progress.title}
            </Text>
            <Text
              variant={textVariant}
              color={theme.color.text.secondary}
              style={[textStyle, { textAlign: 'center' }]}
            >
              {progress.detail}
            </Text>
          </View>
        ) : (
          <>
            {titleIcon ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                {titleIcon}
                <View style={{ flex: 1 }}>
                  <SheetTitle title={title} variant={titleVariant} />
                </View>
              </View>
            ) : (
              <SheetTitle title={title} variant={titleVariant} />
            )}
            <View
              testID="confirm-message"
              onLayout={({ nativeEvent }) => {
                if (!isBlocked) setMessageHeight(nativeEvent.layout.height);
              }}
              // What takes its place is often shorter, and would lower the sheet.
              style={isBlocked && { minHeight: messageHeight, justifyContent: 'center' }}
            >
              {isBlocked ? (
                <SpokenAlert isPolite message={blocked}>
                  <Text variant={textVariant} style={textStyle}>
                    {blocked}
                  </Text>
                </SpokenAlert>
              ) : (
                <Text variant={textVariant} style={textStyle}>
                  {message}
                </Text>
              )}
            </View>
            {!isBlocked && error !== undefined && <ActionError isLarge={isTablet} message={error} />}
            {children}
            <Button
              ref={cancelButton}
              isLarge={isTablet}
              title={t('common.cancel')}
              variant={isCancelMain ? 'primary' : 'secondary'}
              onPress={onCancel}
            />
            <Button
              ref={confirmButton}
              isLarge={isTablet}
              title={confirmTitle}
              variant="danger"
              accessibilityHint={blocked}
              disabled={isBlocked}
              onPress={onConfirm}
              // Beyond the gap of the column, as the button that deletes the account in the profile.
              style={{ marginTop: theme.spacing.lg }}
            />
          </>
        )}
      </View>
    </BottomSheet>
  );
}
