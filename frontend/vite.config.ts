import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // Dedicated port for LOKA (5173 is often taken by other local projects).
    port: 5180,
    strictPort: true,
  },
});
