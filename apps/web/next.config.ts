import type { NextConfig } from "next";
import path from "node:path";
const config: NextConfig = {
  output: "standalone",
  // Isolated acceptance builds can coexist with the operator's running server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/api/pdf-renderer/render": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  turbopack: { root: path.resolve(__dirname) },
};
export default config;
