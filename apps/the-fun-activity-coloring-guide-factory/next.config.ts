import type { NextConfig } from "next";
import pkg from "./package.json";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["sharp"],
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
