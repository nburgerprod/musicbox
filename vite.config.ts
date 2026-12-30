import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  server: { port: 5173, strictPort: true },
  test: { include: ["tests/**/*.test.ts"] },
  plugins: [react()],
});
