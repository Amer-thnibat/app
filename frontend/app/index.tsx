import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { getToken, api } from '../src/api';
import { initLang } from '../src/i18n';
import { COLORS } from '../src/theme';

export default function Index() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      await initLang();
      const token = await getToken();
      if (!token) {
        router.replace('/login');
        return;
      }
      try {
        const me = await api.me();
        if (me.onboarded) router.replace('/(tabs)');
        else router.replace('/onboarding');
      } catch {
        router.replace('/login');
      } finally {
        setReady(true);
      }
    })();
  }, []);

  return (
    <View style={styles.container}>
      <ActivityIndicator color={COLORS.primary} size="large" />
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center' },
});
