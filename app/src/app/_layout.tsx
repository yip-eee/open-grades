import { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { SplashScreen, Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { FONT_ASSETS, fontFor } from '@/theme/fonts';
import { StatusBar } from 'expo-status-bar';
import * as LocalAuthentication from 'expo-local-authentication';
import { useSettings } from '@/storage/settings';
import { useTheme } from '@/theme';
import { useAutoRefresh } from '@/sync/useAutoRefresh';
import { PortalSession } from '@/sync/PortalSession';
import { SsoSheet } from '@/sync/SsoSheet';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Deep links (widget taps, opengrades://gpa) open on top of the tabs instead of becoming the first
// screen of the stack, so modals present as modals and Back returns to the dashboard.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const t = useTheme();
  useAutoRefresh(); // load saved grades, then refresh on launch and when the app comes back
  // The typeface is bundled, so this takes a moment at most. On an error, carry on with the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const ready = fontsLoaded || !!fontError;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  const header = {
    headerStyle: { backgroundColor: t.background },
    headerTintColor: t.text,
    headerTitleStyle: { color: t.text, fontFamily: fontFor('700', true), fontWeight: 'normal' as const, fontSize: 19 },
    headerBackTitleStyle: { fontFamily: fontFor('400') },
    // iOS uses view-controller-based status bar appearance, so the stack sets it, following the
    // app's theme rather than the phone's (Light theme on a dark-mode phone needs dark text).
    statusBarStyle: (t.dark ? 'light' : 'dark') as 'light' | 'dark',
  };
  if (!ready) return null;
  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ ...header, contentStyle: { backgroundColor: t.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Grades' }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in', presentation: 'modal' }} />
        <Stack.Screen name="class/[id]" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="class-style" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="what-if/[id]" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="assignment" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="gpa" options={{ headerShown: false }} />
        <Stack.Screen name="gpa-scale" options={{ title: 'Grade scale' }} />
        <Stack.Screen name="gpa-course" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="event-new" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="todo-edit" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="missing" options={{ title: 'Missing work' }} />
        <Stack.Screen name="connect" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="setup-alerts" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="choose-school" options={{ title: 'Choose your school', presentation: 'modal' }} />
      </Stack>
      <PortalSession />
      <SsoSheet />
      <PrivacyLock />
    </>
  );
}

/** Covers the app until Face ID / fingerprint succeeds, when the privacy lock is on. */
function PrivacyLock() {
  const t = useTheme();
  // Face ID / fingerprint isn't available to websites, so the web version never locks.
  const enabled = useSettings((s) => s.privacyLock) && Platform.OS !== 'web';
  const [unlocked, setUnlocked] = useState(false);

  const unlock = async () => {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Open Grades' });
    if (r.success) setUnlocked(true);
  };

  useEffect(() => {
    if (!enabled) return;
    unlock();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') setUnlocked(false);
    });
    return () => sub.remove();
  }, [enabled]);

  if (!enabled || unlocked) return null;
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <Text narrow style={{ color: t.text, fontSize: 26, fontWeight: '700', letterSpacing: 0.5 }}>OPEN GRADES IS LOCKED</Text>
      <Pressable onPress={unlock} style={{ backgroundColor: t.text, borderRadius: 2, paddingHorizontal: 28, paddingVertical: 13 }}>
        <Text narrow style={{ color: t.background, fontWeight: '700', fontSize: 17, letterSpacing: 1 }}>UNLOCK</Text>
      </Pressable>
    </View>
  );
}
