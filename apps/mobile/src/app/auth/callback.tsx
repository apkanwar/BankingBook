import { Redirect } from 'expo-router';

// Android delivers the OAuth redirect (bankingbook://auth/callback) to the app
// as a deep link in addition to expo-web-browser's in-app auth session — which
// has already exchanged the code and set the Supabase session (see lib/auth
// `signInWithGoogle`). This route exists so that deep link matches a real screen
// instead of hitting expo-router's "Unmatched Route". It immediately bounces to
// the root gate (RootNavigator in _layout), which routes to the app — or /login
// — based on the (now present) session. iOS never fires this intent because
// ASWebAuthenticationSession captures the redirect internally.
export default function AuthCallback() {
  return <Redirect href="/" />;
}
