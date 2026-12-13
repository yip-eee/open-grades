import type React from 'react';
// Hidden web view that signs in again and fetches grades when plain requests can't
// (Google / Microsoft accounts). Mounted once in the root layout; invisible and does nothing
// until refresh() asks for it.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { WebPortalCollector } from '@/core/adapters/aeries/collect';
import { isAllowedWebViewUrl, isPortalUrl, portalUrls } from '@/core/adapters/aeries/urls';
import type { Credentials, District } from '@/core/types';
import { loadDistrict } from '@/storage/district';
import { loadCredentials } from '@/storage/secure';
import * as Crypto from 'expo-crypto';
import { autoLoginScript, fetchAllScript, newNonce, parsePortalMessage } from './portal-scripts';
import { useWebSession } from './web-session';

const TIMEOUT_MS = 60_000;

export function PortalSession() {
  const pending = useWebSession((s) => s.pending);
  const [ctx, setCtx] = useState<{ district: District; credentials: Credentials } | null>(null);
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  const collector = useRef(new WebPortalCollector());
  const stage = useRef<'start' | 'login' | 'fetch'>('start');
  const nonce = useRef('');

  useEffect(() => {
    if (!pending) {
      setCtx(null);
      return;
    }
    let cancelled = false;
    collector.current = new WebPortalCollector();
    stage.current = 'start';
    nonce.current = newNonce(Crypto.getRandomBytes); // new for every request
    void loadDistrict().then(async (district) => {
      const credentials = district ? await loadCredentials(district.baseUrl) : null;
      if (cancelled) return;
      if (!district || !credentials) useWebSession.getState().finish(null);
      else setCtx({ district, credentials });
    });
    const timer = setTimeout(() => useWebSession.getState().finish(null), TIMEOUT_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pending]);

  if (!pending || !ctx) return null;
  const urls = portalUrls(ctx.district.baseUrl);

  return (
    <View style={{ width: 0, height: 0, opacity: 0, position: 'absolute' }} pointerEvents="none">
      <WebView
        key={pending.id}
        ref={web}
        source={{ uri: urls.dashboard }}
        // '*' hands every URL to the check below. A narrower whitelist would make the web view open
        // the blocked URL in another app instead, which is what we are trying to stop.
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(req) => isAllowedWebViewUrl(req.url)}
        setSupportMultipleWindows={false}
        injectedJavaScriptForMainFrameOnly
        onLoadEnd={(e) => {
          const url = e.nativeEvent.url;
          if (!isPortalUrl(urls.base, url)) return; // an SSO provider page: wait for it to come back
          if (/LoginParent\.aspx/i.test(url)) {
            if (stage.current === 'login') return; // already tried once: the timeout ends it
            stage.current = 'login';
            const c = ctx.credentials;
            web.current?.injectJavaScript(autoLoginScript(nonce.current, c.username, c.kind === 'password' ? c.password : null));
          } else if (stage.current !== 'fetch') {
            stage.current = 'fetch';
            web.current?.injectJavaScript(fetchAllScript(nonce.current, urls.base));
          }
        }}
        onMessage={(e) => {
          if (!isPortalUrl(urls.base, e.nativeEvent.url)) return; // only trust the portal's own pages
          const msg = parsePortalMessage(e.nativeEvent.data, nonce.current);
          if (!msg) return;
          if (msg.type === 'summary') collector.current.addSummary(msg.text);
          else if (msg.type === 'gradebook') collector.current.addGradebook(msg.gradebookId, msg.html);
          else if (msg.type === 'attendance') collector.current.addAttendance(msg.html);
          else if (msg.type === 'done') useWebSession.getState().finish(collector.current.result());
          else if (msg.type === 'login-failed') useWebSession.getState().finish(null);
          // The class summary request itself failed: nothing more is coming, so don't sit out the timeout.
          else if (msg.type === 'error' && msg.where === 'summary') useWebSession.getState().finish(collector.current.result());
        }}
      />
    </View>
  );
}
