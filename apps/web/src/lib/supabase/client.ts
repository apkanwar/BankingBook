import { createBrowserClient } from "@supabase/ssr";

/**
 * Supabase client for Client Components / the browser.
 * Reads the session from cookies written by the server + proxy.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
