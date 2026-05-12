import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { t, getLang } from '../../src/i18n';
import { COLORS, RADIUS, SPACING } from '../../src/theme';

export default function Challenges() {
  const [items, setItems] = useState<any[]>([]);
  const load = async () => setItems(await api.dailyChallenges());
  useFocusEffect(useCallback(() => { load(); }, []));

  const claim = async (id: string) => {
    try {
      const res = await api.completeChallenge(id);
      if (res.already_claimed) Alert.alert('', 'Already claimed');
      else Alert.alert(t('great_job'), `+${res.xp_earned} XP`);
      load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const lang = getLang();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('daily_challenges')}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {items.map(c => {
          const pct = Math.min(100, (c.progress / c.target) * 100);
          const ready = pct >= 100 && !c.completed;
          return (
            <View key={c.id} testID={`challenge-${c.type}-card`} style={styles.card}>
              <View style={styles.cardHead}>
                <View style={styles.iconWrap}>
                  <Ionicons name={c.type === 'steps' ? 'footsteps' : c.type === 'workout' ? 'barbell' : 'flame'} size={24} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{lang === 'ar' ? c.title_ar : c.title_en}</Text>
                  <Text style={styles.xp}>+{c.xp} XP</Text>
                </View>
                {c.completed && <Ionicons name="checkmark-circle" size={28} color={COLORS.success} />}
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${pct}%`, backgroundColor: c.completed ? COLORS.success : COLORS.primary }]} />
              </View>
              <Text style={styles.prog}>{c.progress} / {c.target}</Text>
              {ready && (
                <TouchableOpacity testID={`claim-${c.type}-btn`} style={styles.claimBtn} onPress={() => claim(c.id)}>
                  <Text style={styles.claimText}>{t('claim_reward')}</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: { padding: SPACING.md },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  list: { padding: SPACING.md, gap: SPACING.md, paddingBottom: 80 },
  card: { backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, marginBottom: SPACING.md },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginBottom: SPACING.sm },
  iconWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,122,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  xp: { color: COLORS.warning, fontSize: 12, fontWeight: '600', marginTop: 2 },
  track: { height: 8, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  prog: { color: COLORS.textSecondary, fontSize: 12, marginTop: 4 },
  claimBtn: { backgroundColor: COLORS.success, padding: 10, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  claimText: { color: '#fff', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
});
