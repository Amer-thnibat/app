import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../src/api';
import { t, getLang } from '../src/i18n';
import { COLORS, RADIUS, SPACING } from '../src/theme';

const PLAN_INFO = {
  free: { en: 'Free', ar: 'مجاني', desc_en: '1 workout/day, basic features', desc_ar: 'تمرين واحد/يوم، ميزات أساسية' },
  premium_monthly: { en: 'Premium Monthly', ar: 'مميز شهري', desc_en: 'All workouts, AI exercise images, advanced levels', desc_ar: 'كل التمارين، صور بالذكاء الاصطناعي، مستويات متقدمة' },
  premium_yearly: { en: 'Premium Yearly', ar: 'مميز سنوي', desc_en: 'Save 33% • All Premium features', desc_ar: 'وفر 33% • كل الميزات المميزة' },
};

export default function Subscription() {
  const router = useRouter();
  const [plans, setPlans] = useState<any[]>([]);
  const [current, setCurrent] = useState<any>(null);
  const lang = getLang();

  useEffect(() => {
    (async () => {
      const [p, me] = await Promise.all([api.plans(), api.mySubscription()]);
      setPlans(p);
      setCurrent(me);
    })();
  }, []);

  const subscribe = async (planId: string) => {
    if (planId === 'free') return;
    Alert.alert(
      lang === 'ar' ? 'تأكيد الاشتراك' : 'Confirm Subscription',
      lang === 'ar' ? 'هذا إصدار تجريبي — سيتم تفعيل الباقة دون دفع فعلي.' : 'Demo mode — plan will activate without real payment.',
      [
        { text: lang === 'ar' ? 'إلغاء' : 'Cancel', style: 'cancel' },
        {
          text: 'OK', onPress: async () => {
            try {
              await api.activatePlan(planId);
              Alert.alert(lang === 'ar' ? 'تم التفعيل' : 'Activated', lang === 'ar' ? 'مرحباً بك في Premium!' : 'Welcome to Premium!');
              const me = await api.mySubscription();
              setCurrent(me);
            } catch (e: any) { Alert.alert('Error', e.message); }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="back-btn" onPress={() => router.back()}><Ionicons name="chevron-back" size={28} color="#fff" /></TouchableOpacity>
        <Text style={styles.title}>{lang === 'ar' ? 'الاشتراك' : 'Subscription'}</Text>
        <View style={{ width: 28 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Ionicons name="diamond" size={48} color={COLORS.warning} />
          <Text style={styles.heroTitle}>{lang === 'ar' ? 'افتح كل الميزات' : 'Unlock Everything'}</Text>
          <Text style={styles.heroSub}>{lang === 'ar' ? 'باقات بسيطة لكل المستويات' : 'Simple plans for every level'}</Text>
        </View>

        {plans.map(p => {
          const info = (PLAN_INFO as any)[p.id];
          const isCurrent = current?.plan === p.id;
          const isPremium = p.id !== 'free';
          return (
            <View key={p.id} testID={`plan-${p.id}`} style={[styles.card, isPremium && styles.cardPrem]}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planName}>{lang === 'ar' ? info.ar : info.en}</Text>
                  <Text style={styles.planDesc}>{lang === 'ar' ? info.desc_ar : info.desc_en}</Text>
                </View>
                <View style={styles.priceBox}>
                  <Text style={styles.price}>${p.price_usd}</Text>
                  {p.id === 'premium_monthly' && <Text style={styles.priceUnit}>/{lang === 'ar' ? 'شهر' : 'mo'}</Text>}
                  {p.id === 'premium_yearly' && <Text style={styles.priceUnit}>/{lang === 'ar' ? 'سنة' : 'yr'}</Text>}
                </View>
              </View>
              <View style={styles.features}>
                <Feat ok={true} label={lang === 'ar' ? `${p.workouts_per_day === 999 ? 'تمارين لا محدودة' : 'تمرين 1 يومياً'}` : `${p.workouts_per_day === 999 ? 'Unlimited workouts' : '1 workout/day'}`} />
                <Feat ok={p.ai_images} label={lang === 'ar' ? 'صور التمارين بالذكاء الاصطناعي' : 'AI exercise images'} />
                <Feat ok={p.advanced_unlocked} label={lang === 'ar' ? 'كل المستويات المتقدمة' : 'All advanced levels'} />
              </View>
              <TouchableOpacity testID={`subscribe-${p.id}-btn`} disabled={isCurrent} style={[styles.subBtn, isCurrent && styles.subBtnCur]} onPress={() => subscribe(p.id)}>
                <Text style={styles.subBtnText}>{isCurrent ? (lang === 'ar' ? 'باقتك الحالية' : 'Current Plan') : (lang === 'ar' ? 'اشترك' : 'Subscribe')}</Text>
              </TouchableOpacity>
            </View>
          );
        })}

        <Text style={styles.note}>{lang === 'ar' ? 'ملاحظة: الدفع الفعلي يتم عبر متجر App Store / Google Play بعد النشر.' : 'Note: Real payments processed via App Store / Google Play after publishing.'}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Feat({ ok, label }: any) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Ionicons name={ok ? 'checkmark-circle' : 'close-circle'} size={16} color={ok ? COLORS.success : COLORS.textDisabled} />
      <Text style={{ color: ok ? COLORS.text : COLORS.textSecondary, fontSize: 13 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  content: { padding: SPACING.md, gap: SPACING.md, paddingBottom: 40 },
  hero: { alignItems: 'center', padding: SPACING.lg, gap: 6 },
  heroTitle: { color: COLORS.text, fontSize: 24, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  heroSub: { color: COLORS.textSecondary, fontSize: 13 },
  card: { backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, gap: SPACING.sm },
  cardPrem: { borderColor: COLORS.warning, backgroundColor: 'rgba(255,214,10,0.05)' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  planName: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  planDesc: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  priceBox: { flexDirection: 'row', alignItems: 'baseline' },
  price: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  priceUnit: { color: COLORS.textSecondary, fontSize: 13, marginLeft: 2 },
  features: { gap: 6, marginTop: SPACING.sm },
  subBtn: { backgroundColor: COLORS.primary, padding: SPACING.md, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  subBtnCur: { backgroundColor: COLORS.surfaceElevated, opacity: 0.7 },
  subBtnText: { color: '#fff', fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  note: { color: COLORS.textSecondary, fontSize: 11, textAlign: 'center', marginTop: SPACING.md },
});
