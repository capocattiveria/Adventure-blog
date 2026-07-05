import type { NextConfig } from "next";

// next/image needs the backend's origin allow-listed to load post images
// served from UPLOADS_DIR (see backend/internal/server/server.go).
const apiUrl = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080");
const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(apiUrl.hostname);

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      {
        protocol: apiUrl.protocol.replace(":", "") as "http" | "https",
        hostname: apiUrl.hostname,
        port: apiUrl.port,
      },
    ],
    // the SSRF guard against private/loopback upstreams only matters once
    // frontend and backend live on different-trust hosts; in local dev
    // (NEXT_PUBLIC_API_URL=http://localhost:8080) they're the same host by design.
    dangerouslyAllowLocalIP: isLoopback,
  },
};

export default nextConfig;
