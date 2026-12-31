import fs from "node:fs";
import path from "node:path";

import db from "../db/db";
import { MAX_CONVERT_PROCESS } from "../helpers/env";
import {
  normalizeFiletype,
  normalizeOutputFiletype,
  splitFileName,
} from "../helpers/normalizeFiletype";
import { convert as convertassimp, properties as propertiesassimp } from "./assimp";
import { convert as convertBuiltin, properties as propertiesBuiltin } from "./builtin";
import { convert as convertCalibre, properties as propertiesCalibre } from "./calibre";
import { convert as convertDasel, properties as propertiesDasel } from "./dasel";
import { convert as convertDjvu, properties as propertiesDjvu } from "./djvu";
import { convert as convertDvisvgm, properties as propertiesDvisvgm } from "./dvisvgm";
import { convert as convertFFmpeg, properties as propertiesFFmpeg } from "./ffmpeg";
import {
  convert as convertGraphicsmagick,
  properties as propertiesGraphicsmagick,
} from "./graphicsmagick";
import { convert as convertImagemagick, properties as propertiesImagemagick } from "./imagemagick";
import { convert as convertInkscape, properties as propertiesInkscape } from "./inkscape";
import { convert as convertLibheif, properties as propertiesLibheif } from "./libheif";
import { convert as convertLibjxl, properties as propertiesLibjxl } from "./libjxl";
import { convert as convertLibreOffice, properties as propertiesLibreOffice } from "./libreoffice";
import { convert as convertMarkitdown, properties as propertiesMarkitdown } from "./markitdown";
import { convert as convertMsgconvert, properties as propertiesMsgconvert } from "./msgconvert";
import { convert as convertOnlyoffice, properties as propertiesOnlyoffice } from "./onlyoffice";
import { convert as convertOxidocs, properties as propertiesOxidocs } from "./oxidocs";
import { convert as convertPandoc, properties as propertiesPandoc } from "./pandoc";
import { convert as convertPdftops, properties as propertiesPdftops } from "./pdftops";
import { convert as convertPotrace, properties as propertiesPotrace } from "./potrace";
import { convert as convertresvg, properties as propertiesresvg } from "./resvg";
import { convert as convertVcf, properties as propertiesVcf } from "./vcf";
import { convert as convertImage, properties as propertiesImage } from "./vips";
import { convert as convertVtracer, properties as propertiesVtracer } from "./vtracer";
import { convert as convertxelatex, properties as propertiesxelatex } from "./xelatex";

// This should probably be reconstructed so that the functions are not imported instead the functions hook into this to make the converters more modular

const properties: Record<
  string,
  {
    properties: {
      from: Record<string, string[]>;
      to: Record<string, string[]>;
      options?: Record<
        string,
        Record<
          string,
          {
            description: string;
            type: string;
            default: number;
          }
        >
      >;
    };
    converter: (
      filePath: string,
      fileType: string,
      convertTo: string,
      targetPath: string,

      options?: unknown,
    ) => unknown;
  }
> = {
  // Pure Node.js engine for PDF, Markdown, HTML, CSV, JSON (no API keys or missing binaries)
  builtin: {
    properties: propertiesBuiltin,
    converter: convertBuiltin,
  },
  // Prioritize Inkscape for EMF files as it handles them better than ImageMagick
  inkscape: {
    properties: propertiesInkscape,
    converter: convertInkscape,
  },
  libjxl: {
    properties: propertiesLibjxl,
    converter: convertLibjxl,
  },
  resvg: {
    properties: propertiesresvg,
    converter: convertresvg,
  },
  vips: {
    properties: propertiesImage,
    converter: convertImage,
  },
  libheif: {
    properties: propertiesLibheif,
    converter: convertLibheif,
  },
  xelatex: {
    properties: propertiesxelatex,
    converter: convertxelatex,
  },
  // djvu before calibre so the dedicated ddjvu converter wins for DjVu files
  djvu: {
    properties: propertiesDjvu,
    converter: convertDjvu,
  },
  calibre: {
    properties: propertiesCalibre,
    converter: convertCalibre,
  },
  dasel: {
    properties: propertiesDasel,
    converter: convertDasel,
  },
  libreoffice: {
    properties: propertiesLibreOffice,
    converter: convertLibreOffice,
  },
  onlyoffice: {
    properties: propertiesOnlyoffice,
    converter: convertOnlyoffice,
  },
  oxidocs: {
    properties: propertiesOxidocs,
    converter: convertOxidocs,
  },
  pandoc: {
    properties: propertiesPandoc,
    converter: convertPandoc,
  },
  msgconvert: {
    properties: propertiesMsgconvert,
    converter: convertMsgconvert,
  },
  dvisvgm: {
    properties: propertiesDvisvgm,
    converter: convertDvisvgm,
  },
  ffmpeg: {
    properties: propertiesFFmpeg,
    converter: convertFFmpeg,
  },
  imagemagick: {
    properties: propertiesImagemagick,
    converter: convertImagemagick,
  },
  graphicsmagick: {
    properties: propertiesGraphicsmagick,
    converter: convertGraphicsmagick,
  },
  assimp: {
    properties: propertiesassimp,
    converter: convertassimp,
  },
  potrace: {
    properties: propertiesPotrace,
    converter: convertPotrace,
  },
  vtracer: {
    properties: propertiesVtracer,
    converter: convertVtracer,
  },
  vcf: {
    properties: propertiesVcf,
    converter: convertVcf,
  },
  markitDown: {
    properties: propertiesMarkitdown,
    converter: convertMarkitdown,
  },
  pdftops: {
    properties: propertiesPdftops,
    converter: convertPdftops,
  },
};

function chunks<T>(arr: T[], size: number): T[][] {
  if (size <= 0) {
    return [arr];
  }
  return Array.from({ length: Math.ceil(arr.length / size) }, (_: T, i: number) =>
    arr.slice(i * size, i * size + size),
  );
}

export async function handleConvert(
  fileNames: string[],
  userUploadsDir: string,
  userOutputDir: string,
  convertTo: string,
  converterName: string,
  jobId: { value?: string | undefined },
) {
  const query = db.query(
    "INSERT INTO file_names (job_id, file_name, output_file_name, status) VALUES (?1, ?2, ?3, ?4)",
  );

  for (const chunk of chunks(fileNames, MAX_CONVERT_PROCESS)) {
    const toProcess: Promise<string>[] = [];
    for (const fileName of chunk) {
      const filePath = `${userUploadsDir}${fileName}`;
      const { filetype: fileTypeOrig, stem: fileStem } = parseFileName(fileName);
      const fileType = normalizeFiletype(fileTypeOrig);
      const newFileExt = normalizeOutputFiletype(convertTo);
      const newFileName =
        fileTypeOrig === "" ? `${fileName}.${newFileExt}` : `${fileStem}.${newFileExt}`;
      const targetPath = `${userOutputDir}${newFileName}`;
      toProcess.push(
        new Promise((resolve, reject) => {
          mainConverter(filePath, fileType, convertTo, targetPath, {}, converterName)
            .then((r) => {
              if (jobId.value) {
                const dir = path.dirname(targetPath);
                const parsed = path.parse(targetPath);

                const outputFiles = fs
                  .readdirSync(dir)
                  .filter((f) => {
                    if (f === parsed.base) {
                      return true;
                    }

                    return (
                      f.startsWith(`${parsed.name}-`) &&
                      f.endsWith(parsed.ext) &&
                      /^\d+$/.test(f.slice(parsed.name.length + 1, -parsed.ext.length))
                    );
                  })
                  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

                if (outputFiles.length > 0) {
                  for (const outputFile of outputFiles) {
                    query.run(jobId.value, fileName, outputFile, r);
                  }
                } else {
                  query.run(jobId.value, fileName, newFileName, r);
                }
              }
              resolve(r);
            })
            .catch((c) => reject(c instanceof Error ? c : new Error(String(c))));
        }),
      );
    }
    await Promise.all(toProcess);
  }
}

const VIDEO_ROUTE_EXTS = new Set([
  "mp4",
  "webm",
  "mkv",
  "mov",
  "avi",
  "flv",
  "wmv",
  "m4v",
  "m2v",
  "mpeg",
  "mpg",
  "3gp",
  "3g2",
  "ts",
  "ogv",
  "vob",
]);

const IMAGE_FALLBACK_ENGINES = new Set(["graphicsmagick", "vips", "resvg", "libheif", "libjxl"]);

const FRIENDLY_ENGINE_NAMES: Record<string, string> = {
  soffice: "LibreOffice",
  libreoffice: "LibreOffice",
  pandoc: "Pandoc",
  inkscape: "Inkscape",
  pdftops: "Poppler (pdftops)",
  "ebook-convert": "Calibre",
  assimp: "Assimp",
  dasel: "Dasel",
  ddjvu: "DjVuLibre",
  vips: "libvips",
  "heif-convert": "libheif",
  cjxl: "libjxl",
  djxl: "libjxl",
  resvg: "resvg",
  potrace: "Potrace",
  vtracer: "vtracer",
  dvisvgm: "dvisvgm",
  xelatex: "XeLaTeX",
  msgconvert: "msgconvert",
  markitdown: "MarkItDown",
  x2t: "OnlyOffice",
  oxidocs: "OxiDocs",
  gm: "GraphicsMagick",
  ffmpeg: "FFmpeg",
  magick: "ImageMagick",
  convert: "ImageMagick",
};

function formatFailureReason(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const spawnMatch = raw.match(/spawn\s+([^\s]+)\s+ENOENT/i);
  if (spawnMatch && spawnMatch[1]) {
    const label = FRIENDLY_ENGINE_NAMES[spawnMatch[1]] ?? spawnMatch[1];
    return `Requires ${label} (not installed on this server). Use Ready Now tools or Desktop app.`;
  }
  const cleaned = raw
    .replace(/\/[^\s"']+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Failed, check logs";
  return `Failed: ${cleaned.slice(0, 120)}`;
}

async function mainConverter(
  inputFilePath: string,
  fileTypeOriginal: string,
  convertTo: string,
  targetPath: string,
  options?: unknown,
  converterName?: string,
) {
  const fileType = normalizeFiletype(fileTypeOriginal);

  let converterFunc: (typeof properties)["libjxl"]["converter"] | undefined;

  if (converterName === "imagemagick" && convertTo === "pdf") {
    converterFunc = properties.builtin?.converter;
    converterName = "builtin";
  } else if (
    converterName === "imagemagick" &&
    (VIDEO_ROUTE_EXTS.has(fileType) || VIDEO_ROUTE_EXTS.has(convertTo))
  ) {
    converterFunc = properties.ffmpeg?.converter;
    converterName = "ffmpeg";
  } else if (converterName) {
    converterFunc = properties[converterName]?.converter;
  } else {
    // Iterate over each converter in properties
    for (const name in properties) {
      const converterObj = properties[name];

      if (!converterObj) {
        break;
      }

      for (const key in converterObj.properties.from) {
        if (
          converterObj?.properties?.from[key]?.includes(fileType) &&
          converterObj?.properties?.to[key]?.some(
            (target) => normalizeFiletype(target) === convertTo,
          )
        ) {
          converterFunc = converterObj.converter;
          converterName = name;
          break;
        }
      }
      if (converterFunc) {
        break;
      }
    }
  }

  if (!converterFunc) {
    console.log(`No available converter supports converting from ${fileType} to ${convertTo}.`);
    return "File type not supported";
  }

  try {
    const result = await converterFunc(inputFilePath, fileType, convertTo, targetPath, options);

    console.log(
      `Converted ${inputFilePath} from ${fileType} to ${convertTo} successfully using ${converterName}.`,
      result,
    );

    if (typeof result === "string") {
      return result;
    }

    return "Done";
  } catch (error) {
    const isEnoent =
      (error as NodeJS.ErrnoException)?.code === "ENOENT" ||
      /ENOENT/i.test(error instanceof Error ? error.message : String(error ?? ""));

    // Automatically fall back to ImageMagick/Sharp or builtin PDF when optional image tools are absent
    if (isEnoent && converterName && IMAGE_FALLBACK_ENGINES.has(converterName)) {
      const fallbackName = convertTo === "pdf" ? "builtin" : "imagemagick";
      const fallbackFunc = properties[fallbackName]?.converter;
      if (fallbackFunc) {
        try {
          const fallbackResult = await fallbackFunc(
            inputFilePath,
            fileType,
            convertTo,
            targetPath,
            options,
          );
          console.log(
            `Converted ${inputFilePath} via fallback ${fallbackName} (missing ${converterName}).`,
          );
          return typeof fallbackResult === "string" ? fallbackResult : "Done";
        } catch (fallbackErr) {
          console.error(`Fallback ${fallbackName} also failed:`, fallbackErr);
          return formatFailureReason(fallbackErr);
        }
      }
    }

    console.error(
      `Failed to convert ${inputFilePath} from ${fileType} to ${convertTo} using ${converterName}.`,
      error,
    );
    return formatFailureReason(error);
  }
}

const possibleTargets: Record<string, Record<string, string[]>> = {};

for (const converterName in properties) {
  const converterProperties = properties[converterName]?.properties;

  if (!converterProperties) continue;

  for (const key in converterProperties.from) {
    const fromList = converterProperties.from[key];
    const toList = converterProperties.to[key];

    if (!fromList || !toList) continue;

    for (const ext of fromList) {
      if (!possibleTargets[ext]) possibleTargets[ext] = {};

      if (!possibleTargets[ext][converterName]) {
        possibleTargets[ext][converterName] = [...toList];
      } else {
        possibleTargets[ext][converterName] = [
          ...new Set([...possibleTargets[ext][converterName], ...toList]),
        ];
      }
    }
  }
}

export const getPossibleTargets = (from: string): Record<string, string[]> => {
  const fromClean = normalizeFiletype(from);
  const raw = possibleTargets[fromClean] || {};
  if (!VIDEO_ROUTE_EXTS.has(fromClean) || !raw.ffmpeg || !raw.imagemagick) {
    return raw;
  }
  const ffmpegSet = new Set(raw.ffmpeg.map((t) => normalizeFiletype(t)));
  const filteredMagick = raw.imagemagick.filter(
    (t) => !VIDEO_ROUTE_EXTS.has(normalizeFiletype(t)) && !ffmpegSet.has(normalizeFiletype(t)),
  );
  const ordered: Record<string, string[]> = { ffmpeg: raw.ffmpeg };
  for (const [key, val] of Object.entries(raw)) {
    if (key === "ffmpeg") continue;
    if (key === "imagemagick") {
      if (filteredMagick.length > 0) ordered[key] = filteredMagick;
      continue;
    }
    ordered[key] = val;
  }
  return ordered;
};

export const getEnginePairs = (converter: string): { from: string; to: string }[] => {
  const converterProperties = properties[converter]?.properties;
  if (!converterProperties) return [];
  const pairs: { from: string; to: string }[] = [];
  for (const key in converterProperties.from) {
    const fromList = converterProperties.from[key] ?? [];
    const toList = converterProperties.to[key] ?? [];
    for (const from of fromList) {
      for (const to of toList) {
        pairs.push({ from, to });
      }
    }
  }
  return pairs;
};

const possibleInputs: string[] = [];
for (const converterName in properties) {
  const converterProperties = properties[converterName]?.properties;

  if (!converterProperties) continue;

  for (const key in converterProperties.from) {
    for (const extension of converterProperties.from[key] ?? []) {
      if (!possibleInputs.includes(extension)) {
        possibleInputs.push(extension);
      }
    }
  }
}
possibleInputs.sort();

/**
 * Splits a file name into filetype and stem using the registered input extensions, so compound
 * formats like "nii.gz" resolve to "nii.gz" instead of just "gz".
 */
export const parseFileName = (fileName: string): { filetype: string; stem: string } =>
  splitFileName(fileName, possibleInputs);

const allTargets: Record<string, string[]> = {};

for (const converterName in properties) {
  const converterProperties = properties[converterName]?.properties;

  if (!converterProperties) continue;

  const targets = new Set<string>();
  for (const key in converterProperties.to) {
    for (const ext of converterProperties.to[key] || []) {
      targets.add(ext);
    }
  }
  allTargets[converterName] = Array.from(targets);
}

export const getTargetsForConverter = (converter: string): string[] => {
  return allTargets[converter] || [];
};

export const getAllTargets = () => {
  return allTargets;
};

const allInputs: Record<string, string[]> = {};
for (const converterName in properties) {
  const converterProperties = properties[converterName]?.properties;

  if (!converterProperties) continue;

  const inputs = new Set<string>();
  for (const key in converterProperties.from) {
    for (const ext of converterProperties.from[key] || []) {
      inputs.add(ext);
    }
  }
  allInputs[converterName] = Array.from(inputs);
}

export const getAllInputs = (converter: string) => {
  return allInputs[converter] || [];
};

/**
 * @internal For testing only. Do not use in production.
 * Tests need direct access to cover all branches of converter discovery and chunking logic.
 */
export { chunks, mainConverter };
