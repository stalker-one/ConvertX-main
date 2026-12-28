# ConvertX v1.0.0

Fast, private file converter packaged for **Web, Desktop, and Mobile (PWA)** with zero external API keys required.

## Application Details

- **Application:** ConvertX
- **Version:** `1.0.0` (Stable)
- **Release Date:** 2026-12-28
- **Platforms:** Web Browser, Desktop App (Installable PWA), Mobile App (iOS & Android PWA), Docker (`linux/amd64`)
- **Runtime:** Node.js 22 + Fastify + TypeScript
- **Conversion Catalog:** 1,800+ searchable conversion tools across 9 categories (Image, Video, Audio, PDF, Documents, Data, Vector, Ebook, 3D)
- **License:** AGPL-3.0
- **Repository:** https://github.com/stalker-one/ConvertX-main

## Highlights in v1.0.0

- **1,800+ Conversion Tools Catalog:** Instant multi-word search, category tabs, **Ready Now** local filter, and smooth paginated loading (`Load more tools`). Clicking any card pre-loads the workbench with the matching file filter and target format.
- **Zero-API-Key Built-In Converter:** Pure JavaScript `pdf-lib` engine supports JPG/PNG/WebP/GIF/BMP/TIFF/TXT/MD to PDF, Markdown to HTML/TXT, TXT to HTML, HTML to TXT, and CSV ↔ JSON directly out of the box, alongside FFmpeg and ImageMagick.
- **Desktop & Mobile App Packaging (PWA):** Full Web App Manifest, custom SVG & PNG app icons (including maskable & Apple touch icons), app shortcuts, offline fallback page, and native install prompts for desktop browsers, Android, and iOS Safari.
- **App Info & Update Center:** Responsive update modal (bottom sheet on mobile, centered dialog on desktop) that shows version details, release highlights, platform info, service worker reload updates, and live checks against GitHub Releases.
- **Modern Responsive UI & Dark Mode:** Clean single-workspace layout supporting light and dark themes with zero pop-up browser alerts or confirms.
- **Node.js 22 & CI/CD Workflows:** Updated Dockerfile and GitHub Actions workflows for linting, building, Docker image publishing to `ghcr.io`, and automated versioned GitHub Releases with SHA-256 checksums.

## Release Assets

| Asset | Purpose |
| --- | --- |
| `convertx-v1.0.0-web-desktop-mobile.tar.gz` | Complete runnable application bundle (source + compiled client assets + manifest) |
| `convertx-v1.0.0-web-desktop-mobile.zip` | Portable ZIP archive for Windows, macOS, and Linux |
| `release-manifest.json` | Structured application metadata, version, platforms, and asset checksums |
| `SHA256SUMS.txt` | SHA-256 integrity checksums for verifying downloaded archives |

## Quick Start

### Run Locally (Node.js 22+)
```bash
npm install
npm run build
npm start
```
Then open `http://localhost:3000`. Use **Install App** in the header/footer (or **Share → Add to Home Screen** on iOS Safari) to install on desktop or mobile.

### Run with Docker
```bash
docker pull ghcr.io/stalker-one/convertx-main:latest
docker run -p 3000:3000 ghcr.io/stalker-one/convertx-main:latest
```
