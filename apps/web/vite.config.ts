import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

function computeStlAssetsHash(): string {
  const modelsDir = path.resolve(__dirname, "public/models");
  if (!fs.existsSync(modelsDir)) return "v1";
  const files = fs
    .readdirSync(modelsDir)
    .filter((f) => f.toLowerCase().endsWith(".stl"))
    .sort();
  if (files.length === 0) return "v1";
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update(fs.readFileSync(path.join(modelsDir, file)));
  }
  return hash.digest("hex").slice(0, 10);
}

const stlAssetsHash = computeStlAssetsHash();

export default defineConfig({
  plugins: [react()],
  define: {
    __STL_ASSETS_HASH__: JSON.stringify(stlAssetsHash),
  },
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4000",
        changeOrigin: true,
      },
    },
  },
});
