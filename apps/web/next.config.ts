import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Compile the workspace packages (shipped as TS source) from this app.
  transpilePackages: ["@budgetbee/core", "@budgetbee/ui"],
};

export default nextConfig;
