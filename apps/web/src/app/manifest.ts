import type { MetadataRoute } from "next";
import { brand } from "@bankingbook/ui";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} - Zero-Based Budgeting`,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#F9FAFB",
    theme_color: brand.DEFAULT,
    lang: "en-CA",
    categories: ["finance", "productivity"],
    icons: [{ src: "/icon.png", sizes: "256x256", type: "image/png" }],
  };
}
