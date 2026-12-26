import { useRef, useState } from 'react';
import { KeyboardAvoidingView, View, type ScrollView, type TextInput } from 'react-native';

import { AllianceRoster } from '@/features/alliance/components/AllianceRoster';
import { CreateAllianceForm } from '@/features/alliance/components/CreateAllianceForm';
import { useAllianceQuery } from '@/features/alliance/api/useAllianceQuery';
import { EMBASSY_ART } from '@/shared/components/buildingArt';
import { FittedArt } from '@/shared/components/FittedArt';
import { TabQueryScreen } from '@/shared/components/TabQueryScreen';
import { Text } from '@/shared/components/Text';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useReduceMotion } from '@/shared/utils/useReduceMotion';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export default function AllianceScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const query = useAllianceQuery();
  const isTablet = useIsTablet();
  const reduceMotion = useReduceMotion();
  const frame = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const tagInput = useRef<TextInput>(null);
  const [top, setTop] = useState(0);

  // The button is the last thing in the column. While the tag is being typed the
  // column stays at its end, so the keyboard leaves both in view.
  const showAction = () => scroll.current?.scrollToEnd({ animated: reduceMotion === false });

  return (
    <View
      ref={frame}
      // The keyboard is reported in window coordinates and this screen starts
      // below the resource bar, whose height only the running app knows.
      onLayout={() => frame.current?.measureInWindow((_x, y) => setTop(y))}
      style={{ flex: 1 }}
    >
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={top} style={{ flex: 1 }}>
        <TabQueryScreen
          query={query}
          title={t('alliance.title')}
          loadingMessage={t('alliance.loading')}
          art={EMBASSY_ART}
          staleMessage={t('alliance.stale')}
          fillsWidth={isTablet}
          scrollRef={scroll}
          onScrollLayout={() => {
            if (tagInput.current?.isFocused()) showAction();
          }}
        >
          {({ alliance, members, player, can_create }) =>
            alliance ? (
              <AllianceRoster alliance={alliance} members={members} playerId={player.id} />
            ) : (
              <>
                <Text
                  variant={isTablet ? 'heading' : 'body'}
                  color={theme.color.text.secondary}
                  style={{
                    fontWeight: theme.typography.body.weight,
                    // The form fills a tablet; a paragraph keeps a reading width.
                    maxWidth: theme.spacing['3xl'] * 12,
                  }}
                >
                  {t(can_create ? 'alliance.none' : 'alliance.cannot_create')}
                </Text>
                <FittedArt testID="alliance-art" art={EMBASSY_ART} isCompact={!isTablet} />
                {can_create && <CreateAllianceForm tagInput={tagInput} onTagFocus={showAction} />}
              </>
            )
          }
        </TabQueryScreen>
      </KeyboardAvoidingView>
    </View>
  );
}
