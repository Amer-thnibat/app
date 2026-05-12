import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { t, getLang } from '../../src/i18n';
import { COLORS, RADIUS, SPACING } from '../../src/theme';

const LEVELS = ['all', 'beginner', 'intermediate', 'advanced'] as const;
const IMG = {
  male: 'https://images.unsplash.com/photo-1549505415-e16dbd446231?w=400&q=80',
  female: 'https://images.unsplash.com/photo-1595078475328-1ab05d0a6a0e?w=400&q=80',
};

export default function Workouts() {
  const router = useRouter();
  const [workouts, setWorkouts] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);
  const [level, setLevel] = useState<typeof LEVELS[number]>('all');

  const load = async () => {
    const u = await api.me();
    setUser(u);
    const res = await api.workouts(u.gender || undefined, level === 'all' ? undefined : level);
    setWorkouts(res);
  };

  useFocusEffect(useCallback(() => { load(); }, [level]));

  const lang = getLang();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('workouts')}</Text>
        <Text style={styles.sub}>{user?.gender ? t(user.gender) : ''} • {user?.fitness_level ? t(user.fitness_level) : ''}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {LEVELS.map(l => (
          <TouchableOpacity key={l} testID={`filter-${l}-btn`} style={[styles.chip, level === l && styles.chipActive]} onPress={() => setLevel(l)}>
            <Text style={[styles.chipText, level === l && { color: '#fff' }]}>{t(l)}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <ScrollView contentContainerStyle={styles.list}>
        {workouts.map(w => (
          <TouchableOpacity key={w.id} testID={`workout-${w.id}-card`} style={styles.card} onPress={() => router.push(`/workout/${w.id}`)}>
            <Image source={{ uri: w.target_gender === 'female' ? IMG.female : IMG.male }} style={styles.cardImg} />
            <View style={styles.cardOverlay} />
            <View style={styles.cardContent}>
              <View style={styles.levelTag}><Text style={styles.levelTagText}>{t(w.level)}</Text></View>
              <Text style={styles.cardTitle}>{lang === 'ar' ? w.name_ar : w.name_en}</Text>
              <View style={styles.metaRow}>
                <View style={styles.meta}><Ionicons name="time-outline" size={14} color="#fff" /><Text style={styles.metaText}>{w.duration_min} {t('min')}</Text></View>
                <View style={styles.meta}><Ionicons name="flame" size={14} color={COLORS.accent} /><Text style={styles.metaText}>{w.calories_est} {t('cal')}</Text></View>
                <View style={styles.meta}><Ionicons name="flash" size={14} color={COLORS.warning} /><Text style={styles.metaText}>+{w.xp_reward} XP</Text></View>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: { padding: SPACING.md, paddingBottom: SPACING.sm },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  sub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 4 },
  filterRow: { paddingHorizontal: SPACING.md, gap: SPACING.sm, paddingBottom: SPACING.md },
  chip: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: COLORS.surface, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.textSecondary, fontWeight: '600', fontSize: 12, textTransform: 'uppercase' },
  list: { padding: SPACING.md, gap: SPACING.md, paddingBottom: 80 },
  card: { height: 180, borderRadius: RADIUS.lg, overflow: 'hidden', marginBottom: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  cardImg: { position: 'absolute', width: '100%', height: '100%' },
  cardOverlay: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', width: '100%', height: '100%' },
  cardContent: { padding: SPACING.md, justifyContent: 'flex-end', height: '100%' },
  levelTag: { alignSelf: 'flex-start', backgroundColor: COLORS.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full, marginBottom: 6 },
  levelTagText: { color: '#fff', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  cardTitle: { color: '#fff', fontSize: 22, fontWeight: '700' },
  metaRow: { flexDirection: 'row', gap: 12, marginTop: 6, flexWrap: 'wrap' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: '#fff', fontSize: 12 },
});
