import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/",
  plugins: [
    react(),
    VitePWA({
      injectRegister: "auto",
      manifest: {
        name: "Notara",
        short_name: "Notara",
        description: "Campus notices, all in one place.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#FAF9F7",
        theme_color: "#FAF9F7",
      },
    }),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
});
