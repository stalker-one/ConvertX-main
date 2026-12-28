import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const pkg = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));
const version = process.env.RELEASE_VERSION?.replace(/^v/, "") || pkg.version || "1.0.0";
const tag = `v${version}`;
const repository = process.env.GITHUB_REPOSITORY
  ? `https://github.com/${process.env.GITHUB_REPOSITORY}`
  : "https://github.com/stalker-one/ConvertX-main";

const outDir = path.join(rootDir, "dist-release");
const stageName = `convertx-${tag}-web-desktop-mobile`;
const stageDir = path.join(outDir, stageName);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });

const entriesToCopy = [
  "package.json",
  ".env.example",
  "Dockerfile",
  "compose.yaml",
  "LICENSE",
  "README.md",
  "CHANGELOG.md",
  "RELEASE_NOTES.md",
  "tsconfig.json",
  "postcss.config.js",
  "scripts",
  "src",
  "public",
];

for (const entry of entriesToCopy) {
  const srcPath = path.join(rootDir, entry);
  if (!existsSync(srcPath)) continue;
  cpSync(srcPath, path.join(stageDir, entry), { recursive: true });
}

const tarName = `${stageName}.tar.gz`;
const tarPath = path.join(outDir, tarName);
execFileSync("tar", ["-czf", tarPath, "-C", outDir, stageName], { stdio: "inherit" });

const archives = [tarName];

try {
  execFileSync("which", ["zip"], { stdio: "ignore" });
  const zipName = `${stageName}.zip`;
  const zipPath = path.join(outDir, zipName);
  execFileSync("zip", ["-rq", zipPath, stageName], { cwd: outDir, stdio: "inherit" });
  archives.push(zipName);
} catch {
  // zip CLI may not be installed in minimal containers; tar.gz is always produced.
}

const sha256File = (filePath) => {
  const hash = createHash("sha256");
  hash.update(readFileSync(filePath));
  return hash.digest("hex");
};

const assetDetails = archives.map((name) => {
  const fullPath = path.join(outDir, name);
  return {
    name,
    sizeBytes: statSync(fullPath).size,
    sha256: sha256File(fullPath),
  };
});

const manifest = {
  name: "ConvertX",
  package: pkg.name,
  version,
  tag,
  channel: "stable",
  releaseDate: new Date().toISOString().slice(0, 10),
  description: pkg.description,
  license: "AGPL-3.0",
  runtime: "Node.js 22 + Fastify",
  platforms: ["Web", "Desktop PWA", "Mobile PWA", "Docker"],
  repository,
  releasesUrl: `${repository}/releases`,
  assets: assetDetails,
};

writeFileSync(path.join(outDir, "release-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

const checksumLines = [
  ...assetDetails.map((a) => `${a.sha256}  ${a.name}`),
  `${sha256File(path.join(outDir, "release-manifest.json"))}  release-manifest.json`,
];
writeFileSync(path.join(outDir, "SHA256SUMS.txt"), `${checksumLines.join("\n")}\n`);

// Clean up staging folder so dist-release only holds distributable files.
rmSync(stageDir, { recursive: true, force: true });

console.log(`Packaged ${tag} into dist-release/:`, readdirSync(outDir).sort().join(", "));
