import { execFileSync } from "node:child_process";

export type ToolCategory = "image" | "video" | "audio" | "pdf" | "document" | "vector";

export interface PopularTool {
  id: string;
  title: string;
  description: string;
  category: ToolCategory;
  categoryLabel: string;
  from: string;
  to: string;
  converter: string;
  available: boolean;
  accentBg: string;
  accentText: string;
}

function hasBinary(cmd: string): boolean {
  try {
    execFileSync("which", [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const HAS_IMAGEMAGICK = hasBinary("magick") || hasBinary("convert");
const HAS_FFMPEG = hasBinary("ffmpeg");
const HAS_LIBREOFFICE = hasBinary("libreoffice") || hasBinary("soffice");
const HAS_PANDOC = hasBinary("pandoc");
const HAS_INKSCAPE = hasBinary("inkscape");
const HAS_PDFTOPS = hasBinary("pdftops");

export const ENGINE_AVAILABILITY: Record<string, boolean> = {
  imagemagick: HAS_IMAGEMAGICK,
  ffmpeg: HAS_FFMPEG,
  libreoffice: HAS_LIBREOFFICE,
  pandoc: HAS_PANDOC,
  inkscape: HAS_INKSCAPE,
  pdftops: HAS_PDFTOPS,
};

export const TOOL_CATEGORIES: { id: "all" | ToolCategory; label: string }[] = [
  { id: "all", label: "All Tools" },
  { id: "image", label: "Image" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
  { id: "pdf", label: "PDF" },
  { id: "document", label: "Documents" },
  { id: "vector", label: "Vector" },
];

export const POPULAR_TOOLS: PopularTool[] = [
  {
    id: "png-to-jpg",
    title: "PNG to JPG",
    description: "Compress PNG images into lightweight JPG files.",
    category: "image",
    categoryLabel: "Image",
    from: "png",
    to: "jpg",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-blue-50 dark:bg-blue-950/60",
    accentText: "text-blue-600 dark:text-blue-400",
  },
  {
    id: "jpg-to-png",
    title: "JPG to PNG",
    description: "Convert JPG photos into lossless PNG format.",
    category: "image",
    categoryLabel: "Image",
    from: "jpg",
    to: "png",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-blue-50 dark:bg-blue-950/60",
    accentText: "text-blue-600 dark:text-blue-400",
  },
  {
    id: "webp-to-png",
    title: "WebP to PNG",
    description: "Turn WebP images into widely supported PNGs.",
    category: "image",
    categoryLabel: "Image",
    from: "webp",
    to: "png",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-blue-50 dark:bg-blue-950/60",
    accentText: "text-blue-600 dark:text-blue-400",
  },
  {
    id: "png-to-webp",
    title: "PNG to WebP",
    description: "Shrink images for faster web loading times.",
    category: "image",
    categoryLabel: "Image",
    from: "png",
    to: "webp",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-blue-50 dark:bg-blue-950/60",
    accentText: "text-blue-600 dark:text-blue-400",
  },
  {
    id: "mp4-to-mp3",
    title: "MP4 to MP3",
    description: "Extract clear audio tracks from any MP4 video.",
    category: "audio",
    categoryLabel: "Audio",
    from: "mp4",
    to: "mp3",
    converter: "ffmpeg",
    available: HAS_FFMPEG,
    accentBg: "bg-amber-50 dark:bg-amber-950/60",
    accentText: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "mp4-to-gif",
    title: "MP4 to GIF",
    description: "Create looping animated GIFs from short clips.",
    category: "video",
    categoryLabel: "Video",
    from: "mp4",
    to: "gif",
    converter: "ffmpeg",
    available: HAS_FFMPEG,
    accentBg: "bg-indigo-50 dark:bg-indigo-950/60",
    accentText: "text-indigo-600 dark:text-indigo-400",
  },
  {
    id: "mov-to-mp4",
    title: "MOV to MP4",
    description: "Convert QuickTime videos for universal playback.",
    category: "video",
    categoryLabel: "Video",
    from: "mov",
    to: "mp4",
    converter: "ffmpeg",
    available: HAS_FFMPEG,
    accentBg: "bg-indigo-50 dark:bg-indigo-950/60",
    accentText: "text-indigo-600 dark:text-indigo-400",
  },
  {
    id: "webm-to-mp4",
    title: "WebM to MP4",
    description: "Re-encode browser recordings into standard MP4.",
    category: "video",
    categoryLabel: "Video",
    from: "webm",
    to: "mp4",
    converter: "ffmpeg",
    available: HAS_FFMPEG,
    accentBg: "bg-indigo-50 dark:bg-indigo-950/60",
    accentText: "text-indigo-600 dark:text-indigo-400",
  },
  {
    id: "wav-to-mp3",
    title: "WAV to MP3",
    description: "Reduce large WAV audio files into shareable MP3s.",
    category: "audio",
    categoryLabel: "Audio",
    from: "wav",
    to: "mp3",
    converter: "ffmpeg",
    available: HAS_FFMPEG,
    accentBg: "bg-amber-50 dark:bg-amber-950/60",
    accentText: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "png-to-ico",
    title: "PNG to ICO",
    description: "Generate multi-size favicon icons from PNG artwork.",
    category: "image",
    categoryLabel: "Image",
    from: "png",
    to: "ico",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-blue-50 dark:bg-blue-950/60",
    accentText: "text-blue-600 dark:text-blue-400",
  },
  {
    id: "jpg-to-pdf",
    title: "JPG to PDF",
    description: "Wrap photos and scans into clean PDF documents.",
    category: "pdf",
    categoryLabel: "PDF",
    from: "jpg",
    to: "pdf",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-rose-50 dark:bg-rose-950/60",
    accentText: "text-rose-600 dark:text-rose-400",
  },
  {
    id: "png-to-pdf",
    title: "PNG to PDF",
    description: "Export crisp screenshots and graphics to PDF.",
    category: "pdf",
    categoryLabel: "PDF",
    from: "png",
    to: "pdf",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-rose-50 dark:bg-rose-950/60",
    accentText: "text-rose-600 dark:text-rose-400",
  },
  {
    id: "svg-to-png",
    title: "SVG to PNG",
    description: "Rasterize scalable vector graphics into crisp PNGs.",
    category: "vector",
    categoryLabel: "Vector",
    from: "svg",
    to: "png",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-teal-50 dark:bg-teal-950/60",
    accentText: "text-teal-600 dark:text-teal-400",
  },
  {
    id: "pdf-to-png",
    title: "PDF to PNG",
    description: "Render PDF document pages into sharp PNG images.",
    category: "pdf",
    categoryLabel: "PDF",
    from: "pdf",
    to: "png",
    converter: "imagemagick",
    available: HAS_IMAGEMAGICK,
    accentBg: "bg-rose-50 dark:bg-rose-950/60",
    accentText: "text-rose-600 dark:text-rose-400",
  },
  {
    id: "m4a-to-mp3",
    title: "M4A to MP3",
    description: "Convert voice memos and M4A tracks to MP3.",
    category: "audio",
    categoryLabel: "Audio",
    from: "m4a",
    to: "mp3",
    converter: "ffmpeg",
    available: HAS_FFMPEG,
    accentBg: "bg-amber-50 dark:bg-amber-950/60",
    accentText: "text-amber-600 dark:text-amber-400",
  },
  {
    id: "docx-to-pdf",
    title: "DOCX to PDF",
    description: "Export Word documents to print-ready PDF files.",
    category: "document",
    categoryLabel: "Documents",
    from: "docx",
    to: "pdf",
    converter: "libreoffice",
    available: HAS_LIBREOFFICE,
    accentBg: "bg-emerald-50 dark:bg-emerald-950/60",
    accentText: "text-emerald-600 dark:text-emerald-400",
  },
];

export function isEngineAvailable(converterName: string): boolean {
  return Boolean(ENGINE_AVAILABILITY[converterName.toLowerCase()]);
}
