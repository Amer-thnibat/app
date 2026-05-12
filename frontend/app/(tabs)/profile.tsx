import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, clearToken } from '../../src/api';
import { t, setLang, getLang } from '../../src/i18n';
import { COLORS, RADIUS, SPACING } from '../../src/theme';

export default function Profile() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [achievements, setAchievements] = useState<any[]>([]);
  const [lang, setLangState] = useState(getLang());

  const load = async () => {
    const [u, ach] = await Promise.all([api.me(), api.achievements()]);
    setUser(u);
    setAchievements(ach);
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const toggleLang = async () => {
    const next = lang === 'en' ? 'ar' : 'en';
    await setLang(next);
    setLangState(next);
    await api.updateProfile({ language: next });
  };

  const logout = async () => {
    Alert.alert(t('logout'), '', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'OK', onPress: async () => { await clearToken(); router.replace('/login'); } }
    ]);
  };

  if (!user) return <SafeAreaView style={styles.container}><Text style={{ color: '#fff', padding: 20 }}>...</Text></SafeAreaView>;
  const lvl = user.level_info;
  const earned = achievements.filter(a => a.earned).length;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View testID="profile-header" style={styles.profileHead}>
          <View style={styles.avatar}>
            <Ionicons name={user.gender === 'female' ? 'woman' : 'person'} size={48} color={COLORS.primary} />
          </View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.email}>{user.email}</Text>
          <View style={styles.tierBadge}>
            <Text style={styles.tierText}>{t(lvl.tier).toUpperCase()} • {t('level')} {lvl.level}</Text>
          </View>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statBox}><Text style={styles.statVal}>{lvl.xp}</Text><Text style={styles.statLbl}>{t('xp')}</Text></View>
          <View style={styles.statBox}><Text style={styles.statVal}>{user.streak || 0}</Text><Text style={styles.statLbl}>{t('streak')}</Text></View>
          <View style={styles.statBox}><Text style={styles.statVal}>{earned}/{achievements.length}</Text><Text style={styles.statLbl}>{t('achievements')}</Text></View>
        </View>

        <Text style={styles.section}>{t('achievements')}</Text>
        <View style={styles.achGrid}>
          {achievements.map(a => (
            <View key={a.id} testID={`ach-${a.id}`} style={[styles.achCard, !a.earned && styles.achLocked]}>
              <Ionicons name={a.earned ? 'trophy' : 'lock-closed'} size={28} color={a.earned ? COLORS.warning : COLORS.textDisabled} />
              <Text style={[styles.achTitle, !a.earned && { color: COLORS.textSecondary }]}>{lang === 'ar' ? a.title_ar : a.title_en}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.section}>{t('settings')}</Text>
        <TouchableOpacity testID="goto-subscription-btn" style={styles.row} onPress={() => router.push('/subscription')}>
          <Ionicons name="diamond" size={20} color={COLORS.warning} />
          <Text style={styles.rowText}>{lang === 'ar' ? 'الاشتراك' : 'Subscription'}</Text>
          <Text style={styles.rowValue}>{lang === 'ar' ? 'استكشف' : 'Explore'}</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="lang-toggle-btn" style={styles.row} onPress={toggleLang}>
          <Ionicons name="language" size={20} color={COLORS.primary} />
          <Text style={styles.rowText}>{t('language')}</Text>
          <Text style={styles.rowValue}>{lang === 'ar' ? 'العربية' : 'English'}</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="logout-btn" style={styles.row} onPress={logout}>
          <Ionicons name="log-out" size={20} color={COLORS.accent} />
          <Text style={[styles.rowText, { color: COLORS.accent }]}>{t('logout')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.md, paddingBottom: 80, gap: SPACING.md },
  profileHead: { alignItems: 'center', backgroundColor: COLORS.surface, padding: SPACING.lg, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: 'rgba(0,122,255,0.1)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: COLORS.borderActive, marginBottom: SPACING.md },
  name: { color: COLORS.text, fontSize: 22, fontWeight: '700' },
  email: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
  tierBadge: { marginTop: SPACING.sm, backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 6, borderRadius: RADIUS.full },
  tierText: { color: '#fff', fontWeight: '700', fontSize: 11, letterSpacing: 1 },
  statsGrid: { flexDirection: 'row', gap: SPACING.sm },
  statBox: { flex: 1, backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  statVal: { color: COLORS.text, fontSize: 22, fontWeight: '700' },
  statLbl: { color: COLORS.textSecondary, fontSize: 11, textTransform: 'uppercase', marginTop: 2 },
  section: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: SPACING.md, textTransform: 'uppercase', letterSpacing: 1 },
  achGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  achCard: { width: '31%', backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', gap: 6 },
  achLocked: { opacity: 0.5 },
  achTitle: { color: COLORS.text, fontSize: 11, textAlign: 'center', fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, gap: SPACING.md },
  rowText: { color: COLORS.text, flex: 1, fontWeight: '600' },
  rowValue: { color: COLORS.textSecondary },
});
