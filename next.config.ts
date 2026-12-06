import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return nextConfig;
  const gateway = process.env.MOCHI_DEV_GATEWAY || "http://127.0.0.1:18765";
  return {
    ...nextConfig,
    output: undefined,
    trailingSlash: false,
    async rewrites() {
      return [
        { source: "/api/:path*", destination: gateway + "/api/:path*" },
        { source: "/dashboard/:action(login|logout|verify|publish|reset|preset|create-project|use-project|setup-recommend|setup-approve)", destination: gateway + "/dashboard/:action" },
      ];
    },
  };
}
