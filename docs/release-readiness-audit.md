# BankingBook — Release Readiness Audit

Audit against "Catch All Mary's" (legal, privacy, security, accessibility and
release-readiness checklist). **This is an engineering review, not legal
advice.** Items marked `LEGAL REVIEW` need a qualified Ontario lawyer or
privacy professional.

- **Date:** 2026-11-26
- **Scope:** web app (`apps/web`, Next.js 16, Vercel, https://www.bankingbook.app),
  iOS/Android app (`apps/mobile`, Expo 57), Supabase project `dkoulahrpebtjquqyokh`
- **Method:** code review, live database inspection (RLS, policies, grants,
  foreign keys), Supabase security/performance advisors, production build with
  route/header/metadata checks.

## Product context

| | |
|---|---|
| Product | BankingBook: zero-based budgeting, payment plans, TFSA/FHSA room tracking |
| Operator | RezPoint Inc. (Ontario) |
| Business model | Free today. Paid plans via Stripe planned |
| Platforms | Web, iOS (App Store), Android (APK on Google Drive, Play listing planned) |
| Audience | Adults in Canada; not directed at children (13+, guardian consent under majority) |
| Markets assessed | Canada (federal PIPEDA, Ontario). Québec Law 25 flagged, not assessed |
| Data | Name/email from Google or Apple sign-in, budget data, investment contributions entered by hand, optional birthday, settings |
| Providers | Supabase (DB + auth, **US: us-east-2**), Vercel (web hosting), Google & Apple sign-in, jsDelivr (OCR language file), Google Drive (APK download) |
| Trackers | **None.** No analytics, ads, attribution, crash reporting or AI SDKs on web or mobile |

## Findings summary

95 checklist rows, counted by each row's leading status:

| Status | Count |
|---|---:|
| PASS (including items fixed in this change) | 51 |
| NEEDS ATTENTION | 5 (+ CSP, noted inside the security-headers row) |
| N/A | 11 |
| LATER (required once Stripe or marketing email launches) | 13 |
| LEGAL REVIEW | 3 on their own, 6 rows in total including PASS + LEGAL REVIEW |
| NOT VERIFIED | 12 |

`LATER` is used for items that don't apply yet but will once payments or
marketing email launch. Treat them as release blockers for that launch.

---

## Fixed in this change (2026-11-26)

| Item | What changed |
|---|---|
| Privacy Policy accuracy | Rewritten to match the code: birthday, investments, reminders, every provider, **US storage + cross-border notice**, cookies, retention, access/correction/deletion rights, OPC complaint route, 30-day response |
| Terms of Service | New `/terms`: eligibility, accounts, **not financial advice (CRA is the source of truth for room)**, acceptable use, IP, free-today pricing clause, disclaimer, liability cap, termination, **Ontario law** with consumer-protection carve-out |
| Account deletion (Google Play + web) | Delete Account on web profile and Android (was iOS-only). Public `/delete-account` page with steps and an email fallback |
| Policy links | Footer on every public page (Privacy · Terms · Delete Account). Sign-in screens on web and mobile link both Terms and Privacy. Mobile Profile links both |
| RLS performance | 17 policies rewritten to `(select auth.uid())`; same logic, applied with `ALTER POLICY` (migration `0006`) |
| Foreign-key indexes | 10 indexes added (migration `0006`) |
| Security headers | HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` |
| SEO / visibility | `robots.txt`, `sitemap.xml`, web manifest, generated Open Graph/Twitter card, canonical URLs, JSON-LD (SoftwareApplication + Organization), Safari App Store banner, `noindex` on sign-in and app pages, heading order fix |

---

## 1. Stage 1 — Applicability

| Item | Status | Evidence / note |
|---|---|---|
| Operating entity and jurisdiction | PASS | RezPoint Inc., Ontario; named in footer, policies, Terms |
| Target markets | PASS | Canada ("Built for Canadians", CAD, TFSA/FHSA) |
| Audience and age | PASS | Adults; Terms set 13+ with guardian consent under majority |
| Regulated area | LEGAL REVIEW | Personal finance tool, not advice. Terms disclaim advice. Confirm no securities/advice registration is triggered by contribution-room features |
| Business model | PASS | Free today; Stripe planned (see §5) |
| Platforms | PASS | Web, iOS, Android |
| Data inventory and minimization | PASS | Collected fields map 1:1 to features; birthday optional and clearable; no location, contacts, ad IDs |
| Data map / storage locations | PASS | Supabase us-east-2, Vercel, providers listed in Privacy Policy |
| Sensitive data | PASS | Financial data is user-entered; no bank credentials, no card data, no government IDs |
| Privacy impact assessment | NOT VERIFIED | Not required by PIPEDA for a private company, but prudent before Stripe |

## 2. Legal policies and disclosures (§3A)

| Item | Status | Evidence / note |
|---|---|---|
| Privacy Policy | PASS | `/privacy-policy`, dated 2026-11-26, matches the code as of that date |
| Terms of Service | PASS + LEGAL REVIEW | `/terms` drafted from actual behaviour; lawyer review needed for enforceability and the CAD $50 liability cap |
| Refund and cancellation policy | LATER | Required when Stripe launches |
| Cookie notice | PASS | Covered in Privacy Policy: essential sign-in cookies only |
| Business identification and contact | PASS | RezPoint Inc. + email on every legal page |
| Pricing and commercial disclosures | LATER | Terms already commit to showing price, period, renewal and cancellation before purchase |
| Tax (GST/HST) | LATER | Register once revenue passes the small-supplier threshold; Stripe Tax or manual; receipts with GST/HST number |
| Product-specific disclaimers | PASS | Terms "Not Financial Advice"; contribution room called an estimate in-app and in Terms |
| Policy accessibility (links) | PASS | Footer, sign-in screens, mobile Profile |
| Policy accuracy | PASS | Each provider and data category checked against code and DB |

## 3. Privacy, consent, data protection (§3B)

| Item | Status | Evidence / note |
|---|---|---|
| Purpose explained at collection | PASS | Birthday field explains it's for TFSA room; screenshot import explains on-device OCR |
| Data minimization | PASS | See §1 |
| Valid consent | PASS + LEGAL REVIEW | Sign-in screens state agreement to Terms + Privacy. Confirm the cross-border notice is enough for implied consent |
| Consent records | N/A | No optional consents (no marketing, no tracking) to record yet. **LATER** if marketing email starts |
| Withdrawal / preferences | PASS | Delete account; notification toggles; birthday clearable |
| Cookie consent banner | N/A | Only strictly necessary cookies. Adding a banner would be theatre |
| Cookie/tracking controls | N/A | No non-essential tags or SDKs (verified: no analytics/ads packages in web or mobile) |
| Third-party SDK audit | PASS | Mobile: Expo modules, Supabase, Apple auth; no analytics/crash SDKs. Web: Supabase, tesseract.js |
| Vendor agreements (DPAs) | NOT VERIFIED | Accept Supabase and Vercel DPAs in their dashboards |
| Cross-border processing | PASS + LEGAL REVIEW | Disclosed (US). Québec Law 25 needs a transfer assessment if Québec users are targeted |
| Retention | PASS | Kept while account is open; deleted on deletion; backups expire |
| Access / portability | NEEDS ATTENTION | Access is by request (email). Add a "Download my data" export (CSV/JSON) — low effort, good practice |
| Correction | PASS | All data editable in-app |
| Other rights (opt-out of sale, profiling) | N/A | No sale, sharing, targeting or automated decisions |
| Deletion | PASS | In-app on iOS, Android, web + public page + email fallback |
| Deletion propagation | PASS | Every user table cascades from `auth.users` (verified via `pg_constraint`); no analytics or file storage to purge |
| Sensitive information | PASS | See §1 |
| Privacy contact | PASS | Email in policy; 30-day response committed |
| Breach response process | NEEDS ATTENTION | Write a one-page runbook: assess "real risk of significant harm", notify OPC and users, keep a breach record (PIPEDA requires the record for 24 months) |
| Privacy by design | PASS | RLS on every table; on-device OCR; OAuth only |

## 4. Children (§3C)

| Item | Status | Evidence / note |
|---|---|---|
| Audience and age eligibility | PASS | 13+, guardian consent under majority |
| Age screening | N/A | Not directed at children; proportionate not to add an age gate |
| Parental consent mechanism | N/A | No child-directed collection |
| Child data defaults / ads to minors | N/A | No ads, profiling or tracking for anyone |
| Age communicated accurately | PASS | Same age in Terms and Privacy Policy |
| Age threshold choice | LEGAL REVIEW | Confirm 13+ vs 18+ for a finance product (and App Store/Play age rating) |

## 5. Payments and business practices (§3D) — when Stripe launches

All `LATER` unless noted. Release blockers for the paid launch:

| Item | Status | Note |
|---|---|---|
| No hidden fees / transparent pricing | LATER | Show CAD total, taxes, billing period before checkout |
| Subscription and trial terms | LATER | Renewal frequency, trial length, post-trial price, before enrollment |
| Cancellation as easy as signup | LATER | Stripe Customer Portal link in Profile |
| Refund policy | LATER | Publish and match actual practice |
| Purchase confirmation | LATER | Confirmation screen + email receipt |
| Payment handling | LATER | Use Stripe Checkout / Elements; never store card data (keeps PCI scope at SAQ A) |
| App store purchase rules | LATER | Digital subscriptions sold **inside** the iOS/Android apps must use Apple/Google in-app purchase unless an allowed exception applies; plan for web-only purchase or IAP |
| Dark patterns, fake reviews, unsupported claims, false scarcity | PASS | None on the landing page; JSON-LD has no ratings. Recheck when marketing copy grows |

## 6. Email and messaging (§3E)

| Item | Status | Note |
|---|---|---|
| Message classification | N/A | App sends no email today (OAuth only; reminders are on-device notifications) |
| CASL consent, sender ID, unsubscribe | LATER | Required before any marketing or newsletter email. Stripe receipts are transactional |
| Preferences and suppression lists | LATER | With the first email provider |

## 7. Mobile platforms (§3F)

| Item | Status | Evidence / note |
|---|---|---|
| Store policy review | NOT VERIFIED | Recheck before each submission |
| App Store privacy labels | NOT VERIFIED | Should declare: name, email, user ID, financial info (user-entered), "not used for tracking" |
| Google Play Data safety | NOT VERIFIED | Needed for the Play listing; same categories, encrypted in transit, deletion available |
| Permissions requested in context | PASS | Photos only, with purpose string ("reads transaction screenshots you pick, on your device"); camera and mic disabled |
| Declining a permission | PASS | Import still works via CSV/OFX |
| Account creation → in-app deletion | PASS | Now on iOS **and** Android |
| Play: external deletion web page | PASS | `/delete-account` |
| In-app purchases | LATER | See §5 |
| Age rating | NOT VERIFIED | Check matches 13+ |
| Mobile build with today's changes | NEEDS ATTENTION | Android deletion + legal links reach phones only with new iOS/Android builds |

## 8. User-generated content (§3G) and AI (§3H)

| Item | Status | Note |
|---|---|---|
| Community rules, reporting, blocking, moderation, appeals, takedown | N/A | No sharing, messaging, posting or public content |
| AI disclosure, provider data terms, output verification | N/A | No AI features. OCR is local tesseract.js, not an AI service. **LATER** if AI categorisation or chat is added |

## 9. Intellectual property (§3I)

| Item | Status | Evidence / note |
|---|---|---|
| Fonts | PASS | Montserrat via `next/font/google` (SIL Open Font License) |
| Icons | PASS | lucide-react (ISC); Android mark from Simple Icons (CC0, noted in code) |
| App Store badge / Apple and Google marks | NEEDS ATTENTION | `appStore.png` is shown as a recoloured glyph. Apple's badge guidelines require the official, unmodified badge; same for Google Play once listed |
| Open-source licence notices | NOT VERIFIED | Generate a third-party notices list (e.g. `license-checker`) for the apps' About screen |
| BankingBook name and logo | LEGAL REVIEW | Consider a CIPO trademark search/registration before paid launch |
| Asset record | PASS | Asset sources noted in code comments |

## 10. Accessibility (§3J) — target WCAG 2.2 AA

| Item | Status | Evidence / note |
|---|---|---|
| Alt text | PASS | Logo and store images have alt; decorative icons `aria-hidden` |
| Semantic headings | PASS | Landing heading order fixed (h1 → h2 → h3) |
| Accessible names / roles | PASS | Profile tabs use `role="tab"`/`aria-selected`; icon buttons have `aria-label` |
| Language | PASS | `lang="en-CA"` |
| Contrast, keyboard-only, focus visibility, screen reader, reflow, reduced motion | NOT VERIFIED | Needs a manual pass (keyboard + VoiceOver/TalkBack) on sign-in, dashboard, add expense, import, delete account |

## 11. Security (§3K)

| Item | Status | Evidence / note |
|---|---|---|
| HTTPS | PASS | Vercel; HSTS header added |
| Authentication | PASS | Google/Apple OAuth via Supabase; no passwords stored |
| Server/database authorization | PASS | **RLS enabled on all 15 public tables**, every policy scoped to `auth.uid()`; `rls_auto_enable` event trigger turns RLS on for new tables |
| Input validation | PASS | DB check constraints (amounts ≥ 0, day 1–31, first-of-month); typed client |
| Injection/XSS/CSRF | PASS | Parameterised Supabase client; React escaping; JSON-LD escapes `<`; sign-out is POST |
| Rate limits / bot protection | NOT VERIFIED | Supabase Auth rate limits are on by default; review before paid launch |
| Secrets | PASS | Only the publishable key ships to clients; service keys not in the repo |
| Least privilege | PASS | `anon` has no EXECUTE on `delete_account`; trigger functions not callable |
| SECURITY DEFINER `delete_account` | PASS (accepted advisor warning) | Intentional self-delete; deletes only `auth.uid()`'s row; documented with `COMMENT ON FUNCTION` |
| Leaked-password protection | N/A (accepted advisor warning) | OAuth only, no passwords |
| MFA on admin accounts | NOT VERIFIED | Turn on MFA for Supabase, Vercel, Expo, Apple and Google developer accounts |
| Security headers | PASS | Added. **CSP:** NEEDS ATTENTION — add after testing tesseract.js CDN/WASM sources |
| Dependency vulnerabilities | NOT VERIFIED | Run `pnpm audit`; enable Dependabot |
| Backups and restore test | NOT VERIFIED | Check Supabase plan backup retention; do one restore drill |
| Monitoring / incident response | NEEDS ATTENTION | See breach runbook in §3 |

## Supabase advisors after this change

| Advisor | Before | After |
|---|---:|---:|
| Auth RLS initplan (WARN) | 17 | 0 |
| Unindexed foreign keys (INFO) | 10 | 0 |
| Unused index (INFO) | 0 | 10 — the new indexes; clears as queries use them. **Don't drop them** |
| SECURITY DEFINER executable (WARN) | 1 | 1 — accepted (account deletion) |
| Leaked password protection (WARN) | 1 | 1 — N/A (OAuth only) |

## Your next actions (outside the code)

1. **Search visibility:** verify `www.bankingbook.app` in Google Search Console and
   Bing Webmaster Tools and submit `https://www.bankingbook.app/sitemap.xml`.
2. **Mobile builds:** ship new iOS/Android builds so Android gets Delete Account and
   both apps show the Terms link.
3. **Lawyer review:** Terms, age threshold, cross-border wording, trademark.
4. **Accounts:** MFA everywhere; accept Supabase/Vercel DPAs.
5. **Before Stripe:** everything marked `LATER` in §2, §5 and §6, plus App Store IAP
   strategy, an updated Privacy Policy (Stripe as a provider) and updated store
   privacy labels.
