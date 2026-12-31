import { accessSync, constants } from "node:fs";
import path from "node:path";

import ffmpegStaticPath from "ffmpeg-static";
import sharp from "sharp";

const COMMON_BIN_DIRS = ["/usr/local/bin", "/usr/bin", "/bin", "/opt/homebrew/bin"];

function getSearchDirs(): string[] {
  const fromEnv = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  return Array.from(new Set([...fromEnv, ...COMMON_BIN_DIRS]));
}

function isExecutable(filePath: string): boolean {
  try {
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function findExecutable(names: string[]): string | null {
  const dirs = getSearchDirs();
  for (const name of names) {
    for (const dir of dirs) {
      const candidate = path.join(dir, name);
      if (isExecutable(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

/**
 * Resolves a working FFmpeg binary:
 * 1. Explicit FFMPEG_PATH env override
 * 2. Bundled ffmpeg-static binary (FFmpeg 7.x, works even on minimal Cloud Run containers)
 * 3. System ffmpeg on PATH or standard bin directories
 */
export function resolveFfmpegBin(): string | null {
  const envPath = process.env.FFMPEG_PATH?.trim();
  if (envPath && isExecutable(envPath)) {
    return envPath;
  }
  if (typeof ffmpegStaticPath === "string" && ffmpegStaticPath && isExecutable(ffmpegStaticPath)) {
    return ffmpegStaticPath;
  }
  return findExecutable(["ffmpeg"]);
}

export function resolveMagickBin(): string | null {
  return findExecutable(["magick", "convert"]);
}

const SHARP_SUPPORTED_OUTPUTS = new Set(["png", "jpg", "jpeg", "webp", "avif", "tiff", "tif", "gif"]);

export function canSharpConvertOutput(targetExt: string): boolean {
  return SHARP_SUPPORTED_OUTPUTS.has(targetExt.toLowerCase());
}

/**
 * Converts raster/vector (SVG) images purely via Sharp/libvips (no system ImageMagick needed).
 */
export async function convertImageWithSharp(
  inputPath: string,
  outputPath: string,
  convertTo: string,
): Promise<void> {
  const fmt = convertTo.toLowerCase();
  let pipeline = sharp(inputPath, { animated: fmt === "gif" || fmt === "webp" }).rotate();

  switch (fmt) {
    case "jpg":
    case "jpeg":
      pipeline = pipeline.flatten({ background: { r: 255, g: 255, b: 255 } }).jpeg({ quality: 90 });
      break;
    case "png":
      pipeline = pipeline.png();
      break;
    case "webp":
      pipeline = pipeline.webp({ quality: 88 });
      break;
    case "avif":
      pipeline = pipeline.avif({ quality: 60 });
      break;
    case "tif":
    case "tiff":
      pipeline = pipeline.tiff();
      break;
    case "gif":
      pipeline = pipeline.gif();
      break;
    default:
      throw new Error(`Unsupported Sharp output format: ${fmt}`);
  }

  await pipeline.toFile(outputPath);
}

export async function convertImageToPngBufferWithSharp(inputPath: string): Promise<Uint8Array> {
  const buffer = await sharp(inputPath).rotate().png().toBuffer();
  return new Uint8Array(buffer);
}
