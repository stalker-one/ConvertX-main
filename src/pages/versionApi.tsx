import type { FastifyInstance } from "fastify";

import { description, version as rawVersion } from "../../package.json";
import { getCatalogStats } from "../helpers/popularTools";

const REPO_SLUG = "stalker-one/ConvertX-main";
const REPO_URL = `https://github.com/${REPO_SLUG}`;
const RELEASES_URL = `${REPO_URL}/releases`;
const GITHUB_LATEST_API = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const CURRENT_VERSION = (rawVersion || "1.1.0").replace(/^v/, "");
const LIVE_APP_URL =
  process.env.LIVE_APP_URL ||
  "https://ais-pre-gjmhee2oenecbqmoh45r3h-252091851421.asia-southeast1.run.app";
const RELEASE_DATE = "2026-12-28";
const CACHE_TTL_MS = 5 * 60 * 1000;

interface ReleaseAsset {
  name: string;
  sizeBytes: number;
  downloadUrl: string;
}

interface CachedReleaseCheck {
  checkedAt: number;
  githubStatus: "ok" | "no_releases" | "unavailable";
  latestVersion: string;
  latestTag: string;
  latestReleaseName: string;
  latestReleaseUrl: string;
  latestPublishedAt: string | null;
  latestNotes: string;
  assets: ReleaseAsset[];
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  body?: string;
  assets?: Array<{
    name?: string;
    size?: number;
    browser_download_url?: string;
  }>;
}

const HIGHLIGHTS = [
  "Windows desktop installers (Setup & Portable .exe) and Linux AppImage / .deb packages",
  "Installable Android APK with native file picker and download manager support",
  "One-tap iOS Home Screen Web Clip profile (.mobileconfig) with embedded app icon",
  "1,800+ searchable conversion tools across 9 categories with zero API keys required",
  "Responsive desktop & mobile Update Center with live GitHub Release downloads",
];

let cachedCheck: CachedReleaseCheck | null = null;

function parseSemver(input: string): [number, number, number] {
  const cleaned = input.trim().replace(/^v/i, "").split("-")[0] ?? "";
  const parts = cleaned.split(".").map((n) => Number.parseInt(n, 10));
  return [
    Number.isFinite(parts[0]) ? (parts[0] ?? 0) : 0,
    Number.isFinite(parts[1]) ? (parts[1] ?? 0) : 0,
    Number.isFinite(parts[2]) ? (parts[2] ?? 0) : 0,
  ];
}

function isNewerVersion(candidate: string, current: string): boolean {
  const [cMaj, cMin, cPat] = parseSemver(candidate);
  const [curMaj, curMin, curPat] = parseSemver(current);
  if (cMaj !== curMaj) return cMaj > curMaj;
  if (cMin !== curMin) return cMin > curMin;
  return cPat > curPat;
}

function sanitizeNotes(body?: string): string {
  if (!body) return "";
  return body
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#>*_`]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 600);
}

async function fetchLatestRelease(force: boolean): Promise<CachedReleaseCheck> {
  const now = Date.now();
  if (!force && cachedCheck && now - cachedCheck.checkedAt < CACHE_TTL_MS) {
    return cachedCheck;
  }

  try {
    const res = await fetch(GITHUB_LATEST_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `ConvertX/${CURRENT_VERSION}`,
      },
      signal: AbortSignal.timeout(3000),
    });

    if (res.status === 404) {
      cachedCheck = {
        checkedAt: now,
        githubStatus: "no_releases",
        latestVersion: CURRENT_VERSION,
        latestTag: `v${CURRENT_VERSION}`,
        latestReleaseName: `ConvertX v${CURRENT_VERSION}`,
        latestReleaseUrl: RELEASES_URL,
        latestPublishedAt: RELEASE_DATE,
        latestNotes: "",
        assets: [],
      };
      return cachedCheck;
    }

    if (!res.ok) {
      throw new Error(`GitHub API responded with ${res.status}`);
    }

    const data = (await res.json()) as GitHubReleaseResponse;
    const latestTag = data.tag_name?.trim() || `v${CURRENT_VERSION}`;
    const latestVersion = latestTag.replace(/^v/i, "");
    const assets: ReleaseAsset[] = (data.assets ?? [])
      .filter((a): a is { name: string; size?: number; browser_download_url: string } =>
        Boolean(a.name && a.browser_download_url),
      )
      .slice(0, 12)
      .map((a) => ({
        name: a.name,
        sizeBytes: typeof a.size === "number" ? a.size : 0,
        downloadUrl: a.browser_download_url,
      }));

    cachedCheck = {
      checkedAt: now,
      githubStatus: "ok",
      latestVersion,
      latestTag,
      latestReleaseName: data.name?.trim() || `ConvertX ${latestTag}`,
      latestReleaseUrl: data.html_url || RELEASES_URL,
      latestPublishedAt: data.published_at || null,
      latestNotes: sanitizeNotes(data.body),
      assets,
    };
    return cachedCheck;
  } catch {
    return (
      cachedCheck ?? {
        checkedAt: now,
        githubStatus: "unavailable",
        latestVersion: CURRENT_VERSION,
        latestTag: `v${CURRENT_VERSION}`,
        latestReleaseName: `ConvertX v${CURRENT_VERSION}`,
        latestReleaseUrl: RELEASES_URL,
        latestPublishedAt: RELEASE_DATE,
        latestNotes: "",
        assets: [],
      }
    );
  }
}

export async function versionApiRoutes(fastify: FastifyInstance) {
  fastify.get<{ Querystring: { force?: string } }>("/api/version", async (req, reply) => {
    const force = req.query.force === "1" || req.query.force === "true";
    const latest = await fetchLatestRelease(force);
    const stats = getCatalogStats();
    const updateAvailable =
      latest.githubStatus === "ok" && isNewerVersion(latest.latestVersion, CURRENT_VERSION);

    return reply.header("Cache-Control", "no-store").send({
      name: "ConvertX",
      version: CURRENT_VERSION,
      tag: `v${CURRENT_VERSION}`,
      channel: "stable",
      releaseDate: RELEASE_DATE,
      description,
      repository: REPO_URL,
      releasesUrl: RELEASES_URL,
      liveUrl: LIVE_APP_URL,
      githubStatus: latest.githubStatus,
      updateAvailable,
      latestVersion: latest.latestVersion,
      latestTag: latest.latestTag,
      latestReleaseName: latest.latestReleaseName,
      latestReleaseUrl: latest.latestReleaseUrl,
      latestPublishedAt: latest.latestPublishedAt,
      latestNotes: latest.latestNotes,
      assets: latest.assets,
      checkedAt: new Date(latest.checkedAt).toISOString(),
      appDetails: {
        toolsTotal: stats.total,
        toolsReady: stats.ready,
        platforms: ["Web", "Windows", "Android", "iOS", "Linux"],
        runtime: "Node.js 22 + Fastify",
        license: "AGPL-3.0",
      },
      highlights: HIGHLIGHTS,
    });
  });
}
