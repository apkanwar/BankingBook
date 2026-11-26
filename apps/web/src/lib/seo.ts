import type { Metadata } from "next";

/** Production origin. The apex (bankingbook.app) 308-redirects here. */
export const SITE_URL = "https://www.bankingbook.app";
export const SITE_NAME = "BankingBook";
export const COMPANY = "RezPoint Inc.";
export const CONTACT_EMAIL = "atinderpaulk@rezpoint.xyz";
export const APP_STORE_ID = "6783594825";
export const APP_STORE_URL = `https://apps.apple.com/us/app/banking-book/id${APP_STORE_ID}`;

export const SITE_DESCRIPTION =
  "Zero-based budgeting for Canadians. Give every dollar a job, import CSV or " +
  "OFX exports from your bank, track TFSA and FHSA room, and plan payment " +
  "plans - on the web, iPhone and Android.";

export const SHARE_IMAGE_ALT = "BankingBook - Zero-based budgeting for Canadians";

/** Public, indexable pages: the sitemap reads this. */
export const PUBLIC_PAGES = [
  { path: "/", changeFrequency: "monthly", priority: 1 },
  { path: "/privacy-policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/delete-account", changeFrequency: "yearly", priority: 0.2 },
] as const;

/**
 * Metadata for a public page. Open Graph and Twitter are merged shallowly in
 * Next (a page's `openGraph` replaces the layout's), so every page passes the
 * full set here rather than relying on the root layout's.
 */
export function pageMetadata({
  title,
  description,
  path,
}: {
  /** Page title; the root layout's template appends " | BankingBook". */
  title?: string;
  description: string;
  path: string;
}): Metadata {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} - Zero-Based Budgeting for Canadians`;
  // A page's own `openGraph` also drops the image the root opengraph-image
  // file would add, so name the shared card explicitly.
  const image = { url: "/opengraph-image", width: 1200, height: 630, alt: SHARE_IMAGE_ALT };
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_CA",
      url: path,
      title: fullTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ ...image, url: "/twitter-image" }],
    },
  };
}
