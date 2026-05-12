import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../../src/theme';
import { t } from '../../src/i18n';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: '#000', borderTopColor: COLORS.border, borderTopWidth: 1, height: 70, paddingBottom: 12, paddingTop: 8 },
      tabBarActiveTintColor: COLORS.primary,
      tabBarInactiveTintColor: COLORS.textSecondary,
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
    }}>
      <Tabs.Screen name="index" options={{ title: t('home'), tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color} size={size} /> }} />
      <Tabs.Screen name="workouts" options={{ title: t('workouts'), tabBarIcon: ({ color, size }) => <Ionicons name="barbell" color={color} size={size} /> }} />
      <Tabs.Screen name="nutrition" options={{ title: t('nutrition'), tabBarIcon: ({ color, size }) => <Ionicons name="nutrition" color={color} size={size} /> }} />
      <Tabs.Screen name="challenges" options={{ title: t('challenges'), tabBarIcon: ({ color, size }) => <Ionicons name="trophy" color={color} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: t('profile'), tabBarIcon: ({ color, size }) => <Ionicons name="person" color={color} size={size} /> }} />
    </Tabs>
  );
}
