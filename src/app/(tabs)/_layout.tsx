import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';
import { useLayout } from '../../lib/layout';
import { useStore } from '../../lib/store';
import { useColors } from '../../lib/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
/** Outline icon, filled in when its tab is selected. */
const icon = (name: IconName, filled: IconName) =>
  function TabIcon({ color, size, focused }: { color: import('react-native').ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? filled : name} size={size} color={color as string} />;
  };

export default function TabLayout() {
  const c = useColors();
  const { tasks, accountId } = useStore();
  const { desktop } = useLayout();
  // Your own open tasks, not the whole team's.
  const open = tasks.filter((t) => !t.done && t.who === accountId).length;
  return (
    <Tabs
      // On desktop the sidebar replaces the tab bar.
      tabBar={desktop ? () => null : undefined}
      screenOptions={{
        ...(Platform.OS === 'web' && { animation: 'shift' }),
        tabBarActiveTintColor: c.acc,
        tabBarInactiveTintColor: c.mute,
        // Browsers have no home-indicator inset, so the default bar is too short for its labels there.
        tabBarStyle: { backgroundColor: c.panel, borderTopColor: c.line, ...(Platform.OS === 'web' && { height: 56 }) },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        // Each tab draws its own large title (see Screen), so the small navigation bar is hidden.
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      {/* Four tabs. The month calendar lives inside Schedule, and Profile opens from the avatar on every tab. */}
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="sessions" options={{ title: 'Schedule', tabBarIcon: icon('calendar-outline', 'calendar') }} />
      <Tabs.Screen name="songs" options={{ title: 'Songs', tabBarIcon: icon('musical-notes-outline', 'musical-notes') }} />
      <Tabs.Screen
        name="tasks"
        options={{
          title: 'Tasks',
          tabBarIcon: icon('checkbox-outline', 'checkbox'),
          tabBarBadge: open || undefined,
          tabBarBadgeStyle: { backgroundColor: c.acc },
        }}
      />
    </Tabs>
  );
}
