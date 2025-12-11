import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable standalone output for Docker deployment
  output: "standalone",

  // Unblock production builds even if ESLint has errors.
  // We'll fix lint issues separately.
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
