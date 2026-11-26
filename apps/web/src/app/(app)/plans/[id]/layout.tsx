import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";

// The tab shows the plan's own name, e.g. "Japan Trip | BankingBook". RLS
// limits the lookup to the signed-in user's plans; anything not found falls
// back to a generic title.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("payment_plans")
    .select("name")
    .eq("id", id)
    .maybeSingle();
  return { title: (data?.name as string | undefined) || "Payment Plan" };
}

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
