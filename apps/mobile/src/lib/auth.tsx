import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase/client";

// Dismisses the in-app browser automatically when the auth redirect returns.
WebBrowser.maybeCompleteAuthSession();

interface AuthValue {
  session: Session | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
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

  async function signInWithGoogle() {
    // Deep link back into the app: bankingbook://auth/callback. This must be in
    // Supabase Auth → URL Configuration → Redirect URLs.
    const redirectTo = Linking.createURL("auth/callback");
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) throw error;

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== "success") return;
    await createSessionFromUrl(result.url);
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

  async function signOut() {
    await supabase.auth.signOut();
  }

  return (
    <Ctx.Provider value={{ session, loading, signInWithGoogle, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
