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

await build({
  entryPoints: ["src/client/stats.tsx"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  jsx: "automatic",
  jsxImportSource: "react",
  minify: true,
  define: {
    "process.env.NODE_ENV": '"production"',
  },
  outfile: "public/stats.js",
});

await build({
  entryPoints: ["src/client/firebaseAuth.ts"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  minify: true,
  define: {
    "process.env.NODE_ENV": '"production"',
  },
  outfile: "public/firebaseAuth.js",
});

console.log("Client scripts built.");
