import type { ReactNode } from 'react';
import { Tabs, useIsFocused } from 'expo-router';
import { BottomTabBar } from 'expo-router/js-tabs';
import { Platform, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ResourceBar } from '@/features/economy/components/ResourceBar';
import { BehindSheet } from '@/shared/components/BehindSheet';
import { ScreenFocusContext } from '@/shared/utils/screenFocus';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

/** In the browser a tab behind the one in front is only covered: Tab would still go through it. */
function TabScreen({ children }: { children: ReactNode }) {
  const isInFront = useIsFocused();

  return (
    <ScreenFocusContext value={isInFront}>
      <View style={{ flex: 1 }} {...(!isInFront && { inert: true })}>
        {children}
      </View>
    </ScreenFocusContext>
  );
}

export default function TabLayout() {
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const isTablet = useIsTablet();

  // The navigator's own height is a fixed 49 + inset. Its icon and padding leave
  // 10 for the label, which is shorter than one line, so descenders were cut.
  // Reserve a touch target for the icon plus one whole label line, on top of the
  // inset. The navigator does not scale tab labels with the system font on iOS.
  const label = theme.typography[isTablet ? 'body' : 'caption'];
  const labelLine = label.lineHeight * (Platform.OS === 'ios' ? 1 : Math.max(1, fontScale));

  return (
    <View style={{ flex: 1 }}>
      <BehindSheet>
        <ResourceBar />
      </BehindSheet>
      <Tabs
        screenLayout={({ children }) => <TabScreen>{children}</TabScreen>}
        tabBar={(props) => (
          <BehindSheet>
            <BottomTabBar {...props} />
          </BehindSheet>
        )}
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: theme.color.surface.raised,
            borderTopColor: theme.color.border.subtle,
            height: theme.minTouchTarget + labelLine + insets.bottom,
          },
          tabBarItemStyle: { paddingTop: theme.spacing.xs },
          tabBarLabelStyle: { fontSize: label.size, lineHeight: label.lineHeight },
          tabBarActiveTintColor: theme.color.accent.bronze,
          tabBarInactiveTintColor: theme.color.text.secondary,
        }}
      >
        <Tabs.Screen
          name="city"
          options={{
            title: t('navigation.tabs.city'),
            tabBarIcon: ({ color, size, focused }) => (
              <MaterialCommunityIcons
                name={focused ? 'home-city' : 'home-city-outline'}
                size={size}
                color={color}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="world"
          options={{
            title: t('navigation.tabs.world'),
            tabBarIcon: ({ color, size, focused }) => (
              <MaterialCommunityIcons
                name={focused ? 'earth' : 'earth-arrow-right'}
                size={size}
                color={color}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="military"
          options={{
            title: t('navigation.tabs.military'),
            tabBarIcon: ({ color, size, focused }) => (
              <MaterialCommunityIcons
                name={focused ? 'shield-sword' : 'shield-outline'}
                size={size}
                color={color}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="alliance"
          options={{
            title: t('navigation.tabs.alliance'),
            tabBarIcon: ({ color, size, focused }) => (
              <MaterialCommunityIcons
                name={focused ? 'account-group' : 'account-group-outline'}
                size={size}
                color={color}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: t('navigation.tabs.profile'),
            tabBarIcon: ({ color, size, focused }) => (
              <MaterialCommunityIcons
                name={focused ? 'account-circle' : 'account-circle-outline'}
                size={size}
                color={color}
              />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}
