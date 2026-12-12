import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { WebView } from 'react-native-webview';
import { WebPortalCollector } from '@/core/adapters/aeries/collect';
import { isAllowedWebViewUrl, isPortalUrl, portalUrls } from '@/core/adapters/aeries/urls';
import type { Credentials, District } from '@/core/types';
import { loadDistrict } from '@/storage/district';
import { saveCredentials } from '@/storage/secure';
import { useSettings } from '@/storage/settings';
import { useGrades } from '@/state/grades';
import * as Crypto from 'expo-crypto';
import { captureLoginScript, fetchAllScript, newNonce, parsePortalMessage, type PortalMessage } from '@/sync/portal-scripts';
import { commit } from '@/sync/refresh';

// The person signs in on their school's real portal page. When they press Sign In we keep the
// username (and password, for Aeries accounts) in the phone's keychain so they never sign in again.
export default function SignInScreen() {
  const [district, setDistrict] = useState<District | null>(null);
  const [loading, setLoading] = useState(false);
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  const typed = useRef<Credentials | null>(null);
  const fetched = useRef(false);
  const collector = useRef(new WebPortalCollector());
  const nonce = useRef(newNonce(Crypto.getRandomBytes)).current;

  useEffect(() => {
    void loadDistrict().then((d) => {
      if (d) setDistrict(d);
      else router.replace('/choose-school' as Href); // no school picked yet
    });
  }, []);

  if (!district) return <ActivityIndicator style={{ flex: 1 }} />;
  const urls = portalUrls(district.baseUrl);

  async function finish() {
    const data = collector.current.result();
    if (data) await commit(data, false);
    if (typed.current) {
      await saveCredentials(typed.current, urls.base);
      useGrades.getState().setStatus('idle');
      await afterSignIn();
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  function onPortalMessage(msg: PortalMessage) {
    switch (msg.type) {
      case 'credentials':
        typed.current = msg.password
          ? { kind: 'password', username: msg.username, password: msg.password }
          : { kind: 'sso', username: msg.username };
        break;
      case 'summary':
        collector.current.addSummary(msg.text);
        break;
      case 'gradebook':
        collector.current.addGradebook(msg.gradebookId, msg.html);
        break;
      case 'attendance':
        collector.current.addAttendance(msg.html);
        break;
      case 'done':
        void finish();
        break;
      case 'error':
        if (msg.where === 'attendance') break; // grades still load; attendance comes next refresh
      // falls through
      case 'login-failed':
        setLoading(false);
        fetched.current = false;
        break;
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <WebView
        ref={web}
        source={{ uri: urls.login }}
        injectedJavaScript={captureLoginScript(nonce)}
        injectedJavaScriptForMainFrameOnly
        // '*' hands every URL to the check below. A narrower whitelist would make the web view open
        // the blocked URL in another app instead, which is what we are trying to stop.
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(req) => isAllowedWebViewUrl(req.url)}
        setSupportMultipleWindows={false}
        onLoadEnd={(e) => {
          const url = e.nativeEvent.url;
          if (!isPortalUrl(urls.base, url) || /LoginParent\.aspx/i.test(url) || fetched.current) return;
          // Signed in: we're on a portal page that isn't the login page.
          fetched.current = true;
          setLoading(true);
          web.current?.injectJavaScript(fetchAllScript(nonce, urls.base));
        }}
        onMessage={(e) => {
          if (!isPortalUrl(urls.base, e.nativeEvent.url)) return; // only trust the portal's own pages
          const msg = parsePortalMessage(e.nativeEvent.data, nonce);
          if (msg) onPortalMessage(msg);
        }}
      />
      {loading && (
        <View style={styles.overlay}>
          <ActivityIndicator size="large" />
          <Text style={styles.overlayText}>Loading your grades…</Text>
        </View>
      )}
    </View>
  );
}

async function afterSignIn() {
  try {
    const { registerBackgroundWork } = await import('@/tasks');
    await registerBackgroundWork();
  } catch {
    // background refresh is optional
  }
  const { nudgeServer } = useSettings.getState();
  if (nudgeServer.enabled && nudgeServer.url) {
    try {
      const { registerWithNudgeServer } = await import('@/push/nudge');
      await registerWithNudgeServer(nudgeServer.url);
    } catch {
      // the nudge server is optional
    }
  }
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)', gap: 12 },
  overlayText: { fontSize: 16, fontWeight: '600' },
});
