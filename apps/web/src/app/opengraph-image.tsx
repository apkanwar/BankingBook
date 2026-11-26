import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { brand, colors } from "@bankingbook/ui";
import { SHARE_IMAGE_ALT } from "@/lib/seo";

// The card shown when a BankingBook link is shared (iMessage, Slack, X, …).
// Generated once at build time.
export const alt = SHARE_IMAGE_ALT;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  // process.cwd() is the Next project directory (apps/web).
  const logo = await readFile(join(process.cwd(), "public/logo.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: brand[50],
          borderBottom: `24px solid ${brand.DEFAULT}`,
        }}
      >
        {/* logo.png is 1061×238 */}
        <img src={logoSrc} width={424} height={95} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 700,
              color: colors.brandDark,
              letterSpacing: -2,
              lineHeight: 1.05,
            }}
          >
            Tell every dollar where to go.
          </div>
          <div style={{ marginTop: 28, fontSize: 34, color: colors.gray[600] }}>
            Zero-based budgeting for Canadians · Web, iPhone & Android
          </div>
        </div>
      </div>
    ),
    size,
  );
}
