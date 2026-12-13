// Sign-in now happens on our own Connect screen (email + password, or Google), so the school's
// Aeries website is never shown. Old links to /sign-in land there.
import { Redirect } from 'expo-router';

export default function SignInScreen() {
  return <Redirect href="/connect" />;
}
