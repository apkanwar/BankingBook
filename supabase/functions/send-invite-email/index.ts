// Emails people who were invited to view a banking book.
//
// The apps call this right after creating invites, with the signed-in
// owner's JWT. Each invite is emailed at most once (invite_emailed_at), only
// by its owner, and an owner can send at most DAILY_LIMIT a day.
//
// Secrets (Supabase dashboard → Edge Functions → Secrets):
//   SMTP_USER  the mailbox to sign in as (e.g. you@rezpoint.xyz)
//   SMTP_PASS  its password
// Optional: SMTP_HOST, SMTP_PORT, SMTP_FROM.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";

const SITE = "https://www.bankingbook.app";
const DAILY_LIMIT = 25;
const REPLY_TO = Deno.env.get("SMTP_REPLY_TO") ?? "atinderpaulk@rezpoint.xyz";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** "their Japan Trip and Car payment plans and investments" */
function describeShare(tabs: string[], planNames: string[] | null) {
  const parts: string[] = [];
  if (tabs.includes("plans")) {
    if (planNames === null) parts.push("their payment plans");
    else if (planNames.length === 1) parts.push(`their ${planNames[0]} payment plan`);
    else {
      const list = `${planNames.slice(0, -1).join(", ")} and ${planNames[planNames.length - 1]}`;
      parts.push(`their ${list} payment plans`);
    }
  }
  if (tabs.includes("investments")) parts.push(parts.length ? "investments" : "their investments");
  return parts.join(" and ");
}

function inviteEmail(owner: string, to: string, what: string) {
  const subject = `${owner} shared their BankingBook with you`;
  const text = [
    `${owner} invited you to view ${what} on BankingBook.`,
    "",
    `To accept, sign in to BankingBook with this email address (${to}) and open your notifications:`,
    `${SITE}/login`,
    "",
    "Signing in with Apple? Choose \"Share My Email\" so the invite can find you.",
    "",
    "You can look but not change anything, and you can leave their book at any time.",
    "If you weren't expecting this, you can ignore this email.",
  ].join("\n");
  const o = escapeHtml(owner);
  const html = `<!doctype html>
<html><body style="margin:0;background:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1c1917">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:16px;padding:28px">
<tr><td>
<p style="margin:0 0 8px;font-size:14px;color:#78716c">BankingBook</p>
<h1 style="margin:0 0 16px;font-size:20px">${o} shared their banking book with you</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.5">You've been invited to view ${escapeHtml(what)}. You can look but not change anything, and you can leave their book at any time.</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5">To accept, sign in with this email address (<strong>${escapeHtml(to)}</strong>) and open your notifications.</p>
<p style="margin:0 0 24px"><a href="${SITE}/login" style="display:inline-block;background:#1c1917;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">Open BankingBook</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#78716c">Signing in with Apple? Choose "Share My Email" so the invite can find you. If you weren't expecting this, you can ignore this email.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await asCaller.auth.getUser();
  if (!user) return json({ error: "Not signed in" }, 401);

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.shareIds)
    ? body.shareIds.filter((x: unknown) => typeof x === "string").slice(0, DAILY_LIMIT)
    : [];
  if (ids.length === 0) return json({ sent: 0 });

  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPass = Deno.env.get("SMTP_PASS");
  if (!smtpUser || !smtpPass) return json({ error: "Email isn't set up" }, 503);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("book_shares")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user.id)
    .gte("invite_emailed_at", since);
  const room = Math.max(0, DAILY_LIMIT - (count ?? 0));
  if (room === 0) return json({ sent: 0, error: "Daily invite email limit reached" }, 429);

  // Claim the invites first (atomically), so two calls can't both send one.
  const { data: claimed, error } = await admin
    .from("book_shares")
    .update({ invite_emailed_at: new Date().toISOString() })
    .in("id", ids)
    .eq("owner_id", user.id)
    .eq("status", "pending")
    .is("invite_emailed_at", null)
    .select("id, invitee_email, tabs, plan_ids");
  if (error) return json({ error: error.message }, 500);
  if (!claimed?.length) return json({ sent: 0 });
  const shares = claimed.slice(0, room);
  const release = async (rows: { id: string }[]) => {
    if (rows.length) {
      await admin
        .from("book_shares")
        .update({ invite_emailed_at: null })
        .in("id", rows.map((r) => r.id));
    }
  };
  await release(claimed.slice(room));

  const { data: profile } = await admin
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();
  const meta = user.user_metadata ?? {};
  const owner: string =
    profile?.display_name?.trim() ||
    meta.full_name ||
    meta.name ||
    (user.email ?? "").split("@")[0] ||
    "Someone";

  // Names of the plans being shared, in one query for the batch.
  const wanted = [...new Set(shares.flatMap((s) => s.plan_ids ?? []))];
  const { data: planRows } = wanted.length
    ? await admin.from("payment_plans").select("id, name").eq("user_id", user.id).in("id", wanted)
    : { data: [] as { id: string; name: string }[] };
  const planName = new Map((planRows ?? []).map((p) => [p.id, p.name]));

  const port = Number(Deno.env.get("SMTP_PORT") ?? 465);
  const transport = nodemailer.createTransport({
    host: Deno.env.get("SMTP_HOST") ?? "mail.privateemail.com",
    port,
    secure: port === 465,
    auth: { user: smtpUser, pass: smtpPass },
  });
  const from = Deno.env.get("SMTP_FROM") ?? "BankingBook <bankingbook@rezpoint.xyz>";

  let sent = 0;
  const failed: string[] = [];
  for (const s of shares) {
    try {
      const found = (s.plan_ids ?? [])
        .map((id: string) => planName.get(id))
        .filter((n): n is string => !!n);
      const names = s.plan_ids && found.length ? found : null;
      const mail = inviteEmail(owner, s.invitee_email, describeShare(s.tabs, names));
      await transport.sendMail({ from, to: s.invitee_email, replyTo: REPLY_TO, ...mail });
      sent++;
    } catch (e) {
      console.error("invite email failed", s.id, e instanceof Error ? e.message : e);
      failed.push(s.id);
      await release([s]);
    }
  }
  return json({ sent, failed });
});
