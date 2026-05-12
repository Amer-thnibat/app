import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../src/api';
import { t } from '../src/i18n';
import { COLORS, RADIUS, SPACING } from '../src/theme';

export default function Onboarding() {
  const router = useRouter();
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced' | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!gender || !level) {
      Alert.alert('', 'Please select gender and level');
      return;
    }
    setLoading(true);
    try {
      await api.updateProfile({ gender, fitness_level: level });
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>{t('onboarding_title')}</Text>

        <Text style={styles.section}>{t('select_gender')}</Text>
        <View style={styles.row}>
          {(['male', 'female'] as const).map(g => (
            <TouchableOpacity key={g} testID={`gender-${g}-btn`}
              style={[styles.card, gender === g && styles.cardActive]} onPress={() => setGender(g)}>
              <Ionicons name={g === 'male' ? 'man' : 'woman'} size={48} color={gender === g ? COLORS.primary : COLORS.textSecondary} />
              <Text style={[styles.cardText, gender === g && { color: COLORS.text }]}>{t(g)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.section}>{t('select_level')}</Text>
        <View style={{ gap: SPACING.sm }}>
          {(['beginner', 'intermediate', 'advanced'] as const).map(l => (
            <TouchableOpacity key={l} testID={`level-${l}-btn`}
              style={[styles.levelRow, level === l && styles.cardActive]} onPress={() => setLevel(l)}>
              <View style={[styles.dot, level === l && { backgroundColor: COLORS.primary }]} />
              <Text style={[styles.levelText, level === l && { color: COLORS.text }]}>{t(l)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity testID="onboarding-continue-btn" style={[styles.btn, (!gender || !level) && { opacity: 0.5 }]} onPress={submit} disabled={loading}>
          <Text style={styles.btnText}>{loading ? '...' : t('continue')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { flex: 1, padding: SPACING.lg, justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: COLORS.text, textAlign: 'center', marginBottom: SPACING.xl },
  section: { color: COLORS.textSecondary, fontSize: 14, marginBottom: SPACING.md, marginTop: SPACING.lg, textTransform: 'uppercase', letterSpacing: 1 },
  row: { flexDirection: 'row', gap: SPACING.md },
  card: { flex: 1, padding: SPACING.lg, backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  cardActive: { borderColor: COLORS.primary, backgroundColor: 'rgba(0,122,255,0.1)' },
  cardText: { color: COLORS.textSecondary, marginTop: SPACING.sm, fontWeight: '600' },
  levelRow: { flexDirection: 'row', padding: SPACING.md, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', gap: SPACING.md },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: COLORS.textSecondary },
  levelText: { color: COLORS.textSecondary, fontSize: 16, fontWeight: '500' },
  btn: { backgroundColor: COLORS.primary, padding: SPACING.md, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.xl },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16, letterSpacing: 1, textTransform: 'uppercase' },
});
