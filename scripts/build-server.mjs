import { build } from "esbuild";

await build({
  entryPoints: ["src/index.tsx"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: ["node22"],
  packages: "external",
  outfile: "dist/server.mjs",
  jsx: "automatic",
  jsxImportSource: "@kitajs/html",
  sourcemap: false,
  minify: false,
});

console.log("Server built: dist/server.mjs");
