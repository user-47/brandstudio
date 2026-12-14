import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Resolve the "@/…" imports the app uses (tsconfig paths), and let tests load server modules.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/empty.ts", import.meta.url)),
    },
  },
});
