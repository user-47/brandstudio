import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Brand data lives on disk in Phase 1 (data/brands); never bundle it.
  outputFileTracingExcludes: { "*": ["./data/**/*"] },
};

export default nextConfig;
