// First-run setup: the same two steps as Gradekit's "Connect Aeries" screen.
// 1. Pick your school. 2. Enter your Aeries email and password, or sign in with Google.
// The Aeries website is never shown: src/sync/login.ts talks to the portal behind the scenes.
// Shown when nobody is signed in, and from Settings > Switch account (with a Cancel button).
import type React from 'react';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { router, useCanGoBack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { District } from '@/core/types';
import { loadDistrict } from '@/storage/district';
import { useSettings } from '@/storage/settings';
import { loadDemoData } from '@/mock/demo';
import { Button, READABLE } from '@/components/ui';
import { signInWithGoogle, signInWithPassword, type LoginResult } from '@/sync/login';
import { useTheme } from '@/theme';

export default function ConnectScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>(); // 'add' when opened from Settings
  const canGoBack = useCanGoBack();
  const [district, setDistrict] = useState<District | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const canLogIn = !!district && username.trim() !== '' && password !== '' && !busy;

  async function run(kind: 'password' | 'google', go: () => Promise<LoginResult>) {
    setBusy(kind);
    setError(null);
    try {
      const r = await go();
      if (!r.ok && r.error !== 'cancelled') setError(r.message ?? ERROR_TEXT[r.error]);
      if (r.ok) {
        // Only a sign-in started here moves on (a background refresh finishing must not).
        setPassword('');
        router.replace(useSettings.getState().alertsAsked ? '/' : '/setup-alerts');
      }
    } catch {
      setError(ERROR_TEXT.error);
    } finally {
      setBusy(null);
    }
  }
  const logIn = () => district && canLogIn && void run('password', () => signInWithPassword(district, username.trim(), password));
  const google = () => district && !busy && void run('google', () => signInWithGoogle(district, username.trim() || undefined));

  // Re-read the school each time we come back from the picker.
  useFocusEffect(
    useCallback(() => {
      void loadDistrict().then(setDistrict);
    }, []),
  );


  function tryDemo() {
    loadDemoData();
    useSettings.getState().update({ alertsAsked: true });
    router.replace('/');
  }

  function help() {
    const title = 'Having trouble?';
    const text =
      "• Can't find your school? Search for your district or city, or paste your Aeries link at the bottom of the list.\n" +
      "• Use the same email and password (or Google account) you use on your school's Aeries website.\n" +
      "• Forgot your password? Use the Forgot Password link on your school's sign-in page.";
    // React Native's Alert does nothing in a browser.
    if (Platform.OS === 'web') globalThis.alert?.(`${title}\n\n${text}`);
    else Alert.alert(title, text);
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.bar}>
        {mode === 'add' || canGoBack ? <BarText title="Cancel" onPress={() => router.back()} /> : <View />}
        <BarText title="Get help" onPress={help} />
      </View>
      <ScrollView contentContainerStyle={[styles.body, READABLE, { paddingBottom: insets.bottom + 24 }]}>
        <Text narrow style={[styles.title, { color: t.text }]}>CONNECT YOUR AERIES ACCOUNT</Text>
        <Text style={[styles.lead, { color: t.muted }]}>Your grades, assignments and attendance, all free.</Text>

        <Step n={1} title="Select your school" />
        <Pressable
          onPress={() => router.push({ pathname: '/choose-school', params: { next: 'back' } })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.picker, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[styles.pickerText, { color: district ? t.text : t.muted }]} numberOfLines={1}>
            {district?.name ?? 'Search for your school or district'}
          </Text>
          <Text style={{ color: t.muted, fontSize: 18 }}>›</Text>
        </Pressable>

        <Step n={2} title="Enter your Aeries login" />
        <TextInput
          value={username}
          onChangeText={setUsername}
          placeholder="Email or username"
          placeholderTextColor={t.muted}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType={district?.ssoOnly ? 'go' : 'next'}
          onSubmitEditing={() => (district?.ssoOnly ? google() : passwordRef.current?.focus())}
          editable={!busy}
          accessibilityLabel="Email or username"
          style={[styles.input, district?.ssoOnly ? styles.inputSolo : styles.inputTop, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
        />
        {!district?.ssoOnly && (
          <>
            <TextInput
              ref={passwordRef}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={t.muted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={logIn}
              editable={!busy}
              accessibilityLabel="Password"
              style={[styles.input, styles.inputBottom, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
            />
            <Button title={busy === 'password' ? 'Logging in…' : 'Log in'} disabled={!canLogIn} onPress={logIn} style={{ marginTop: 12 }} />
            <View style={styles.or}>
              <View style={[styles.line, { backgroundColor: t.border }]} />
              <Text style={{ color: t.muted }}>or</Text>
              <View style={[styles.line, { backgroundColor: t.border }]} />
            </View>
          </>
        )}
        {district?.ssoOnly && (
          <Text style={[styles.note, { color: t.muted, marginBottom: 12 }]}>{district.name} uses Google sign-in. Enter your school email, then tap Continue with Google.</Text>
        )}
        <Pressable
          onPress={google}
          disabled={!district || !!busy}
          accessibilityRole="button"
          style={({ pressed }) => [styles.google, { backgroundColor: 'transparent', borderColor: t.text, opacity: !district || busy ? 0.5 : pressed ? 0.7 : 1 }]}
        >
          {busy === 'google' && <ActivityIndicator color={t.text} />}
          <Text narrow style={[styles.googleText, { color: t.text }]}>CONTINUE WITH GOOGLE</Text>
        </Pressable>
        {!district && <Text style={[styles.note, { color: t.muted, marginTop: 10 }]}>Pick your school first.</Text>}
        {error && (
          <Text style={[styles.error, { color: t.bad }]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}

        <Button title="Look around with demo data" kind="plain" onPress={tryDemo} style={{ marginTop: 20 }} />

        <View style={styles.footer}>
          <BarText title="Forgot password?" onPress={() => (district ? void Linking.openURL(district.baseUrl) : help())} small />
          <Text style={[styles.disclaimer, { color: t.muted }]}>
            Open Grades is not made by or connected to Aeries Software or any school district.{' '}
            {Platform.OS === 'web'
              ? "On this website your password passes through the Open Grades server on its way to your school's portal. It is never saved or logged, and it is forgotten when you close the app."
              : "Your password is kept in this phone's secure storage and is only ever sent to your school's portal."}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const ERROR_TEXT: Record<string, string> = {
  'bad-credentials': "That email or password didn't work. Check them and try again.",
  locked: 'Your Aeries account is locked for now. Wait a bit, or reset your password on your school\'s Aeries site.',
  unsupported: "This school's portal doesn't support signing in from the app yet.",
  offline: "Couldn't reach your school's portal. Check your internet connection.",
  error: 'Something went wrong signing in. Try again in a minute.',
};

function Step({ n, title }: { n: number; title: string }) {
  const t = useTheme();
  return (
    <View style={styles.step}>
      <View style={[styles.badge, { backgroundColor: t.text }]}>
        <Text narrow style={{ color: t.background, fontWeight: '700', fontSize: 16 }}>{n}</Text>
      </View>
      <Text narrow style={[styles.stepTitle, { color: t.text }]}>{title.toUpperCase()}</Text>
    </View>
  );
}

function BarText({ title, onPress, small }: { title: string; onPress(): void; small?: boolean }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button">
      <Text style={{ color: t.accent, fontSize: small ? 14 : 16, fontWeight: '500' }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  body: { paddingHorizontal: 20, paddingTop: 8 },
  title: { fontSize: 34, fontWeight: '700', lineHeight: 36 },
  lead: { fontSize: 15, marginTop: 6 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 28, marginBottom: 10 },
  badge: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: 18, fontWeight: '700', letterSpacing: 0.6 },
  picker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, paddingHorizontal: 14, paddingVertical: 14, gap: 8 },
  pickerText: { fontSize: 16, flex: 1 },
  note: { fontSize: 14, lineHeight: 20 },
  input: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 13, fontSize: 16 },
  inputTop: { borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  inputSolo: { borderRadius: 2, marginBottom: 12 },
  inputBottom: { borderBottomLeftRadius: 2, borderBottomRightRadius: 2, borderTopWidth: 0 },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1.5, borderRadius: 2, paddingVertical: 13 },
  googleText: { fontSize: 17, fontWeight: '700', letterSpacing: 1 },
  error: { fontSize: 14, lineHeight: 20, marginTop: 12, textAlign: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 16 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  footer: { marginTop: 40, alignItems: 'center', gap: 12 },
  disclaimer: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
