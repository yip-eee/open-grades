import type React from 'react';
// Google / Microsoft sign-in. A full-screen sheet with a web view that only ever shows the identity
// provider's page (accounts.google.com, login.microsoftonline.com, ...). While the web view is on the
// school's Aeries portal, before and after that page, it is covered by our own loading screen, so the
// Aeries website is never seen. Once back on the portal, the grades are fetched with the new session.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Crypto from 'expo-crypto';
import { WebPortalCollector } from '@/core/adapters/aeries/collect';
import { isAllowedWebViewUrl, isPortalUrl, portalUrls } from '@/core/adapters/aeries/urls';
import { autoLoginScript, fetchAllScript, newNonce, parsePortalMessage } from './portal-scripts';
import { useSsoSession } from './sso-session';

const FETCH_TIMEOUT_MS = 90_000;

export function SsoSheet() {
  const pending = useSsoSession((s) => s.pending);
  const insets = useSafeAreaInsets();
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  const collector = useRef(new WebPortalCollector());
  const stage = useRef<'start' | 'login' | 'fetch'>('start');
  const nonce = useRef('');
  const [onProvider, setOnProvider] = useState(false);

  useEffect(() => {
    if (!pending) return;
    collector.current = new WebPortalCollector();
    stage.current = 'start';
    nonce.current = newNonce(Crypto.getRandomBytes);
    setOnProvider(false);
    if (!pending.username) {
      useSsoSession.getState().finish({ kind: 'error', error: 'unsupported', message: 'Enter your school email first, then tap Sign in with Google.' });
    }
  }, [pending]);

  if (!pending?.username) return null;
  const { username } = pending;
  const urls = portalUrls(pending.district.baseUrl);
  const finish = useSsoSession.getState().finish;

  function startFetchTimer() {
    const id = pending!.id;
    setTimeout(() => {
      if (useSsoSession.getState().pending?.id === id) finish({ kind: 'error', error: 'error', message: "Your school's portal took too long to load your grades. Try again." });
    }, FETCH_TIMEOUT_MS);
  }

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={() => finish({ kind: 'cancelled' })}>
      <View style={[styles.bar, { paddingTop: Math.max(insets.top, 12) }]}>
        <Pressable onPress={() => finish({ kind: 'cancelled' })} hitSlop={10} accessibilityRole="button">
          <Text narrow style={styles.cancel}>CANCEL</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        <WebView
          key={pending.id}
          ref={web}
          source={{ uri: urls.login }}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(req) => isAllowedWebViewUrl(req.url)}
          setSupportMultipleWindows={false}
          injectedJavaScriptForMainFrameOnly
          onLoadStart={(e) => setOnProvider(!isPortalUrl(urls.base, e.nativeEvent.url))}
          onLoadEnd={(e) => {
            const url = e.nativeEvent.url;
            const onPortal = isPortalUrl(urls.base, url);
            setOnProvider(!onPortal);
            if (!onPortal) return; // the identity provider's page: the person signs in there
            if (/LoginParent\.aspx/i.test(url)) {
              if (stage.current === 'login') {
                finish({ kind: 'error', error: 'error', message: "Your school's portal didn't accept that sign-in. Try again." });
                return;
              }
              stage.current = 'login';
              web.current?.injectJavaScript(autoLoginScript(nonce.current, username, null)); // "Continue" goes to Google
            } else if (stage.current !== 'fetch') {
              stage.current = 'fetch';
              startFetchTimer();
              web.current?.injectJavaScript(fetchAllScript(nonce.current, urls.base));
            }
          }}
          onError={() => finish({ kind: 'error', error: 'offline', message: "Couldn't reach the sign-in page. Check your connection." })}
          onMessage={(e) => {
            if (!isPortalUrl(urls.base, e.nativeEvent.url)) return; // only our scripts on the portal's own pages
            const msg = parsePortalMessage(e.nativeEvent.data, nonce.current);
            if (!msg) return;
            if (msg.type === 'summary') collector.current.addSummary(msg.text);
            else if (msg.type === 'gradebook') collector.current.addGradebook(msg.gradebookId, msg.html);
            else if (msg.type === 'attendance') collector.current.addAttendance(msg.html);
            else if (msg.type === 'done') {
              const data = collector.current.result();
              finish(data ? { kind: 'ok', data, username } : { kind: 'error', error: 'error' });
            } else if (msg.type === 'login-failed') {
              finish({ kind: 'error', error: 'error', message: "Your school's portal didn't accept that sign-in. Try again." });
            }
          }}
        />
        {!onProvider && (
          <View style={styles.cover}>
            <ActivityIndicator size="large" />
            <Text style={styles.coverText}>{stage.current === 'fetch' ? 'Loading your grades…' : 'Opening sign-in…'}</Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 16, paddingBottom: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1.5, borderBottomColor: '#111111' },
  cancel: { fontSize: 15, fontWeight: '700', letterSpacing: 0.8, color: '#111111' },
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#fff' },
  coverText: { fontSize: 16, fontWeight: '600' },
});
