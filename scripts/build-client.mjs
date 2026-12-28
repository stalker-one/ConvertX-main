import { build } from "esbuild";

await build({
  entryPoints: ["public/script.ts", "public/results.ts", "public/history.ts", "public/pwa.ts"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  minify: true,
  outdir: "public",
});

console.log("Client scripts built.");
