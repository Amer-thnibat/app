import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Alert, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { api, saveToken } from '../src/api';
import { t, isRTL } from '../src/i18n';
import { COLORS, RADIUS, SPACING } from '../src/theme';

export default function Register() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email || password.length < 6) {
      Alert.alert('', 'Valid email & 6+ char password');
      return;
    }
    setLoading(true);
    try {
      const res = await api.register(email.trim(), password, name.trim() || undefined);
      await saveToken(res.token);
      router.replace('/onboarding');
    } catch (e: any) {
      Alert.alert('Registration Failed', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('register')}</Text>
          <View style={styles.form}>
            <TextInput testID="register-name" placeholder={t('name')} placeholderTextColor={COLORS.textSecondary}
              value={name} onChangeText={setName} style={[styles.input, { textAlign: isRTL() ? 'right' : 'left' }]} />
            <TextInput testID="register-email" placeholder={t('email')} placeholderTextColor={COLORS.textSecondary}
              value={email} onChangeText={setEmail} style={[styles.input, { textAlign: isRTL() ? 'right' : 'left' }]}
              autoCapitalize="none" keyboardType="email-address" />
            <TextInput testID="register-password" placeholder={t('password')} placeholderTextColor={COLORS.textSecondary}
              value={password} onChangeText={setPassword} secureTextEntry
              style={[styles.input, { textAlign: isRTL() ? 'right' : 'left' }]} />
            <TouchableOpacity testID="register-submit-btn" style={styles.btn} onPress={submit} disabled={loading}>
              <Text style={styles.btnText}>{loading ? '...' : t('register')}</Text>
            </TouchableOpacity>
            <Link href="/login" asChild>
              <TouchableOpacity testID="goto-login-btn" style={styles.link}>
                <Text style={styles.linkText}>{t('have_account')} <Text style={{ color: COLORS.primary }}>{t('login')}</Text></Text>
              </TouchableOpacity>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { flexGrow: 1, padding: SPACING.lg, justifyContent: 'center' },
  title: { fontSize: 30, fontWeight: '700', color: COLORS.text, textAlign: 'center', marginBottom: SPACING.xl, letterSpacing: 2 },
  form: { gap: SPACING.md },
  input: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, padding: SPACING.md, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 16 },
  btn: { backgroundColor: COLORS.primary, padding: SPACING.md, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16, letterSpacing: 1, textTransform: 'uppercase' },
  link: { alignItems: 'center', marginTop: SPACING.md },
  linkText: { color: COLORS.textSecondary },
});
