import { accessSync, constants } from "node:fs";
import path from "node:path";

import { getAllInputs, getAllTargets } from "../converters/main";

export type ToolCategory =
  | "image"
  | "video"
  | "audio"
  | "pdf"
  | "document"
  | "data"
  | "vector"
  | "ebook"
  | "3d";

export interface CatalogTool {
  id: string;
  title: string;
  description: string;
  category: ToolCategory;
  categoryLabel: string;
  from: string;
  to: string;
  converter: string;
  available: boolean;
}

const PATH_DIRS = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);

function hasBinary(cmd: string): boolean {
  for (const dir of PATH_DIRS) {
    try {
      accessSync(path.join(dir, cmd), constants.X_OK);
      return true;
    } catch {
      // keep checking
    }
  }
  return false;
}

const HAS_IMAGEMAGICK = hasBinary("magick") || hasBinary("convert");
const HAS_FFMPEG = hasBinary("ffmpeg");
const HAS_LIBREOFFICE = hasBinary("libreoffice") || hasBinary("soffice");
const HAS_PANDOC = hasBinary("pandoc");
const HAS_INKSCAPE = hasBinary("inkscape");
const HAS_PDFTOPS = hasBinary("pdftops");
const HAS_CALIBRE = hasBinary("ebook-convert");
const HAS_ASSIMP = hasBinary("assimp");
const HAS_DASEL = hasBinary("dasel");
const HAS_DJVU = hasBinary("ddjvu");
const HAS_VIPS = hasBinary("vips");
const HAS_LIBHEIF = hasBinary("heif-convert");
const HAS_LIBJXL = hasBinary("cjxl") || hasBinary("djxl");
const HAS_RESVG = hasBinary("resvg");
const HAS_POTRACE = hasBinary("potrace");
const HAS_VTRACER = hasBinary("vtracer");
const HAS_DVISVGM = hasBinary("dvisvgm");
const HAS_XELATEX = hasBinary("xelatex");
const HAS_MSGCONVERT = hasBinary("msgconvert");
const HAS_MARKITDOWN = hasBinary("markitdown");

export const ENGINE_AVAILABILITY: Record<string, boolean> = {
  builtin: true,
  imagemagick: HAS_IMAGEMAGICK,
  ffmpeg: HAS_FFMPEG,
  libreoffice: HAS_LIBREOFFICE,
  pandoc: HAS_PANDOC,
  inkscape: HAS_INKSCAPE,
  pdftops: HAS_PDFTOPS,
  calibre: HAS_CALIBRE,
  assimp: HAS_ASSIMP,
  dasel: HAS_DASEL,
  djvu: HAS_DJVU,
  vips: HAS_VIPS,
  libheif: HAS_LIBHEIF,
  libjxl: HAS_LIBJXL,
  resvg: HAS_RESVG,
  potrace: HAS_POTRACE,
  vtracer: HAS_VTRACER,
  dvisvgm: HAS_DVISVGM,
  xelatex: HAS_XELATEX,
  msgconvert: HAS_MSGCONVERT,
  markitdown: HAS_MARKITDOWN,
};

export function isEngineAvailable(converterName: string): boolean {
  return Boolean(ENGINE_AVAILABILITY[converterName.toLowerCase()]);
}

export const TOOL_CATEGORIES: { id: "all" | "ready" | ToolCategory; label: string }[] = [
  { id: "all", label: "All Tools" },
  { id: "ready", label: "Ready Now" },
  { id: "image", label: "Image" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
  { id: "pdf", label: "PDF" },
  { id: "document", label: "Documents" },
  { id: "data", label: "Data" },
  { id: "vector", label: "Vector" },
  { id: "ebook", label: "Ebook" },
  { id: "3d", label: "3D" },
];

const CATEGORY_LABELS: Record<ToolCategory, string> = {
  image: "Image",
  video: "Video",
  audio: "Audio",
  pdf: "PDF",
  document: "Documents",
  data: "Data",
  vector: "Vector",
  ebook: "Ebook",
  "3d": "3D",
};

const AUDIO_EXTS = new Set(["mp3", "wav", "m4a", "flac", "ogg", "aac", "wma", "opus", "aiff", "amr", "ac3", "mp2", "caf", "mka", "alac", "oga", "spx", "au", "pcm"]);
const VIDEO_EXTS = new Set(["mp4", "mov", "webm", "mkv", "avi", "flv", "wmv", "mpeg", "mpg", "m4v", "3gp", "ts", "mts", "m2ts", "ogv", "vob", "asf", "dv", "f4v", "rm", "rmvb", "swf"]);
const VECTOR_EXTS = new Set(["svg", "eps", "ps", "emf", "wmf", "ai", "cdr", "dxf", "fig", "cgm", "pdf"]);
const EBOOK_EXTS = new Set(["epub", "mobi", "azw3", "fb2", "lit", "lrf", "pdb", "pml", "rb", "snb", "tcr", "cbz", "cbr"]);
const THREE_D_EXTS = new Set(["obj", "stl", "gltf", "glb", "fbx", "dae", "ply", "3ds", "off", "x", "x3d", "3mf", "ase", "bvh", "smd", "ms3d", "lwo", "md5mesh"]);
const DATA_EXTS = new Set(["csv", "json", "yaml", "yml", "xml", "toml", "tsv", "ini", "sql", "jsonl", "ndjson"]);
const DOC_EXTS = new Set(["doc", "docx", "odt", "rtf", "txt", "md", "markdown", "html", "htm", "tex", "latex", "rst", "org", "asciidoc", "adoc", "typ", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "djvu", "msg", "eml", "vcf", "ics", "pages", "wps"]);
const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp", "tiff", "tif", "ico", "heic", "heif", "avif", "jxl", "psd", "tga", "pcx", "ppm", "pgm", "pbm", "pnm", "dds", "exr", "hdr", "jp2", "j2k", "cr2", "nef", "arw", "dng", "raw", "xcf", "pcx", "wbmp", "xbm", "xpm", "apng", "mng", "cur", "icns"]);

function classifyPair(from: string, to: string, converter: string): ToolCategory {
  if (to === "pdf" || from === "pdf") return "pdf";
  if (converter === "assimp" || THREE_D_EXTS.has(from) || THREE_D_EXTS.has(to)) return "3d";
  if (converter === "calibre" && (EBOOK_EXTS.has(from) || EBOOK_EXTS.has(to))) return "ebook";
  if (EBOOK_EXTS.has(from) || EBOOK_EXTS.has(to)) return "ebook";
  if (AUDIO_EXTS.has(to) || (AUDIO_EXTS.has(from) && !VIDEO_EXTS.has(to))) return "audio";
  if (VIDEO_EXTS.has(to) || VIDEO_EXTS.has(from)) return "video";
  if (converter === "dasel" || DATA_EXTS.has(from) || DATA_EXTS.has(to)) return "data";
  if (converter === "inkscape" || converter === "potrace" || converter === "vtracer" || converter === "resvg" || (VECTOR_EXTS.has(from) && from !== "pdf") || (VECTOR_EXTS.has(to) && to !== "pdf")) return "vector";
  if (IMAGE_EXTS.has(from) || IMAGE_EXTS.has(to)) return "image";
  if (DOC_EXTS.has(from) || DOC_EXTS.has(to)) return "document";
  return "document";
}

export const POPULAR_TOOLS: CatalogTool[] = [
  { id: "png-to-jpg", title: "PNG to JPG", description: "Compress PNG images into lightweight JPG files.", category: "image", categoryLabel: "Image", from: "png", to: "jpg", converter: "imagemagick", available: HAS_IMAGEMAGICK },
  { id: "jpg-to-png", title: "JPG to PNG", description: "Convert JPG photos into lossless PNG format.", category: "image", categoryLabel: "Image", from: "jpg", to: "png", converter: "imagemagick", available: HAS_IMAGEMAGICK },
  { id: "webp-to-png", title: "WebP to PNG", description: "Turn WebP images into widely supported PNGs.", category: "image", categoryLabel: "Image", from: "webp", to: "png", converter: "imagemagick", available: HAS_IMAGEMAGICK },
  { id: "png-to-webp", title: "PNG to WebP", description: "Shrink images for faster web loading times.", category: "image", categoryLabel: "Image", from: "png", to: "webp", converter: "imagemagick", available: HAS_IMAGEMAGICK },
  { id: "png-to-ico", title: "PNG to ICO", description: "Generate multi-size favicon icons from PNG artwork.", category: "image", categoryLabel: "Image", from: "png", to: "ico", converter: "imagemagick", available: HAS_IMAGEMAGICK },
  { id: "jpg-to-pdf", title: "JPG to PDF", description: "Wrap photos and scans into clean PDF documents.", category: "pdf", categoryLabel: "PDF", from: "jpg", to: "pdf", converter: "builtin", available: true },
  { id: "png-to-pdf", title: "PNG to PDF", description: "Export crisp screenshots and graphics to PDF.", category: "pdf", categoryLabel: "PDF", from: "png", to: "pdf", converter: "builtin", available: true },
  { id: "txt-to-pdf", title: "TXT to PDF", description: "Turn plain text notes into clean paginated PDFs.", category: "pdf", categoryLabel: "PDF", from: "txt", to: "pdf", converter: "builtin", available: true },
  { id: "mp4-to-mp3", title: "MP4 to MP3", description: "Extract clear audio tracks from any MP4 video.", category: "audio", categoryLabel: "Audio", from: "mp4", to: "mp3", converter: "ffmpeg", available: HAS_FFMPEG },
  { id: "mp4-to-gif", title: "MP4 to GIF", description: "Create looping animated GIFs from short clips.", category: "video", categoryLabel: "Video", from: "mp4", to: "gif", converter: "ffmpeg", available: HAS_FFMPEG },
  { id: "mov-to-mp4", title: "MOV to MP4", description: "Convert QuickTime videos for universal playback.", category: "video", categoryLabel: "Video", from: "mov", to: "mp4", converter: "ffmpeg", available: HAS_FFMPEG },
  { id: "webm-to-mp4", title: "WebM to MP4", description: "Re-encode browser recordings into standard MP4.", category: "video", categoryLabel: "Video", from: "webm", to: "mp4", converter: "ffmpeg", available: HAS_FFMPEG },
  { id: "wav-to-mp3", title: "WAV to MP3", description: "Reduce large WAV audio files into shareable MP3s.", category: "audio", categoryLabel: "Audio", from: "wav", to: "mp3", converter: "ffmpeg", available: HAS_FFMPEG },
  { id: "m4a-to-mp3", title: "M4A to MP3", description: "Convert voice memos and M4A tracks to MP3.", category: "audio", categoryLabel: "Audio", from: "m4a", to: "mp3", converter: "ffmpeg", available: HAS_FFMPEG },
  { id: "md-to-html", title: "Markdown to HTML", description: "Render Markdown documents into styled HTML pages.", category: "document", categoryLabel: "Documents", from: "md", to: "html", converter: "builtin", available: true },
  { id: "csv-to-json", title: "CSV to JSON", description: "Transform spreadsheets into clean JSON arrays.", category: "data", categoryLabel: "Data", from: "csv", to: "json", converter: "builtin", available: true },
];

// Curated format sets per engine to generate 1,500+ real, high-demand conversion pairs.
const PRIORITY_FORMATS: Record<string, string[]> = {
  builtin: ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tiff", "txt", "md", "html", "csv", "json"],
  imagemagick: ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tiff", "tif", "ico", "psd", "tga", "ppm", "pgm", "pbm", "pnm", "jp2", "pcx", "hdr", "exr", "dds", "xbm", "xpm", "wbmp", "apng", "mng", "avif"],
  ffmpeg: ["mp4", "mov", "webm", "mkv", "avi", "flv", "wmv", "mpeg", "mpg", "m4v", "3gp", "ts", "ogv", "vob", "gif", "mp3", "wav", "m4a", "flac", "ogg", "aac", "wma", "opus", "aiff", "ac3", "mp2", "oga"],
  libreoffice: ["docx", "doc", "odt", "rtf", "txt", "html", "xlsx", "xls", "ods", "csv", "pptx", "ppt", "odp", "pdf"],
  pandoc: ["md", "markdown", "html", "docx", "odt", "rtf", "txt", "tex", "rst", "org", "epub", "csv", "json", "pdf"],
  calibre: ["epub", "mobi", "azw3", "fb2", "lit", "lrf", "pdb", "txt", "html", "docx", "rtf", "pdf"],
  inkscape: ["svg", "eps", "ps", "emf", "wmf", "png", "pdf"],
  assimp: ["obj", "stl", "gltf", "glb", "fbx", "dae", "ply", "3ds", "off", "x3d", "3mf"],
  dasel: ["json", "yaml", "yml", "xml", "toml", "csv"],
  libheif: ["heic", "heif", "avif", "jpg", "png"],
  libjxl: ["jxl", "png", "jpg", "jpeg", "gif", "webp"],
  potrace: ["png", "bmp", "pnm", "svg", "eps", "pdf"],
  vtracer: ["png", "jpg", "bmp", "svg"],
};

let cachedCatalog: CatalogTool[] | null = null;

export function getFullToolCatalog(): CatalogTool[] {
  if (cachedCatalog) return cachedCatalog;

  const catalog: CatalogTool[] = [...POPULAR_TOOLS];
  const seen = new Set(catalog.map((t) => `${t.from}->${t.to}`));
  const allTargets = getAllTargets();

  const orderedEngines = [
    "builtin",
    "imagemagick",
    "ffmpeg",
    "libreoffice",
    "pandoc",
    "calibre",
    "inkscape",
    "assimp",
    "dasel",
    "libheif",
    "libjxl",
    "potrace",
    "vtracer",
    ...Object.keys(allTargets).filter((k) => !(k in PRIORITY_FORMATS)),
  ];

  const MAX_CATALOG_SIZE = 1800;

  for (const converter of orderedEngines) {
    if (catalog.length >= MAX_CATALOG_SIZE) break;
    const rawTargets = allTargets[converter];
    if (!rawTargets || rawTargets.length === 0) continue;
    const rawInputs = getAllInputs(converter);
    if (rawInputs.length === 0) continue;

    const preferred = PRIORITY_FORMATS[converter];
    const inputs = preferred
      ? rawInputs.filter((ext) => preferred.includes(ext.toLowerCase()))
      : rawInputs.slice(0, 12);
    const targets = preferred
      ? rawTargets.filter((ext) => preferred.includes(ext.toLowerCase()))
      : rawTargets.slice(0, 12);

    const available = isEngineAvailable(converter);

    for (const rawFrom of inputs) {
      if (catalog.length >= MAX_CATALOG_SIZE) break;
      const from = rawFrom.toLowerCase();
      for (const rawTo of targets) {
        if (catalog.length >= MAX_CATALOG_SIZE) break;
        const to = rawTo.toLowerCase();
        if (from === to) continue;
        // Skip IM6 PDF since builtin handles image->pdf
        if (converter === "imagemagick" && to === "pdf") continue;
        const key = `${from}->${to}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const category = classifyPair(from, to, converter);
        const fromUpper = from.toUpperCase();
        const toUpper = to.toUpperCase();

        catalog.push({
          id: `${from}-to-${to}`,
          title: `${fromUpper} to ${toUpper}`,
          description: `Convert ${fromUpper} files to ${toUpper} format using ${converter}.`,
          category,
          categoryLabel: CATEGORY_LABELS[category],
          from,
          to,
          converter,
          available,
        });
      }
    }
  }

  cachedCatalog = catalog;
  return catalog;
}

export function getCatalogStats() {
  const all = getFullToolCatalog();
  const ready = all.filter((t) => t.available).length;
  return { total: all.length, ready };
}

export function getToolCategoryAccent(category: ToolCategory): { bg: string; text: string } {
  switch (category) {
    case "image":
      return { bg: "bg-blue-50 dark:bg-blue-950/60", text: "text-blue-600 dark:text-blue-400" };
    case "video":
      return { bg: "bg-indigo-50 dark:bg-indigo-950/60", text: "text-indigo-600 dark:text-indigo-400" };
    case "audio":
      return { bg: "bg-amber-50 dark:bg-amber-950/60", text: "text-amber-600 dark:text-amber-400" };
    case "pdf":
      return { bg: "bg-rose-50 dark:bg-rose-950/60", text: "text-rose-600 dark:text-rose-400" };
    case "document":
      return { bg: "bg-emerald-50 dark:bg-emerald-950/60", text: "text-emerald-600 dark:text-emerald-400" };
    case "data":
      return { bg: "bg-teal-50 dark:bg-teal-950/60", text: "text-teal-600 dark:text-teal-400" };
    case "vector":
      return { bg: "bg-cyan-50 dark:bg-cyan-950/60", text: "text-cyan-600 dark:text-cyan-400" };
    case "ebook":
      return { bg: "bg-orange-50 dark:bg-orange-950/60", text: "text-orange-600 dark:text-orange-400" };
    case "3d":
      return { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-700 dark:text-slate-300" };
  }
}
