import type { Metadata, Viewport } from "next";
import { Montserrat } from "next/font/google";
import { brand } from "@bankingbook/ui";
import {
  APP_STORE_ID,
  COMPANY,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} - Zero-Based Budgeting for Canadians`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: "finance",
  keywords: [
    "zero-based budgeting",
    "budget app Canada",
    "budgeting app",
    "TFSA contribution room",
    "FHSA contribution room",
    "savings goal",
    "expense tracker",
    "CSV OFX import",
  ],
  authors: [{ name: COMPANY }],
  creator: COMPANY,
  publisher: COMPANY,
  formatDetection: { telephone: false },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_CA",
    url: "/",
    title: `${SITE_NAME} - Zero-Based Budgeting for Canadians`,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} - Zero-Based Budgeting for Canadians`,
    description: SITE_DESCRIPTION,
  },
  // Safari on iPhone shows an "Open in the App Store" banner.
  itunes: { appId: APP_STORE_ID },
  appleWebApp: { title: SITE_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: brand.DEFAULT,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-CA"
      className={`${montserrat.variable} h-full bg-background text-ink antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
