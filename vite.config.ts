import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    tanstackStart({ server: { entry: "server" } }),
    nitro({
      preset: "cloudflare_module",
      compatibilityDate: "2026-12-09",
      cloudflare: { deployConfig: true, nodeCompat: true },
    }),
    react(),
    tailwindcss(),
  ],
});
