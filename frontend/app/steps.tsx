import { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pedometer } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../src/api';
import { t } from '../src/i18n';
import { COLORS, RADIUS, SPACING } from '../src/theme';

export default function Steps() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [tracking, setTracking] = useState(false);
  const [liveSteps, setLiveSteps] = useState(0);
  const [pedAvail, setPedAvail] = useState<boolean | null>(null);
  const subRef = useRef<any>(null);
  const baselineRef = useRef<number>(0);
  const dateRef = useRef<string>('');

  const today = () => new Date().toISOString().slice(0, 10);

  const load = async () => {
    const [s, h] = await Promise.all([api.stepsStats(), api.stepsHistory(30)]);
    setStats(s); setHistory(h);
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    (async () => {
      const avail = await Pedometer.isAvailableAsync();
      setPedAvail(avail);
    })();
    return () => { if (subRef.current) subRef.current.remove(); };
  }, []);

  const startTracking = async () => {
    if (!pedAvail) {
      Alert.alert('', 'Pedometer not available on this device. You can enter steps manually.');
      return;
    }
    const { status } = await Pedometer.requestPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('', t('permission_steps'));
      return;
    }
    dateRef.current = today();
    // Try to get past 24h step count for baseline
    try {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date();
      const res = await Pedometer.getStepCountAsync(start, end);
      baselineRef.current = res.steps || 0;
      setLiveSteps(res.steps || 0);
      await api.logSteps(res.steps || 0);
      load();
    } catch {
      baselineRef.current = 0;
    }
    subRef.current = Pedometer.watchStepCount(result => {
      // result.steps = steps since subscription started; add to baseline
      const newDate = today();
      if (newDate !== dateRef.current) {
        // midnight reset
        dateRef.current = newDate;
        baselineRef.current = 0;
        setLiveSteps(result.steps);
      } else {
        setLiveSteps(baselineRef.current + result.steps);
      }
      const total = baselineRef.current + result.steps;
      api.logSteps(total).catch(() => {});
    });
    setTracking(true);
  };

  const addManualSteps = async (n: number) => {
    const newSteps = (stats?.today || 0) + n;
    try {
      await api.logSteps(newSteps);
      await load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  if (!stats) return <SafeAreaView style={styles.container}><Text style={{ color: '#fff', padding: 20 }}>...</Text></SafeAreaView>;

  const todaySteps = tracking ? liveSteps : stats.today;
  const goal = stats.goal;
  const pct = Math.min(100, (todaySteps / goal) * 100);
  // Weekly chart - last 7 days
  const weekDays: any[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const s = d.toISOString().slice(0, 10);
    const found = history.find(h => h.date === s);
    weekDays.push({ date: s, steps: found?.steps || 0, day: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][d.getDay()] });
  }
  const maxStep = Math.max(...weekDays.map(d => d.steps), 1);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="back-btn" onPress={() => router.back()}><Ionicons name="chevron-back" size={28} color="#fff" /></TouchableOpacity>
        <Text style={styles.title}>{t('step_counter')}</Text>
        <View style={{ width: 28 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.bigCard}>
          <Ionicons name="footsteps" size={56} color={COLORS.primary} />
          <Text testID="steps-today-value" style={styles.bigNum}>{todaySteps.toLocaleString()}</Text>
          <Text style={styles.bigLabel}>{t('steps')} • {t('today')}</Text>
          <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
          <Text style={styles.goal}>{goal.toLocaleString()} {t('daily_goal')} ({Math.round(pct)}%)</Text>
        </View>

        {!tracking ? (
          <TouchableOpacity testID="start-tracking-btn" style={styles.cta} onPress={startTracking}>
            <Ionicons name="play" size={20} color="#fff" />
            <Text style={styles.ctaText}>{t('enable_steps')}</Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.cta, { backgroundColor: COLORS.success }]}>
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.ctaText}>Tracking active</Text>
          </View>
        )}

        <View style={styles.manualRow}>
          <TouchableOpacity testID="add-100-btn" style={styles.addBtn} onPress={() => addManualSteps(100)}><Text style={styles.addText}>+100</Text></TouchableOpacity>
          <TouchableOpacity testID="add-500-btn" style={styles.addBtn} onPress={() => addManualSteps(500)}><Text style={styles.addText}>+500</Text></TouchableOpacity>
          <TouchableOpacity testID="add-1000-btn" style={styles.addBtn} onPress={() => addManualSteps(1000)}><Text style={styles.addText}>+1000</Text></TouchableOpacity>
        </View>

        <Text style={styles.section}>{t('weekly')}</Text>
        <View style={styles.chartCard}>
          <View style={styles.bars}>
            {weekDays.map((d, i) => (
              <View key={i} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View style={[styles.bar, { height: `${(d.steps / maxStep) * 100}%` }]} />
                </View>
                <Text style={styles.barLabel}>{d.day}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.weekTotal}>Total: {stats.week_total.toLocaleString()} {t('steps')}</Text>
        </View>

        <Text style={styles.section}>{t('monthly')}</Text>
        <View style={styles.summaryRow}>
          <View style={styles.sumBox}>
            <Text style={styles.sumVal}>{stats.month_total.toLocaleString()}</Text>
            <Text style={styles.sumLbl}>{t('steps')}</Text>
          </View>
          <View style={styles.sumBox}>
            <Text style={styles.sumVal}>{Math.round(stats.month_total / 30).toLocaleString()}</Text>
            <Text style={styles.sumLbl}>avg/day</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  content: { padding: SPACING.md, gap: SPACING.md, paddingBottom: 40 },
  bigCard: { backgroundColor: COLORS.surface, padding: SPACING.lg, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.borderActive, alignItems: 'center' },
  bigNum: { color: COLORS.text, fontSize: 56, fontWeight: '700', marginTop: SPACING.sm },
  bigLabel: { color: COLORS.textSecondary, fontSize: 12, textTransform: 'uppercase', letterSpacing: 2 },
  track: { width: '100%', height: 10, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 5, overflow: 'hidden', marginTop: SPACING.md },
  fill: { height: '100%', backgroundColor: COLORS.primary, borderRadius: 5 },
  goal: { color: COLORS.textSecondary, fontSize: 12, marginTop: 6 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, padding: SPACING.md, borderRadius: RADIUS.md },
  ctaText: { color: '#fff', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  manualRow: { flexDirection: 'row', gap: SPACING.sm },
  addBtn: { flex: 1, backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  addText: { color: COLORS.primary, fontWeight: '700' },
  section: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: SPACING.sm, textTransform: 'uppercase', letterSpacing: 1 },
  chartCard: { backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border },
  bars: { flexDirection: 'row', height: 120, alignItems: 'flex-end', justifyContent: 'space-between' },
  barCol: { flex: 1, alignItems: 'center', height: '100%' },
  barTrack: { width: 20, flex: 1, justifyContent: 'flex-end' },
  bar: { width: '100%', backgroundColor: COLORS.primary, borderRadius: 4, minHeight: 4 },
  barLabel: { color: COLORS.textSecondary, fontSize: 10, marginTop: 4 },
  weekTotal: { color: COLORS.text, fontSize: 13, fontWeight: '600', marginTop: SPACING.sm, textAlign: 'center' },
  summaryRow: { flexDirection: 'row', gap: SPACING.sm },
  sumBox: { flex: 1, backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  sumVal: { color: COLORS.text, fontSize: 20, fontWeight: '700' },
  sumLbl: { color: COLORS.textSecondary, fontSize: 11 },
});
