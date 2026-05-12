import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Modal, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../../src/api';
import { t, getLang } from '../../src/i18n';
import { COLORS, RADIUS, SPACING } from '../../src/theme';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const MEAL_LABELS: any = {
  breakfast: { en: 'Breakfast', ar: 'فطور' },
  lunch: { en: 'Lunch', ar: 'غداء' },
  dinner: { en: 'Dinner', ar: 'عشاء' },
  snack: { en: 'Snack', ar: 'وجبة خفيفة' },
};

export default function Nutrition() {
  const [data, setData] = useState<any>(null);
  const [showLog, setShowLog] = useState(false);
  const [mode, setMode] = useState<'text' | 'image' | 'barcode'>('text');
  const [text, setText] = useState('');
  const [barcode, setBarcode] = useState('');
  const [imageB64, setImageB64] = useState<string | null>(null);
  const [mealType, setMealType] = useState<typeof MEAL_TYPES[number]>('snack');
  const [analyzing, setAnalyzing] = useState(false);
  const lang = getLang();

  const load = async () => {
    try { setData(await api.nutritionToday()); } catch {}
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('', 'Permission needed'); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.5, mediaTypes: 'images' });
    if (!r.canceled && r.assets[0]?.base64) setImageB64(r.assets[0].base64);
  };
  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert('', 'Camera permission needed'); return; }
    const r = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5 });
    if (!r.canceled && r.assets[0]?.base64) setImageB64(r.assets[0].base64);
  };

  const submit = async () => {
    if (mode === 'text' && !text.trim()) { Alert.alert('', 'Type a food name'); return; }
    if (mode === 'image' && !imageB64) { Alert.alert('', 'Pick or take a photo first'); return; }
    if (mode === 'barcode' && !barcode.trim()) { Alert.alert('', 'Enter barcode'); return; }
    setAnalyzing(true);
    try {
      await api.logNutrition({
        input_type: mode,
        text: mode === 'text' ? text.trim() : undefined,
        image_base64: mode === 'image' ? imageB64 : undefined,
        barcode: mode === 'barcode' ? barcode.trim() : undefined,
        meal_type: mealType,
      });
      setShowLog(false);
      setText(''); setBarcode(''); setImageB64(null);
      await load();
    } catch (e: any) {
      Alert.alert('AI Error', e.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const del = async (id: string) => {
    Alert.alert(lang === 'ar' ? 'حذف' : 'Delete', '', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'OK', onPress: async () => { await api.deleteNutrition(id); load(); } }
    ]);
  };

  if (!data) return <SafeAreaView style={styles.container}><Text style={{ color: '#fff', padding: 20 }}>...</Text></SafeAreaView>;

  const macros = [
    { key: 'calories', label: lang === 'ar' ? 'سعرات' : 'Cal', unit: 'kcal', color: COLORS.accent, icon: 'flame' },
    { key: 'protein_g', label: lang === 'ar' ? 'بروتين' : 'Protein', unit: 'g', color: COLORS.primary, icon: 'fitness' },
    { key: 'carbs_g', label: lang === 'ar' ? 'كاربس' : 'Carbs', unit: 'g', color: COLORS.warning, icon: 'leaf' },
    { key: 'fat_g', label: lang === 'ar' ? 'دهون' : 'Fat', unit: 'g', color: '#FF9500', icon: 'water' },
    { key: 'sugar_g', label: lang === 'ar' ? 'سكر' : 'Sugar', unit: 'g', color: '#FF2D55', icon: 'cube' },
    { key: 'caffeine_mg', label: lang === 'ar' ? 'كافيين' : 'Caffeine', unit: 'mg', color: '#5856D6', icon: 'cafe' },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('nutrition')}</Text>
        <Text style={styles.sub}>{lang === 'ar' ? 'مساعدك الذكي للأكل والشرب' : 'Smart assistant for everything you eat & drink'}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Daily macros grid */}
        <View style={styles.grid}>
          {macros.map(m => {
            const val = data.totals[m.key] || 0;
            const goal = data.goals[m.key] || 1;
            const pct = Math.min(100, (val / goal) * 100);
            return (
              <View key={m.key} testID={`macro-${m.key}`} style={styles.macroCard}>
                <View style={[styles.macroIcon, { backgroundColor: m.color + '22' }]}>
                  <Ionicons name={m.icon as any} size={18} color={m.color} />
                </View>
                <Text style={styles.macroLabel}>{m.label}</Text>
                <Text style={styles.macroValue}>{Math.round(val)}<Text style={styles.macroUnit}> / {Math.round(goal)} {m.unit}</Text></Text>
                <View style={styles.miniTrack}>
                  <View style={[styles.miniFill, { width: `${pct}%`, backgroundColor: m.color }]} />
                </View>
              </View>
            );
          })}
        </View>

        {/* Suggestions */}
        {data.suggestions?.length > 0 && (
          <View testID="suggestions-card" style={styles.suggestCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="bulb" size={18} color={COLORS.warning} />
              <Text style={styles.suggestTitle}>{lang === 'ar' ? 'اقتراحات ذكية' : 'Smart Suggestions'}</Text>
            </View>
            {data.suggestions.map((s: any, i: number) => (
              <Text key={i} style={styles.suggestText}>• {lang === 'ar' ? s.ar : s.en}</Text>
            ))}
          </View>
        )}

        {/* Today's logs */}
        <Text style={styles.section}>{lang === 'ar' ? 'سجل اليوم' : "Today's Log"}</Text>
        {data.logs.length === 0 && (
          <View style={styles.emptyCard}>
            <Ionicons name="restaurant-outline" size={40} color={COLORS.textDisabled} />
            <Text style={styles.emptyText}>{lang === 'ar' ? 'لم تسجّل أي وجبة بعد' : 'No meals logged yet'}</Text>
          </View>
        )}
        {data.logs.map((l: any) => (
          <View key={l.id} testID={`log-${l.id}`} style={styles.logCard}>
            <View style={styles.logIcon}>
              <Ionicons name={l.category === 'drink' ? 'wine' : l.category === 'fast_food' ? 'fast-food' : 'restaurant'} size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.logTitle}>{lang === 'ar' ? l.food_name_ar : l.food_name}</Text>
              <Text style={styles.logSub}>{MEAL_LABELS[l.meal_type]?.[lang] || l.meal_type} • {l.estimated_serving}</Text>
              <Text style={styles.logMacros}>{Math.round(l.calories)} kcal • P {Math.round(l.protein_g)}g • C {Math.round(l.carbs_g)}g • F {Math.round(l.fat_g)}g</Text>
            </View>
            <TouchableOpacity testID={`delete-${l.id}-btn`} onPress={() => del(l.id)} style={styles.deleteBtn}>
              <Ionicons name="trash-outline" size={18} color={COLORS.accent} />
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>

      {/* FAB */}
      <TouchableOpacity testID="add-food-fab" style={styles.fab} onPress={() => setShowLog(true)}>
        <Ionicons name="add" size={32} color="#fff" />
      </TouchableOpacity>

      {/* Log Modal */}
      <Modal visible={showLog} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{lang === 'ar' ? 'إضافة وجبة' : 'Log Food'}</Text>
              <TouchableOpacity testID="close-modal-btn" onPress={() => setShowLog(false)}><Ionicons name="close" size={26} color="#fff" /></TouchableOpacity>
            </View>
            {/* Mode tabs */}
            <View style={styles.modeRow}>
              {(['text', 'image', 'barcode'] as const).map(m => (
                <TouchableOpacity key={m} testID={`mode-${m}-btn`} style={[styles.modeBtn, mode === m && styles.modeBtnActive]} onPress={() => setMode(m)}>
                  <Ionicons name={m === 'text' ? 'create' : m === 'image' ? 'camera' : 'barcode'} size={18} color={mode === m ? '#fff' : COLORS.textSecondary} />
                  <Text style={[styles.modeText, mode === m && { color: '#fff' }]}>{lang === 'ar' ? (m === 'text' ? 'كتابة' : m === 'image' ? 'صورة' : 'باركود') : m}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Meal type */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mealRow}>
              {MEAL_TYPES.map(mt => (
                <TouchableOpacity key={mt} testID={`meal-${mt}-btn`} style={[styles.chip, mealType === mt && styles.chipActive]} onPress={() => setMealType(mt)}>
                  <Text style={[styles.chipText, mealType === mt && { color: '#fff' }]}>{MEAL_LABELS[mt][lang]}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Mode body */}
            {mode === 'text' && (
              <TextInput testID="food-text-input" placeholder={lang === 'ar' ? 'مثال: شطيرة دجاج وعصير برتقال' : 'e.g., chicken sandwich and orange juice'}
                placeholderTextColor={COLORS.textSecondary} value={text} onChangeText={setText} multiline
                style={styles.textArea} />
            )}

            {mode === 'image' && (
              <View style={{ gap: SPACING.sm }}>
                {imageB64 ? (
                  <View style={styles.imgPreview}><Ionicons name="checkmark-circle" size={40} color={COLORS.success} /><Text style={{ color: '#fff', marginTop: 6 }}>{lang === 'ar' ? 'صورة جاهزة' : 'Image ready'}</Text></View>
                ) : (
                  <Text style={{ color: COLORS.textSecondary, textAlign: 'center', padding: 12 }}>{lang === 'ar' ? 'التقط أو اختر صورة طعامك' : 'Take or pick a photo of your food'}</Text>
                )}
                <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                  <TouchableOpacity testID="take-photo-btn" style={[styles.imgBtn, { flex: 1 }]} onPress={takePhoto}>
                    <Ionicons name="camera" size={20} color="#fff" /><Text style={styles.imgBtnText}>{lang === 'ar' ? 'كاميرا' : 'Camera'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity testID="pick-image-btn" style={[styles.imgBtn, { flex: 1, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]} onPress={pickImage}>
                    <Ionicons name="image" size={20} color="#fff" /><Text style={styles.imgBtnText}>{lang === 'ar' ? 'المعرض' : 'Gallery'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {mode === 'barcode' && (
              <TextInput testID="barcode-input" placeholder={lang === 'ar' ? 'أدخل رقم الباركود' : 'Enter barcode digits'}
                placeholderTextColor={COLORS.textSecondary} value={barcode} onChangeText={setBarcode} keyboardType="numeric"
                style={styles.input} />
            )}

            <TouchableOpacity testID="analyze-btn" style={[styles.submitBtn, analyzing && { opacity: 0.6 }]} onPress={submit} disabled={analyzing}>
              {analyzing ? <ActivityIndicator color="#fff" /> : (
                <><Ionicons name="sparkles" size={20} color="#fff" /><Text style={styles.submitText}>{lang === 'ar' ? 'تحليل بالذكاء الاصطناعي' : 'Analyze with AI'}</Text></>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: { padding: SPACING.md },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  sub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 4 },
  content: { padding: SPACING.md, gap: SPACING.md, paddingBottom: 120 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  macroCard: { width: '31%', backgroundColor: COLORS.surface, padding: SPACING.sm, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, gap: 4 },
  macroIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  macroLabel: { color: COLORS.textSecondary, fontSize: 11, textTransform: 'uppercase' },
  macroValue: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  macroUnit: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '400' },
  miniTrack: { height: 4, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden', marginTop: 4 },
  miniFill: { height: '100%', borderRadius: 2 },
  suggestCard: { backgroundColor: 'rgba(255,214,10,0.08)', padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: 'rgba(255,214,10,0.25)', gap: 6 },
  suggestTitle: { color: COLORS.text, fontWeight: '700', fontSize: 14 },
  suggestText: { color: COLORS.text, fontSize: 13 },
  section: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: SPACING.sm, textTransform: 'uppercase', letterSpacing: 1 },
  emptyCard: { padding: SPACING.lg, alignItems: 'center', gap: 8 },
  emptyText: { color: COLORS.textSecondary },
  logCard: { flexDirection: 'row', backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, gap: SPACING.md, alignItems: 'center' },
  logIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,122,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  logTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  logSub: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2, textTransform: 'capitalize' },
  logMacros: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  deleteBtn: { padding: 6 },
  fab: { position: 'absolute', bottom: 90, right: 20, width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: COLORS.primary, shadowOpacity: 0.5, shadowRadius: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: COLORS.surfaceElevated, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, padding: SPACING.md, gap: SPACING.md, paddingBottom: 32 },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  modeRow: { flexDirection: 'row', gap: SPACING.sm },
  modeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: SPACING.sm, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border },
  modeBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modeText: { color: COLORS.textSecondary, fontWeight: '600', fontSize: 13, textTransform: 'capitalize' },
  mealRow: { gap: SPACING.sm, paddingRight: SPACING.md },
  chip: { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: COLORS.surface, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  textArea: { backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, color: '#fff', borderWidth: 1, borderColor: COLORS.border, fontSize: 15, minHeight: 80, textAlignVertical: 'top' },
  input: { backgroundColor: COLORS.surface, padding: SPACING.md, borderRadius: RADIUS.md, color: '#fff', borderWidth: 1, borderColor: COLORS.border, fontSize: 15 },
  imgBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.primary, padding: SPACING.md, borderRadius: RADIUS.md },
  imgBtnText: { color: '#fff', fontWeight: '700' },
  imgPreview: { alignItems: 'center', padding: SPACING.lg, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border },
  submitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: COLORS.success, padding: SPACING.md, borderRadius: RADIUS.md, marginTop: SPACING.sm },
  submitText: { color: '#fff', fontWeight: '700', fontSize: 15, textTransform: 'uppercase', letterSpacing: 1 },
});
