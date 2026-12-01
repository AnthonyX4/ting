import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same alias as tsconfig.json's "paths", so tests can import "@/lib/…".
    alias: { "@": import.meta.dirname },
  },
  test: {
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**", "sandbox/**", "experiments/**"],
  },
});
