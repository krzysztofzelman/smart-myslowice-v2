import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { preserveSymlinks: true },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "^/api/aed/?(?:[?]|$)": {
        target: "http://127.0.0.1:5274",
        changeOrigin: true,
      },
      "^/api/water-level(?:/|\\?|$)": {
        target: "http://127.0.0.1:5274",
        changeOrigin: true,
      },
      "^/api/air-history(?:/|\\?|$)": {
        target: "http://127.0.0.1:5274",
        changeOrigin: true,
      },
      "^/api/air(?:/|\\?|$)": {
        target: "http://127.0.0.1:5274",
        changeOrigin: true,
      },
      "^/api/eco(?:/|\\?|$)": {
        target: "http://127.0.0.1:5274",
        changeOrigin: true,
      },
      "^/api/toilets(?:/|\\?|$)": {
        target: "http://127.0.0.1:5274",
        changeOrigin: true,
      },
      "^/api/weather(?:/|\\?|$)": {
        target: "http://127.0.0.1:5274",
        changeOrigin: true,
      },
    },
  },
});
