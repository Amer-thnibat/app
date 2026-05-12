import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Alert, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, saveToken } from '../src/api';
import { t, isRTL } from '../src/i18n';
import { COLORS, RADIUS, SPACING } from '../src/theme';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email || !password) {
      Alert.alert('', 'Email and password required');
      return;
    }
    setLoading(true);
    try {
      const res = await api.login(email.trim(), password);
      await saveToken(res.token);
      router.replace(res.onboarded ? '/(tabs)' : '/onboarding');
    } catch (e: any) {
      Alert.alert('Login Failed', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.logoWrap}>
            <View style={styles.logo} testID="app-logo">
              <Ionicons name="flash" size={48} color={COLORS.primary} />
            </View>
            <Text style={styles.title}>FITQUEST</Text>
            <Text style={styles.subtitle}>{t('welcome')}</Text>
          </View>
          <View style={styles.form}>
            <TextInput testID="login-email" placeholder={t('email')} placeholderTextColor={COLORS.textSecondary}
              value={email} onChangeText={setEmail} style={[styles.input, { textAlign: isRTL() ? 'right' : 'left' }]}
              autoCapitalize="none" keyboardType="email-address" />
            <TextInput testID="login-password" placeholder={t('password')} placeholderTextColor={COLORS.textSecondary}
              value={password} onChangeText={setPassword} secureTextEntry
              style={[styles.input, { textAlign: isRTL() ? 'right' : 'left' }]} />
            <TouchableOpacity testID="login-submit-btn" style={styles.btn} onPress={submit} disabled={loading}>
              <Text style={styles.btnText}>{loading ? '...' : t('login')}</Text>
            </TouchableOpacity>
            <Link href="/register" asChild>
              <TouchableOpacity testID="goto-register-btn" style={styles.link}>
                <Text style={styles.linkText}>{t('no_account')} <Text style={{ color: COLORS.primary }}>{t('register')}</Text></Text>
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
  logoWrap: { alignItems: 'center', marginBottom: SPACING.xl },
  logo: { width: 88, height: 88, borderRadius: 44, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderActive, marginBottom: SPACING.md },
  title: { fontSize: 32, fontWeight: '700', color: COLORS.text, letterSpacing: 3 },
  subtitle: { color: COLORS.textSecondary, marginTop: SPACING.xs },
  form: { gap: SPACING.md },
  input: { backgroundColor: COLORS.surface, borderRadius: RADIUS.md, padding: SPACING.md, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 16 },
  btn: { backgroundColor: COLORS.primary, padding: SPACING.md, borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACING.sm },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16, letterSpacing: 1, textTransform: 'uppercase' },
  link: { alignItems: 'center', marginTop: SPACING.md },
  linkText: { color: COLORS.textSecondary },
});
