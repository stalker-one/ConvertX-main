import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { convertImageToPngBufferWithSharp } from "../helpers/binaries";

const execFileAsync = promisify(execFile);

export const properties = {
  from: {
    images: ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tiff", "tif"],
    text: ["txt", "md", "markdown"],
    html: ["html", "htm"],
    csv: ["csv"],
    json: ["json"],
  },
  to: {
    images: ["pdf"],
    text: ["pdf", "html", "txt"],
    html: ["txt"],
    csv: ["json", "html"],
    json: ["csv", "html", "txt"],
  },
};

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function wrapHtmlDocument(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; max-width: 780px; margin: 2rem auto; padding: 0 1.25rem; color: #0f172a; }
    h1, h2, h3 { line-height: 1.25; margin-top: 1.5em; }
    pre, code { font-family: ui-monospace, SFMono-Regular, monospace; background: #f1f5f9; border-radius: 4px; }
    code { padding: 0.12rem 0.35rem; font-size: 0.9em; }
    pre { padding: 0.9rem 1rem; overflow-x: auto; }
    pre code { background: none; padding: 0; }
    blockquote { border-left: 3px solid #cbd5e1; margin: 1rem 0; padding: 0.25rem 1rem; color: #475569; }
    table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
    th, td { border: 1px solid #cbd5e1; padding: 0.5rem 0.75rem; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inCode = false;
  let inList = false;

  const inline = (text: string) =>
    escapeHtml(text)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');

  for (const line of lines) {
    if (line.startsWith("```")) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      if (!inCode) {
        out.push("<pre><code>");
        inCode = true;
      } else {
        out.push("</code></pre>");
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      out.push(escapeHtml(line));
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading && heading[1] && heading[2] !== undefined) {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }

    const listItem = line.match(/^[-*+]\s+(.*)$/);
    if (listItem && listItem[1] !== undefined) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(listItem[1])}</li>`);
      continue;
    }

    if (inList && line.trim() === "") {
      out.push("</ul>");
      inList = false;
      continue;
    }

    if (line.startsWith("> ")) {
      out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
      continue;
    }

    if (line.trim() === "") {
      continue;
    }

    out.push(`<p>${inline(line)}</p>`);
  }

  if (inList) out.push("</ul>");
  if (inCode) out.push("</code></pre>");
  return out.join("\n");
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i++;
      row.push(cell);
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\r") {
      row.push(cell);
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function csvCellEscape(val: unknown): string {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function rowsToHtmlTable(headers: string[], rows: unknown[][]): string {
  const thead = `<thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map(
      (r) =>
        `<tr>${headers
          .map((_, idx) => `<td>${escapeHtml(String(r[idx] ?? ""))}</td>`)
          .join("")}</tr>`,
    )
    .join("\n")}</tbody>`;
  return `<table>\n${thead}\n${tbody}\n</table>`;
}

async function convertImageToPngBuffer(filePath: string): Promise<Uint8Array> {
  const tempPng = path.join(os.tmpdir(), `convertx-${randomUUID()}.png`);
  try {
    try {
      await execFileAsync("magick", [filePath, "-auto-orient", tempPng]);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        try {
          await execFileAsync("convert", [filePath, "-auto-orient", tempPng]);
        } catch (convertErr) {
          if ((convertErr as NodeJS.ErrnoException).code === "ENOENT") {
            return await convertImageToPngBufferWithSharp(filePath);
          }
          throw convertErr;
        }
      } else {
        throw err;
      }
    }
    return new Uint8Array(await readFile(tempPng));
  } finally {
    try {
      await unlink(tempPng);
    } catch {
      // ignore temp cleanup errors
    }
  }
}

async function imageToPdf(filePath: string, fileType: string, targetPath: string): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  let image;

  if (fileType === "jpg" || fileType === "jpeg") {
    const bytes = new Uint8Array(await readFile(filePath));
    image = await pdfDoc.embedJpg(bytes);
  } else if (fileType === "png") {
    const bytes = new Uint8Array(await readFile(filePath));
    image = await pdfDoc.embedPng(bytes);
  } else {
    const pngBytes = await convertImageToPngBuffer(filePath);
    image = await pdfDoc.embedPng(pngBytes);
  }

  const page = pdfDoc.addPage([image.width, image.height]);
  page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  const pdfBytes = await pdfDoc.save();
  await writeFile(targetPath, pdfBytes);
}

async function textToPdf(text: string, targetPath: string): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 50;
  const fontSize = 11;
  const lineHeight = 16;
  const maxWidth = pageWidth - margin * 2;

  const sanitizePdfText = (s: string) => s.replace(/[^\x20-\x7E]/g, " ");
  const wrappedLines: string[] = [];

  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = sanitizePdfText(rawLine);
    if (!line.trim()) {
      wrappedLines.push("");
      continue;
    }

    const words = line.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) wrappedLines.push(current);
        current = word;
      }
    }
    if (current) wrappedLines.push(current);
  }

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  for (const line of wrappedLines) {
    if (y < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
    if (line) {
      page.drawText(line, {
        x: margin,
        y,
        size: fontSize,
        font,
        color: rgb(0.06, 0.09, 0.16),
      });
    }
    y -= lineHeight;
  }

  const pdfBytes = await pdfDoc.save();
  await writeFile(targetPath, pdfBytes);
}

export async function convert(
  filePath: string,
  fileType: string,
  convertTo: string,
  targetPath: string,
): Promise<string> {
  const from = fileType.toLowerCase();
  const to = convertTo.toLowerCase();

  if (properties.from.images.includes(from) && to === "pdf") {
    await imageToPdf(filePath, from, targetPath);
    return "Done";
  }

  const rawText = await readFile(filePath, "utf-8");

  if ((from === "txt" || from === "md" || from === "markdown") && to === "pdf") {
    await textToPdf(rawText, targetPath);
    return "Done";
  }

  if ((from === "md" || from === "markdown") && to === "html") {
    const title = path.parse(filePath).name;
    await writeFile(targetPath, wrapHtmlDocument(title, markdownToHtml(rawText)), "utf-8");
    return "Done";
  }

  if ((from === "md" || from === "markdown") && to === "txt") {
    const plain = rawText.replace(/^#{1,6}\s+/gm, "").replace(/[*_`~>]/g, "");
    await writeFile(targetPath, plain, "utf-8");
    return "Done";
  }

  if (from === "txt" && to === "html") {
    const title = path.parse(filePath).name;
    await writeFile(targetPath, wrapHtmlDocument(title, `<pre>${escapeHtml(rawText)}</pre>`), "utf-8");
    return "Done";
  }

  if ((from === "html" || from === "htm") && to === "txt") {
    await writeFile(targetPath, htmlToText(rawText), "utf-8");
    return "Done";
  }

  if (from === "csv" && (to === "json" || to === "html")) {
    const rows = parseCsv(rawText);
    const headers = rows[0] ?? [];
    const dataRows = rows.slice(1);
    if (to === "json") {
      const objects = dataRows.map((row) =>
        Object.fromEntries(headers.map((header, i) => [header || `col_${i + 1}`, row[i] ?? ""])),
      );
      await writeFile(targetPath, JSON.stringify(objects, null, 2), "utf-8");
    } else {
      const title = path.parse(filePath).name;
      await writeFile(
        targetPath,
        wrapHtmlDocument(title, rowsToHtmlTable(headers, dataRows)),
        "utf-8",
      );
    }
    return "Done";
  }

  if (from === "json" && (to === "csv" || to === "html" || to === "txt")) {
    const parsed = JSON.parse(rawText) as unknown;
    const records: Record<string, unknown>[] = Array.isArray(parsed)
      ? parsed.map((item) =>
          item && typeof item === "object"
            ? (item as Record<string, unknown>)
            : { value: item },
        )
      : [
          parsed && typeof parsed === "object"
            ? (parsed as Record<string, unknown>)
            : { value: parsed },
        ];

    if (to === "txt") {
      await writeFile(targetPath, JSON.stringify(parsed, null, 2), "utf-8");
      return "Done";
    }

    const headers = Array.from(new Set(records.flatMap((r) => Object.keys(r))));
    if (to === "csv") {
      const lines = [
        headers.map(csvCellEscape).join(","),
        ...records.map((r) => headers.map((h) => csvCellEscape(r[h])).join(",")),
      ];
      await writeFile(targetPath, lines.join("\n"), "utf-8");
    } else {
      const title = path.parse(filePath).name;
      const bodyRows = records.map((r) => headers.map((h) => r[h]));
      await writeFile(
        targetPath,
        wrapHtmlDocument(title, rowsToHtmlTable(headers, bodyRows)),
        "utf-8",
      );
    }
    return "Done";
  }

  throw new Error(`Unsupported builtin conversion: ${from} -> ${to}`);
}
