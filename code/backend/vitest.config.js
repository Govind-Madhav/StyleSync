import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    exclude: ["auth-engine/**", "node_modules/**"],
    environment: "node",
    globals: true,
  },
});
