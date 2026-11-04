import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BankingBook - Zero-Based Budgeting for Canadians",
  description:
    "Plan every dollar with the zero-based method. Web, iOS, and Android.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${montserrat.variable} h-full bg-background text-ink antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
