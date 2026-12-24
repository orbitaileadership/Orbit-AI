import { defineConfig } from "vitest/config";

// Lets tests use the "@/..." imports set up in tsconfig.json.
export default defineConfig({ resolve: { tsconfigPaths: true } });
