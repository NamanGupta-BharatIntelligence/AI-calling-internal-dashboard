import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Dev only: lets the ngrok tunnel reach the dev server's HMR/font endpoints. Hostname only, no scheme or port.
  // A free ngrok URL changes each time you start ngrok, so update this line (or use ngrok's one free static domain).
  allowedDevOrigins: ["e42a-157-20-14-50.ngrok-free.app"],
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
