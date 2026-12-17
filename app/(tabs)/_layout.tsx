import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../src/components/Icon';
import { colors, font } from '../../src/theme/tokens';
import { useProfile } from '../../src/hooks/useProfile';
const tabs: { name: string; title: string; icon: IconName }[] = [
  { name: 'today', title: 'Today', icon: 'today' },
  { name: 'duel', title: 'Duel', icon: 'duel' },
  { name: 'history', title: 'History', icon: 'history' },
  { name: 'dares', title: 'Dares', icon: 'dares' },
  { name: 'settings', title: 'Settings', icon: 'settings' },
];
export default function TabLayout() {
  const partnerEnabled = useProfile().data?.partner_space_enabled ?? false;
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          // Expo Router's tab bar uses a fixed 49dp base; our larger icon and
          // label need a larger base while retaining the device's real inset.
          height: 72 + bottom,
          paddingTop: 8,
          paddingBottom: bottom,
        },
        tabBarItemStyle: { minHeight: 56 },
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12, marginBottom: 0 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            href: tab.name === 'duel' && !partnerEnabled ? null : undefined,
            tabBarIcon: ({ focused }) => (
              <View
                style={{
                  width: 46,
                  height: 34,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: focused ? colors.primary : 'transparent',
                }}
              >
                <Icon name={tab.icon} color={focused ? colors.ink : colors.textMuted} size={21} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
