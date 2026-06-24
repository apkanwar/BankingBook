// Android delivers the OAuth redirect (bankingbook://auth/callback) to the app
// as a deep link *in addition* to expo-web-browser's in-app auth session — and
// that session has already exchanged the code and set the Supabase session
// (see lib/auth `signInWithGoogle`). With no matching route the deep link lands
// on expo-router's "Unmatched Route" screen until a manual reload. Reroute it to
// the root gate (RootNavigator in _layout), which sends you to the app or /login
// based on the (now present) session. iOS never fires this intent because
// ASWebAuthenticationSession captures the redirect internally, so this is
// effectively an Android-only fix.
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  if (path.includes('auth/callback')) {
    return '/';
  }
  return path;
}
