import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/** Crawl the public pages; keep crawlers out of the signed-in app and auth. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/auth/",
        "/dashboard",
        "/expenses",
        "/income",
        "/investments",
        "/plans",
        "/profile",
        "/yearly",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
