const { execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const MAX_INPUT_BYTES = 200 * 1024 * 1024;
const COMMAND_TIMEOUT_MS = 180_000;

const ALLOWED_EXT_RE = /^[a-z0-9]{1,10}$/;

const VIDEO_EXTS = new Set([
  "mp4",
  "mov",
  "webm",
  "mkv",
  "avi",
  "flv",
  "wmv",
  "mpeg",
  "mpg",
  "m4v",
  "3gp",
  "ts",
  "ogv",
  "vob",
  "gif",
]);

const AUDIO_EXTS = new Set([
  "mp3",
  "wav",
  "m4a",
  "flac",
  "ogg",
  "aac",
  "wma",
  "opus",
  "aiff",
  "ac3",
  "mp2",
  "oga",
]);

const MIME_BY_EXT = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  flv: "video/x-flv",
  wmv: "video/x-ms-wmv",
  mpeg: "video/mpeg",
  mpg: "video/mpeg",
  m4v: "video/x-m4v",
  "3gp": "video/3gpp",
  ts: "video/mp2t",
  ogv: "video/ogg",
  vob: "video/mpeg",
  gif: "image/gif",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  flac: "audio/flac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  aac: "audio/aac",
  wma: "audio/x-ms-wma",
  opus: "audio/opus",
  aiff: "audio/aiff",
  ac3: "audio/ac3",
  mp2: "audio/mpeg",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  bmp: "image/bmp",
  ico: "image/x-icon",
  tiff: "image/tiff",
  tif: "image/tiff",
  avif: "image/avif",
  svg: "image/svg+xml",
  pdf: "application/pdf",
};

function findExecutableOnPath(names) {
  const pathEnv = process.env.PATH || "";
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts =
    process.platform === "win32"
      ? (process.env.PATHEXT || ".EXE;.CMD;.BAT").split(";").filter(Boolean)
      : [""];

  for (const name of names) {
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir, name + ext);
        try {
          fs.accessSync(candidate, process.platform === "win32" ? fs.constants.F_OK : fs.constants.X_OK);
          const stat = fs.statSync(candidate);
          if (stat.isFile()) return candidate;
        } catch {
          // Continue scanning PATH.
        }
      }
    }
  }
  return null;
}

function detectEngines() {
  const ffmpegBin = findExecutableOnPath(["ffmpeg"]);
  const magickBin = findExecutableOnPath(["magick", "convert"]);
  return {
    ffmpeg: Boolean(ffmpegBin),
    imagemagick: Boolean(magickBin),
    ffmpegBin,
    magickBin,
  };
}

function sanitizeExt(ext) {
  const clean = String(ext || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  return ALLOWED_EXT_RE.test(clean) ? clean : "";
}

function sanitizeStem(fileName) {
  const base = path.basename(String(fileName || "converted"));
  const dot = base.lastIndexOf(".");
  const rawStem = dot > 0 ? base.slice(0, dot) : base;
  const cleaned = rawStem
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 100);
  return cleaned || "converted";
}

function runCommand(bin, args) {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      {
        timeout: COMMAND_TIMEOUT_MS,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (err, _stdout, stderr) => {
        if (err) {
          const detail = String(stderr || err.message || "Conversion failed")
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(-3)
            .join(" ");
          const error = new Error(detail.slice(0, 220) || "Conversion failed.");
          error.code = err.code;
          reject(error);
          return;
        }
        resolve();
      },
    );
  });
}

function buildFfmpegArgs(inputPath, outputPath, fromExt, toExt, preset = "primary") {
  const base = ["-y", "-hide_banner", "-loglevel", "error", "-i", inputPath];

  if (toExt === "gif") {
    if (preset === "fallback") {
      return [...base, "-vf", "fps=10,scale=480:-2:flags=lanczos", outputPath];
    }
    return [
      ...base,
      "-vf",
      "fps=12,scale=640:-2:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse",
      outputPath,
    ];
  }

  if (toExt === "webm") {
    if (preset === "fallback") {
      return [
        ...base,
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-c:v",
        "libvpx",
        "-b:v",
        "1M",
        "-c:a",
        "libvorbis",
        "-q:a",
        "4",
        outputPath,
      ];
    }
    return [
      ...base,
      "-vf",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:v",
      "libvpx-vp9",
      "-crf",
      "34",
      "-b:v",
      "0",
      "-deadline",
      "realtime",
      "-cpu-used",
      "6",
      "-row-mt",
      "1",
      "-c:a",
      "libopus",
      "-b:a",
      "128k",
      outputPath,
    ];
  }

  if (toExt === "mp4" || toExt === "mov" || toExt === "m4v") {
    return [
      ...base,
      "-vf",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outputPath,
    ];
  }

  if (toExt === "3gp") {
    if (AUDIO_EXTS.has(fromExt)) {
      return [...base, "-vn", "-c:a", "aac", "-ar", "22050", "-ac", "1", "-b:a", "64k", outputPath];
    }
    return [
      ...base,
      "-vf",
      "scale=352:288",
      "-c:v",
      "mpeg4",
      "-c:a",
      "aac",
      "-ar",
      "22050",
      "-ac",
      "1",
      "-b:a",
      "64k",
      outputPath,
    ];
  }

  if (toExt === "mpeg" || toExt === "mpg") {
    return [...base, "-c:v", "mpeg2video", "-q:v", "5", "-c:a", "mp2", "-b:a", "192k", outputPath];
  }

  if (toExt === "mp3") {
    return [...base, "-vn", "-c:a", "libmp3lame", "-q:a", "2", outputPath];
  }

  if (toExt === "m4a" || toExt === "aac") {
    return [...base, "-vn", "-c:a", "aac", "-b:a", "192k", outputPath];
  }

  if (toExt === "wav") {
    return [...base, "-vn", "-c:a", "pcm_s16le", outputPath];
  }

  if (toExt === "flac") {
    return [...base, "-vn", "-c:a", "flac", outputPath];
  }

  if (toExt === "ogg" || toExt === "oga") {
    return [...base, "-vn", "-c:a", "libvorbis", "-q:a", "4", outputPath];
  }

  if (toExt === "opus") {
    return [...base, "-vn", "-c:a", "libopus", "-b:a", "128k", outputPath];
  }

  return [...base, outputPath];
}

async function convertBuffer({ fileName, base64Data, from, to }) {
  const fromExt = sanitizeExt(from || path.extname(String(fileName || "")).slice(1));
  const toExt = sanitizeExt(to);
  if (!fromExt || !toExt) {
    return { ok: false, error: "Invalid source or target file format." };
  }
  if (typeof base64Data !== "string" || !base64Data.length) {
    return { ok: false, error: "Input file data is empty." };
  }

  const inputBuffer = Buffer.from(base64Data, "base64");
  if (!inputBuffer.length || inputBuffer.length > MAX_INPUT_BYTES) {
    return {
      ok: false,
      error: `Input file exceeds the ${Math.round(MAX_INPUT_BYTES / (1024 * 1024))} MB desktop local limit.`,
    };
  }

  const engines = detectEngines();
  const isMedia = VIDEO_EXTS.has(fromExt) || VIDEO_EXTS.has(toExt) || AUDIO_EXTS.has(fromExt) || AUDIO_EXTS.has(toExt);
  const outStem = sanitizeStem(fileName);
  const outFileName = `${outStem}.${toExt}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "convertx-"));

  try {
    const inputPath = path.join(tmpDir, `input.${fromExt}`);
    const outputPath = path.join(tmpDir, `output.${toExt}`);
    const resolvedInput = path.resolve(inputPath);
    const resolvedOutput = path.resolve(outputPath);
    const safePrefix = path.resolve(tmpDir) + path.sep;
    if (!resolvedInput.startsWith(safePrefix) || !resolvedOutput.startsWith(safePrefix)) {
      return { ok: false, error: "Invalid temporary file path." };
    }

    fs.writeFileSync(resolvedInput, inputBuffer);

    let usedEngine = "";
    if (isMedia) {
      if (!engines.ffmpegBin) {
        return {
          ok: false,
          error: `FFmpeg is not installed on this computer. Install FFmpeg to convert .${fromExt.toUpperCase()} → .${toExt.toUpperCase()} offline.`,
        };
      }
      if (AUDIO_EXTS.has(fromExt) && (toExt === "gif" || (VIDEO_EXTS.has(toExt) && toExt !== "3gp"))) {
        return {
          ok: false,
          error: `Audio-only input (.${fromExt.toUpperCase()}) cannot be converted to .${toExt.toUpperCase()}.`,
        };
      }
      try {
        await runCommand(engines.ffmpegBin, buildFfmpegArgs(resolvedInput, resolvedOutput, fromExt, toExt, "primary"));
      } catch (firstErr) {
        if (toExt === "webm" || toExt === "gif") {
          await runCommand(engines.ffmpegBin, buildFfmpegArgs(resolvedInput, resolvedOutput, fromExt, toExt, "fallback"));
        } else {
          throw firstErr;
        }
      }
      usedEngine = "FFmpeg (local)";
    } else if (engines.magickBin) {
      try {
        await runCommand(engines.magickBin, [resolvedInput, resolvedOutput]);
      } catch (err) {
        if (err.code === "ENOENT") {
          const fallbackBin = findExecutableOnPath(["convert"]);
          if (!fallbackBin) throw err;
          await runCommand(fallbackBin, [resolvedInput, resolvedOutput]);
        } else {
          throw err;
        }
      }
      usedEngine = "ImageMagick (local)";
    } else {
      return {
        ok: false,
        error: `Install ImageMagick or FFmpeg locally to convert .${fromExt.toUpperCase()} → .${toExt.toUpperCase()}.`,
      };
    }

    if (!fs.existsSync(resolvedOutput)) {
      return { ok: false, error: "Conversion finished without creating an output file." };
    }
    const outputBuffer = fs.readFileSync(resolvedOutput);
    if (!outputBuffer.length) {
      return { ok: false, error: "Conversion produced an empty output file." };
    }

    return {
      ok: true,
      fileName: outFileName,
      mimeType: MIME_BY_EXT[toExt] || "application/octet-stream",
      base64Data: outputBuffer.toString("base64"),
      engine: usedEngine,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Local conversion failed.",
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup issues.
    }
  }
}

module.exports = {
  detectEngines,
  convertBuffer,
};
