import type { NextConfig } from "next";

// Stops `next dev` from adding its own upgrade instructions to AGENTS.md.
const nextConfig: NextConfig = { experimental: { agentUpgrade: false } };

export default nextConfig;
