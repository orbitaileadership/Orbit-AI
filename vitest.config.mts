import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)), "server-only": fileURLToPath(new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url)) } },
  test: { environment: "node", env: { SINGLE_AI_CHATS_ENABLED: "on" }, exclude: [...configDefaults.exclude, "scripts/feedback/**", ".feedback-runs/**"] },
});
