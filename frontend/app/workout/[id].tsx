import { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Animated, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { t, getLang } from '../../src/i18n';
import { COLORS, RADIUS, SPACING } from '../../src/theme';

export default function WorkoutPlayer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [workout, setWorkout] = useState<any>(null);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'exercise' | 'rest' | 'done'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [startTime, setStartTime] = useState(0);
  const [exImage, setExImage] = useState<string | null>(null);
  const pulse = useRef(new Animated.Value(1)).current;
  const lang = getLang();

  useEffect(() => {
    if (!id) return;
    api.workout(id as string).then(setWorkout);
  }, [id]);

  // Lazy fetch AI image for current exercise
  useEffect(() => {
    if (phase !== 'exercise' || !workout) return;
    const exId = workout.exercises_detail[idx]?.id;
    if (!exId) return;
    setExImage(null);
    api.exerciseImage(exId)
      .then(r => setExImage(`data:image/png;base64,${r.image_base64}`))
      .catch(() => setExImage(null));
  }, [phase, idx, workout]);

  useEffect(() => {
    if (phase !== 'exercise' && phase !== 'rest') return;
    if (seconds <= 0) {
      // next phase
      if (phase === 'exercise') {
        if (idx < workout.exercises_detail.length - 1) {
          setPhase('rest'); setSeconds(15);
        } else {
          finish();
        }
      } else {
        setIdx(i => i + 1);
        setPhase('exercise');
        setSeconds(workout.exercises_detail[idx + 1]?.duration || 30);
      }
      return;
    }
    const tid = setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => clearTimeout(tid);
  }, [seconds, phase]);

  useEffect(() => {
    if (phase === 'exercise') {
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1.1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])).start();
    } else {
      pulse.setValue(1);
    }
  }, [phase]);

  const start = () => {
    setStartTime(Date.now());
    setIdx(0);
    setPhase('exercise');
    setSeconds(workout.exercises_detail[0].duration);
  };

  const skip = () => setSeconds(0);

  const finish = async () => {
    const dur = Math.floor((Date.now() - startTime) / 1000);
    try {
      const res = await api.completeWorkout(workout.id, dur, workout.calories_est);
      setPhase('done');
      setTimeout(() => {
        Alert.alert(t('great_job'), `+${res.xp_earned} XP\n${t('level')} ${res.level_info.level}`, [
          { text: 'OK', onPress: () => router.back() }
        ]);
      }, 300);
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  if (!workout) return <SafeAreaView style={styles.container}><Text style={{ color: '#fff', padding: 20 }}>...</Text></SafeAreaView>;
  const ex = workout.exercises_detail[idx];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity testID="close-workout-btn" onPress={() => router.back()}><Ionicons name="close" size={28} color="#fff" /></TouchableOpacity>
        <Text style={styles.title}>{lang === 'ar' ? workout.name_ar : workout.name_en}</Text>
        <View style={{ width: 28 }} />
      </View>

      {phase === 'idle' && (
        <View style={styles.center}>
          <Text style={styles.bigIcon}>💪</Text>
          <Text style={styles.exerciseList}>{workout.exercises_detail.length} exercises • {workout.duration_min} {t('min')}</Text>
          {workout.exercises_detail.map((e: any, i: number) => (
            <Text key={i} style={styles.exItem}>{e.icon} {lang === 'ar' ? e.name_ar : e.name_en}</Text>
          ))}
          <TouchableOpacity testID="start-workout-btn" style={styles.startBtn} onPress={start}>
            <Ionicons name="play" size={24} color="#fff" />
            <Text style={styles.startText}>{t('start_workout')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {(phase === 'exercise' || phase === 'rest') && (
        <View style={styles.center}>
          <Text style={styles.phaseLabel}>{phase === 'rest' ? t('rest') : `${idx + 1} / ${workout.exercises_detail.length}`}</Text>
          <Animated.View style={[styles.exCircle, { transform: [{ scale: pulse }], borderColor: phase === 'rest' ? COLORS.warning : COLORS.primary }]}>
            {phase === 'exercise' && exImage ? (
              <Image source={{ uri: exImage }} style={styles.exImg} resizeMode="cover" />
            ) : (
              <Text style={styles.exEmoji}>{phase === 'rest' ? '😌' : ex.icon}</Text>
            )}
          </Animated.View>
          <Text style={styles.exName}>{phase === 'rest' ? t('rest') : (lang === 'ar' ? ex.name_ar : ex.name_en)}</Text>
          {phase === 'exercise' && <Text style={styles.exInstr}>{lang === 'ar' ? ex.instructions_ar : ex.instructions_en}</Text>}
          <Text testID="timer" style={styles.timer}>{seconds}s</Text>
          <TouchableOpacity testID="skip-btn" style={styles.skipBtn} onPress={skip}>
            <Text style={styles.skipText}>{t('next')}</Text>
            <Ionicons name="arrow-forward" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      )}

      {phase === 'done' && <View style={styles.center}><Text style={styles.bigIcon}>🏆</Text><Text style={styles.exName}>{t('great_job')}</Text></View>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { color: '#fff', fontSize: 18, fontWeight: '700', flex: 1, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.lg, gap: SPACING.md },
  bigIcon: { fontSize: 80 },
  exerciseList: { color: COLORS.textSecondary, fontSize: 14 },
  exItem: { color: COLORS.text, fontSize: 16 },
  startBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.primary, paddingVertical: 14, paddingHorizontal: 32, borderRadius: RADIUS.full, marginTop: SPACING.lg },
  startText: { color: '#fff', fontWeight: '700', fontSize: 16, letterSpacing: 1, textTransform: 'uppercase' },
  phaseLabel: { color: COLORS.primary, fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 2 },
  exCircle: { width: 200, height: 200, borderRadius: 100, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 3, overflow: 'hidden' },
  exImg: { width: '100%', height: '100%' },
  exEmoji: { fontSize: 80 },
  exName: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  exInstr: { color: COLORS.textSecondary, textAlign: 'center', fontSize: 14, paddingHorizontal: SPACING.lg },
  timer: { color: COLORS.text, fontSize: 64, fontWeight: '700' },
  skipBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.surface, paddingVertical: 12, paddingHorizontal: 28, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border },
  skipText: { color: '#fff', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
});
