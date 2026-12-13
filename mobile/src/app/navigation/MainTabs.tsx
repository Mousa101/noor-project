import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { elevation, radii, spacing } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from '../../shared/ui/AppText';
import { Icon } from '../../shared/ui/Icon';
import { IconName } from '../../shared/ui/iconCodepoints';
import { HomeTab, QuranTab, ShortsTab, AdhkarTab, ProfileTab } from './tabScreens';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const TRANSPARENT = 'transparent';

/** Canonical tab order and icons (DESIGN.md §Components 1, screen 01; decision D-21). Mirrored by RTL layout. */
const tabIcons: Record<keyof MainTabParamList, IconName> = {
  Home: 'mosque',
  Quran: 'menu_book',
  Shorts: 'play_circle',
  Adhkar: 'counter_3',
  Profile: 'account_circle',
};

const tabLabelKeys: Record<keyof MainTabParamList, string> = {
  Home: 'tabs.home',
  Quran: 'tabs.quran',
  Shorts: 'tabs.shorts',
  Adhkar: 'tabs.adhkar',
  Profile: 'tabs.profile',
};

const renderTabBar = (props: BottomTabBarProps) => <NoorTabBar {...props} />;

export function MainTabs() {
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }} tabBar={renderTabBar}>
      <Tab.Screen name="Home" component={HomeTab} />
      <Tab.Screen name="Quran" component={QuranTab} />
      <Tab.Screen name="Shorts" component={ShortsTab} />
      <Tab.Screen name="Adhkar" component={AdhkarTab} />
      <Tab.Screen name="Profile" component={ProfileTab} />
    </Tab.Navigator>
  );
}

/** Frosted bar with a 1 dp top border; the active item is emerald and filled, with a gold dot beneath it. */
function NoorTabBar({ state, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        elevation.floating,
        { backgroundColor: colors.tabBar, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, spacing.sm) },
      ]}>
      {state.routes.map((route, index) => {
        const name = route.name as keyof MainTabParamList;
        const focused = state.index === index;
        const color = focused ? colors.primaryAction : colors.tabInactive;
        const label = t(tabLabelKeys[name]);
        const dotColor = focused ? colors.gold : TRANSPARENT;

        return (
          <Pressable
            key={route.key}
            testID={`tab-${name}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (event.defaultPrevented) {
                return;
              }
              if (!focused) {
                navigation.navigate(route.name);
              }
              if (name === 'Shorts') {
                // One touch to the videos (ADR-043): the feed (17) opens over the library (20), which Back returns to.
                navigation.navigate('ShortsFeed');
              }
            }}
            style={styles.item}>
            <Icon name={tabIcons[name]} size={24} color={color} filled={focused} />
            <AppText variant="labelMd" color={color}>
              {label}
            </AppText>
            <View style={[styles.dot, { backgroundColor: dotColor }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: spacing.sm },
  item: { flex: 1, alignItems: 'center', gap: 2 },
  dot: { width: 4, height: 4, borderRadius: radii.full, marginTop: 2 },
});
