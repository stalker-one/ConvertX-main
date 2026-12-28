# ConvertX v1.1.0

Fast, private file converter packaged for **Web, Windows, Android, iOS, Linux, and Docker** with zero external API keys required.

**Live Web App:** https://ais-pre-gjmhee2oenecbqmoh45r3h-252091851421.asia-southeast1.run.app

## Application Details

- **Application:** ConvertX
- **Version:** `1.1.0` (Stable)
- **Release Date:** 2026-12-28
- **Platforms:** Web Browser, Windows (`.exe` Setup & Portable), Android (`.apk`), iOS (`.mobileconfig`), Linux (`.AppImage` & `.deb`), Docker
- **Runtime:** Node.js 22 + Fastify + TypeScript
- **Conversion Catalog:** 1,800+ searchable conversion tools across 9 categories
- **License:** AGPL-3.0
- **Repository:** https://github.com/stalker-one/ConvertX-main

## Downloads (All Platforms)

| Platform | Asset | Notes |
| --- | --- | --- |
| **Windows Installer** | `convertx-v1.1.0-windows-setup.exe` | Full Windows x64 installer with Desktop & Start Menu shortcuts |
| **Windows Portable** | `convertx-v1.1.0-windows-portable.exe` | Run instantly without installing |
| **Android Mobile** | `convertx-v1.1.0-android.apk` | Installable Android app with file picker & download manager support |
| **iOS Mobile (iPhone/iPad)** | `convertx-v1.1.0-ios.mobileconfig` | Tap to install full-screen ConvertX Home Screen app icon |
| **Linux Desktop** | `convertx-v1.1.0-linux-x86_64.AppImage` / `.deb` | Portable AppImage & Debian/Ubuntu package |
| **Web / Self-Host Bundle** | `convertx-v1.1.0-web-desktop-mobile.zip` / `.tar.gz` | Complete runnable Node.js + PWA application bundle |
| **Verification** | `release-manifest.json` & `SHA256SUMS.txt` | Full release metadata and SHA-256 checksums |

## What's New in v1.1.0

- **Native Windows & Linux Desktop Apps:** Electron-based desktop installers (`.exe` setup, `.exe` portable, `.AppImage`, `.deb`) wrapping the live ConvertX URL with native downloads, offline retry screen, and hardened sandboxed security.
- **Native Android App (`.apk`):** Built-in WebView shell with multi-file upload picker, `DownloadManager` integration saving converted files straight to Downloads, offline fallback, and hardware back navigation.
- **iOS Home Screen Profile (`.mobileconfig`):** One-tap installable Apple Web Clip profile with embedded high-res app icon launching ConvertX full screen.
- **Smart Release Downloads in Update Modal:** The desktop and mobile **App Info & Update Modal** now displays labeled platform downloads (Windows, Android, iOS, Linux) directly fetched from GitHub Releases.

## Previous Highlights (v1.0.0)

- **1,800+ Conversion Tools Catalog** with instant search, category tabs, **Ready Now** filter, and pagination.
- **Zero-API-Key Built-In Converter** (`pdf-lib`) for images/text/Markdown to PDF and CSV ↔ JSON, alongside FFmpeg and ImageMagick.
- **Installable PWA & Dark Mode** with responsive UI and live service worker updates.

## Quick Start

### Open Live App
Visit https://ais-pre-gjmhee2oenecbqmoh45r3h-252091851421.asia-southeast1.run.app in any browser, or install one of the platform downloads above.

### Run Locally (Node.js 22+)
```bash
npm install
npm run build
npm start
```
