// Native sign-in: the person types their Aeries email and password into our own form, and the app
// signs in to the school's portal in the background. The Aeries website is never shown.
// Google / Microsoft (OIDC) accounts go through SsoSheet, which only ever shows the identity
// provider's own sign-in page.
import { AeriesAdapter, type PortalData } from '@/core/adapters/aeries';
import { NetworkError } from '@/core/http';
import { portalHttp } from './portal-http';
import { Platform } from 'react-native';
import { LoginError as PortalLoginError } from '@/core/portal';
import type { Credentials, District } from '@/core/types';
import { isDifferentSignIn, saveCredentials, savedSignIn } from '@/storage/secure';
import { nudgeServerUrl, useSettings } from '@/storage/settings';
import { useGrades } from '@/state/grades';
import { clearLocalData, commit } from './refresh';
import { useSsoSession } from './sso-session';
import { leaveTodoSync, linkTodoSync, syncTodos } from './todo-sync';

export type LoginError = 'bad-credentials' | 'locked' | 'unsupported' | 'offline' | 'cancelled' | 'error';
export type LoginResult = { ok: true } | { ok: false; error: LoginError; message?: string };

const fail = (error: LoginError, message?: string): LoginResult => ({ ok: false, error, ...(message ? { message } : {}) });

/** How this email signs in on the school's portal: a password, or Google/Microsoft (sso). */
export async function lookupSignInMethod(district: District, username: string): Promise<'password' | 'sso' | 'unknown'> {
  try {
    return await new AeriesAdapter(district, portalHttp(15_000)).signInMethod(username.trim());
  } catch {
    return 'unknown';
  }
}

/** Signs in with an Aeries email/username and password, saves them, and loads grades. */
export async function signInWithPassword(district: District, username: string, password: string): Promise<LoginResult> {
  const user = username.trim();
  if (!user || !password) return fail('bad-credentials', 'Enter your email and password.');
  const adapter = new AeriesAdapter(district, portalHttp());
  try {
    const method = await adapter.signInMethod(user).catch(() => 'unknown' as const);
    if (method === 'sso') {
      return fail('unsupported', 'This account signs in with Google or Microsoft. Use "Sign in with Google" instead.');
    }
    const credentials: Credentials = { kind: 'password', username: user, password };
    await adapter.login(credentials);
    const data = await adapter.fetchAll();
    return await finishSignIn(district, credentials, data);
  } catch (e) {
    return toResult(e);
  }
}

/**
 * Signs in through the school's Google or Microsoft sign-in. Only the identity provider's own page
 * is shown (Google requires that its sign-in is never drawn by our app); the Aeries pages before and
 * after it stay hidden behind our loading screen.
 */
export async function signInWithGoogle(district: District, username?: string): Promise<LoginResult> {
  // The web version can't host the Google sign-in page (it needs the phone app's in-app browser).
  if (Platform.OS === 'web') {
    return fail('unsupported', 'Google sign-in only works in the phone app for now. On the website, use your Aeries email and password.');
  }
  const outcome = await useSsoSession.getState().start(district, username?.trim() || undefined);
  if (outcome.kind === 'cancelled') return fail('cancelled');
  if (outcome.kind === 'error') return fail(outcome.error, outcome.message);
  return finishSignIn(district, { kind: 'sso', username: outcome.username ?? username?.trim() ?? '' }, outcome.data);
}

/** Saves the sign-in and the first grades. Refuses an empty result so the app never "signs in" to nothing. */
export async function finishSignIn(district: District, credentials: Credentials, data: PortalData): Promise<LoginResult> {
  if (data.classes.length === 0) {
    return fail('error', "Signed in, but your school's portal didn't list any classes yet. Try again in a minute.");
  }
  // Another student (Settings > Switch account) or another school: start from a clean slate,
  // so the last student's attendance history, grade trends and widgets don't mix into this one's.
  if (isDifferentSignIn(await savedSignIn(), { portalBaseUrl: district.baseUrl, username: credentials.username })) {
    await leaveTodoSync(); // the last student's to-dos go up to their own list first
    await clearLocalData();
  }
  await saveCredentials(credentials, district.baseUrl);
  await commit(data, false);
  useGrades.getState().setStatus('idle');
  // Link to-do sync to this student now, while the portal session is fresh (forced: the token on
  // this device may belong to whoever signed in before).
  void linkTodoSync(true)
    .then((ok) => (ok ? syncTodos() : undefined))
    .catch(() => {});
  await afterSignIn();
  return { ok: true };
}

function toResult(e: unknown): LoginResult {
  if (e instanceof NetworkError) return fail('offline', "Couldn't reach your school's portal. Check your connection and try again.");
  if (e instanceof PortalLoginError) {
    if (e.message === 'bad-password') return fail('bad-credentials', e.portalMessage);
    if (e.message === 'locked') return fail('locked', e.portalMessage);
    if (e.message === 'sso') return fail('unsupported', 'This account signs in with Google or Microsoft.');
    return fail('error', e.portalMessage ?? "Your school's portal didn't accept the sign-in. Try again.");
  }
  return fail('error', "Something went wrong reading your school's portal. Try again.");
}

/** Background refresh and (if turned on) the nudge server, after any successful sign-in. */
export async function afterSignIn(): Promise<void> {
  try {
    const { registerBackgroundWork } = await import('@/tasks');
    await registerBackgroundWork();
  } catch {
    // background refresh is optional
  }
  const url = nudgeServerUrl(useSettings.getState().nudgeServer);
  if (url) {
    try {
      const { registerWithNudgeServer } = await import('@/push/nudge');
      await registerWithNudgeServer(url);
    } catch {
      // the nudge server is optional
    }
  }
}
