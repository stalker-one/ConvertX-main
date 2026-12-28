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
const version = process.env.RELEASE_VERSION?.replace(/^v/, "") || pkg.version || "1.1.0";
const tag = `v${version}`;
const liveUrl =
  process.env.LIVE_APP_URL ||
  "https://ais-pre-gjmhee2oenecbqmoh45r3h-252091851421.asia-southeast1.run.app";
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
  "apps",
];

for (const entry of entriesToCopy) {
  const srcPath = path.join(rootDir, entry);
  if (!existsSync(srcPath)) continue;
  cpSync(srcPath, path.join(stageDir, entry), { recursive: true });
}

const tarName = `${stageName}.tar.gz`;
const tarPath = path.join(outDir, tarName);
execFileSync("tar", ["-czf", tarPath, "-C", outDir, stageName], { stdio: "inherit" });

const generatedFiles = [tarName];

try {
  execFileSync("which", ["zip"], { stdio: "ignore" });
  const zipName = `${stageName}.zip`;
  const zipPath = path.join(outDir, zipName);
  execFileSync("zip", ["-rq", zipPath, stageName], { cwd: outDir, stdio: "inherit" });
  generatedFiles.push(zipName);
} catch {
  // zip CLI may not be installed in minimal containers; tar.gz is always produced.
}

// Build real installable iOS Web Clip configuration profile (.mobileconfig) pointing to liveUrl.
const iosIconPath = path.join(rootDir, "public", "apple-touch-icon.png");
if (existsSync(iosIconPath)) {
  const iconBase64 = readFileSync(iosIconPath).toString("base64");
  const iconLines = iconBase64.match(/.{1,76}/g)?.join("\n        ") || iconBase64;
  const mobileConfigName = `convertx-${tag}-ios.mobileconfig`;
  const safeUrl = liveUrl
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const mobileConfigXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>
      <key>Icon</key>
      <data>
        ${iconLines}
      </data>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>ConvertX</string>
      <key>PayloadDescription</key>
      <string>Install ConvertX ${tag} on your Home Screen.</string>
      <key>PayloadDisplayName</key>
      <string>ConvertX Web Clip</string>
      <key>PayloadIdentifier</key>
      <string>app.convertx.converter.webclip</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>4B4D9EC0-2B63-42E8-B454-1E9F4E35D6AD</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${safeUrl}</string>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Adds the ConvertX file converter app icon directly to your iPhone or iPad Home Screen.</string>
  <key>PayloadDisplayName</key>
  <string>ConvertX ${tag}</string>
  <key>PayloadIdentifier</key>
  <string>app.convertx.converter.profile</string>
  <key>PayloadOrganization</key>
  <string>ConvertX</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>8C4E7312-A9F5-4D2B-9E3A-6F1C9B2D4E77</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
  writeFileSync(path.join(outDir, mobileConfigName), mobileConfigXml);
  generatedFiles.push(mobileConfigName);
}

const sha256File = (filePath) => {
  const hash = createHash("sha256");
  hash.update(readFileSync(filePath));
  return hash.digest("hex");
};

const assetDetails = generatedFiles.map((name) => {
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
  liveUrl,
  license: "AGPL-3.0",
  runtime: "Node.js 22 + Fastify",
  platforms: ["Web", "Windows", "Android", "iOS", "Linux", "Docker"],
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

rmSync(stageDir, { recursive: true, force: true });

console.log(`Packaged ${tag} into dist-release/:`, readdirSync(outDir).sort().join(", "));
