import { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { api } from '../../src/api';
import { t, isRTL, getLang } from '../../src/i18n';
import { COLORS, RADIUS, SPACING } from '../../src/theme';

async function scheduleDailyNotification() {
  if (Platform.OS === 'web') return;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      if (req.status !== 'granted') return;
    }
    // Avoid duplicate scheduling
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    if (scheduled.some(s => s.identifier === 'morning-motivation')) return;
    await Notifications.scheduleNotificationAsync({
      identifier: 'morning-motivation',
      content: {
        title: getLang() === 'ar' ? '🔥 يوم جديد، تحدٍّ جديد' : '🔥 New day, new challenge',
        body: getLang() === 'ar' ? 'حان وقت التمرين! ابدأ يومك بقوة.' : "Time to move! Start your day strong.",
        sound: true,
      },
      trigger: { hour: 8, minute: 0, repeats: true } as any,
    });
  } catch {}
}

export default function Home() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [quote, setQuote] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [s, u, q] = await Promise.all([api.todayStats(), api.me(), api.motivation()]);
      setStats(s);
      setUser(u);
      setQuote(q);
    } catch {}
  };

  useFocusEffect(useCallback(() => { load(); scheduleDailyNotification(); }, []));

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  if (!stats || !user) return <SafeAreaView style={styles.container}><Text style={styles.loading}>...</Text></SafeAreaView>;

  const stepPct = Math.min(100, (stats.steps / stats.step_goal) * 100);
  const lvl = stats.level_info;
  const lvlPct = lvl.progress * 100;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}>
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{t('welcome')},</Text>
            <Text testID="user-name" style={styles.name}>{user.name}</Text>
          </View>
          <View testID="streak-badge" style={styles.streakBadge}>
            <Ionicons name="flame" size={18} color={COLORS.accent} />
            <Text style={styles.streakText}>{user.streak || 0}</Text>
          </View>
        </View>

        {/* Daily motivational quote */}
        {quote && (
          <View testID="motivation-card" style={styles.quoteCard}>
            <Ionicons name="sparkles" size={16} color={COLORS.warning} />
            <Text style={styles.quoteText}>{getLang() === 'ar' ? quote.ar : quote.en}</Text>
          </View>
        )}

        {/* Level card */}
        <View testID="level-card" style={styles.levelCard}>
          <View style={styles.levelHeader}>
            <View>
              <Text style={styles.levelTier}>{t(lvl.tier)}</Text>
              <Text style={styles.levelNum}>{t('level')} {lvl.level}</Text>
            </View>
            <View style={styles.xpBadge}>
              <Text style={styles.xpText}>{lvl.xp} {t('xp')}</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View testID="level-progress-bar" style={[styles.progressFill, { width: `${lvlPct}%` }]} />
          </View>
          <Text style={styles.xpHint}>{lvl.next_xp - lvl.xp} XP → {t('level')} {lvl.level + 1}</Text>
        </View>

        {/* Today metrics */}
        <Text style={styles.sectionTitle}>{t('today')}</Text>
        <TouchableOpacity testID="steps-card" style={styles.bigStat} onPress={() => router.push('/steps')}>
          <View style={styles.stepRing}>
            <Ionicons name="footsteps" size={32} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1, marginHorizontal: SPACING.md }}>
            <Text style={styles.statLabel}>{t('steps')}</Text>
            <Text style={styles.statValue}>{stats.steps.toLocaleString()}</Text>
            <View style={styles.progressTrackSm}>
              <View style={[styles.progressFill, { width: `${stepPct}%` }]} />
            </View>
            <Text style={styles.goalText}>{stats.step_goal.toLocaleString()} {t('daily_goal')}</Text>
          </View>
          <Ionicons name={isRTL() ? 'chevron-back' : 'chevron-forward'} size={20} color={COLORS.textSecondary} />
        </TouchableOpacity>

        <View style={styles.statsRow}>
          <View testID="calories-card" style={styles.smallStat}>
            <Ionicons name="flame" size={24} color={COLORS.accent} />
            <Text style={styles.smallVal}>{stats.calories}</Text>
            <Text style={styles.smallLabel}>{t('calories')}</Text>
          </View>
          <View testID="active-min-card" style={styles.smallStat}>
            <Ionicons name="time" size={24} color={COLORS.warning} />
            <Text style={styles.smallVal}>{stats.active_minutes}</Text>
            <Text style={styles.smallLabel}>{t('active_min')}</Text>
          </View>
          <View testID="workouts-card" style={styles.smallStat}>
            <Ionicons name="barbell" size={24} color={COLORS.success} />
            <Text style={styles.smallVal}>{stats.workouts_completed}</Text>
            <Text style={styles.smallLabel}>{t('workouts')}</Text>
          </View>
        </View>

        <TouchableOpacity testID="goto-workouts-btn" style={styles.cta} onPress={() => router.push('/(tabs)/workouts')}>
          <Ionicons name="play-circle" size={24} color="#fff" />
          <Text style={styles.ctaText}>{t('start_workout')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.md, gap: SPACING.md },
  loading: { color: '#fff', padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { color: COLORS.textSecondary, fontSize: 14 },
  name: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  streakBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.surface, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border },
  streakText: { color: COLORS.text, fontWeight: '700' },
  quoteCard: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,214,10,0.08)', padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: 'rgba(255,214,10,0.25)' },
  quoteText: { color: COLORS.text, fontSize: 13, flex: 1, fontStyle: 'italic' },
  levelCard: { backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.borderActive },
  levelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
  levelTier: { color: COLORS.primary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 2 },
  levelNum: { color: COLORS.text, fontSize: 24, fontWeight: '700', marginTop: 4 },
  xpBadge: { backgroundColor: 'rgba(0,122,255,0.15)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full },
  xpText: { color: COLORS.primary, fontWeight: '700', fontSize: 12 },
  progressTrack: { height: 12, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 6, overflow: 'hidden', marginVertical: SPACING.sm },
  progressTrackSm: { height: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden', marginVertical: 4 },
  progressFill: { height: '100%', backgroundColor: COLORS.primary, borderRadius: 6 },
  xpHint: { color: COLORS.textSecondary, fontSize: 12 },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700', marginTop: SPACING.sm, textTransform: 'uppercase', letterSpacing: 1 },
  bigStat: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border },
  stepRing: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,122,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  statLabel: { color: COLORS.textSecondary, fontSize: 12, textTransform: 'uppercase' },
  statValue: { color: COLORS.text, fontSize: 28, fontWeight: '700' },
  goalText: { color: COLORS.textSecondary, fontSize: 11 },
  statsRow: { flexDirection: 'row', gap: SPACING.sm },
  smallStat: { flex: 1, backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', gap: 4 },
  smallVal: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  smallLabel: { color: COLORS.textSecondary, fontSize: 11 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, padding: SPACING.md, borderRadius: RADIUS.lg, gap: SPACING.sm, marginTop: SPACING.md },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 16, letterSpacing: 1, textTransform: 'uppercase' },
});
