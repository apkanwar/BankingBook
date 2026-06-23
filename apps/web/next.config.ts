import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Compile the workspace packages (shipped as TS source) from this app.
  transpilePackages: ["@bankingbook/core", "@bankingbook/ui"],
};

export default nextConfig;
