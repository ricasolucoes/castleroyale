import { useRef, useState } from 'react';
import { KeyboardAvoidingView, View, type ScrollView, type TextInput } from 'react-native';

import { AllianceRoster } from '@/features/alliance/components/AllianceRoster';
import { CreateAllianceForm } from '@/features/alliance/components/CreateAllianceForm';
import { useAllianceQuery } from '@/features/alliance/api/useAllianceQuery';
import { TabQueryScreen } from '@/shared/components/TabQueryScreen';
import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export default function AllianceScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const query = useAllianceQuery();
  const frame = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const tagInput = useRef<TextInput>(null);
  const [top, setTop] = useState(0);

  // The button is the last thing in the column. While the tag is being typed the
  // column stays at its end, so the keyboard leaves both in view.
  const showAction = () => scroll.current?.scrollToEnd();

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
          staleMessage={t('alliance.stale')}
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
                <Text color={theme.color.text.secondary}>
                  {t(can_create ? 'alliance.none' : 'alliance.cannot_create')}
                </Text>
                {can_create && <CreateAllianceForm tagInput={tagInput} onTagFocus={showAction} />}
              </>
            )
          }
        </TabQueryScreen>
      </KeyboardAvoidingView>
    </View>
  );
}
