import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Dev only: lets this ngrok tunnel reach the dev server's HMR/font endpoints. Hostname only, no scheme or port.
  // Update when ngrok assigns a different temporary hostname.
  allowedDevOrigins: ["josef-spiry-overply.ngrok-free.dev"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
