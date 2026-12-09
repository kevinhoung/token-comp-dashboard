import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Served at https://kevinhoung.com/tokendash. Keep equal to BASE_PATH in lib/base-path.ts (checked by a test).
  basePath: "/tokendash",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
