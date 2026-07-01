import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import * as AppleAuthentication from "expo-apple-authentication";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase/client";

// Dismisses the in-app browser automatically when the auth redirect returns.
WebBrowser.maybeCompleteAuthSession();

interface AuthValue {
  session: Session | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Shared web OAuth flow (Google always; Apple on Android, where there's no
  // native Sign in with Apple). Returns via the bankingbook://auth/callback deep
  // link, which must be in Supabase → Auth → URL Configuration → Redirect URLs.
  async function oauthSignIn(
    provider: "google" | "apple",
    queryParams?: Record<string, string>,
  ) {
    const redirectTo = Linking.createURL("auth/callback");
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        ...(queryParams ? { queryParams } : {}),
      },
    });
    if (error) throw error;

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== "success") return;
    await createSessionFromUrl(result.url);
  }

  function signInWithGoogle() {
    return oauthSignIn("google", { prompt: "select_account" });
  }

  /** Handle both PKCE (?code=) and implicit (#access_token=) redirect shapes. */
  async function createSessionFromUrl(url: string) {
    const code = Linking.parse(url).queryParams?.code;
    if (typeof code === "string") {
      await supabase.auth.exchangeCodeForSession(code);
      return;
    }
    // Supabase returns the session in the URL fragment on native — parse it.
    const frag = url.includes("#") ? url.split("#")[1]! : "";
    const qs = url.includes("?") ? url.split("?")[1]!.split("#")[0]! : "";
    const params = new URLSearchParams(frag || qs);
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (access_token && refresh_token) {
      await supabase.auth.setSession({ access_token, refresh_token });
    }
  }

  /** Sign in with Apple — native sheet on iOS, web OAuth elsewhere (Android), so
   *  users who switch ecosystems can still use their Apple ID. */
  async function signInWithApple() {
    if (Platform.OS !== "ios") {
      await oauthSignIn("apple");
      return;
    }
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) {
      throw new Error("No identity token returned from Apple.");
    }
    const { error } = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: credential.identityToken,
    });
    if (error) throw error;
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  /** Permanently delete the signed-in user and all their data, then sign out.
   *  The `delete_account` RPC (SECURITY DEFINER) removes the auth.users row,
   *  which cascades to every table the user owns. We clear the now-dead session
   *  locally (`scope:'local'` — no server round-trip for a deleted user), which
   *  flips `session` to null and sends the app back to the login screen. */
  async function deleteAccount() {
    const { error } = await supabase.rpc("delete_account");
    if (error) throw error;
    await supabase.auth.signOut({ scope: "local" });
  }

  return (
    <Ctx.Provider
      value={{
        session,
        loading,
        signInWithGoogle,
        signInWithApple,
        signOut,
        deleteAccount,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
