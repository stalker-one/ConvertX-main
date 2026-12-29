// Clientside application logic for TinyWow-style 1,000+ tool hub and live converter workbench.

import { findPresetTarget } from "../src/helpers/findPresetTarget";

interface CatalogTool {
  id: string;
  title: string;
  description: string;
  category: string;
  categoryLabel: string;
  from: string;
  to: string;
  converter: string;
  available: boolean;
}

// ── State ──────────────────────────────────────────────────────────────────────
let fileType: string | null = null;
const fileNames: string[] = [];
let pendingFiles = 0;
let formatSelected = false;

const urlParams = new URLSearchParams(window.location.search);
let defaultTo = urlParams.get("to");
let defaultConverter = urlParams.get("converter");
let activeCategory = urlParams.get("category") ?? "all";

let allCatalogTools: CatalogTool[] = [];
let filteredTools: CatalogTool[] = [];
const PAGE_SIZE = 48;
let visibleLimit = PAGE_SIZE;

// ── DOM refs ───────────────────────────────────────────────────────────────────
const webroot = document.querySelector<HTMLMetaElement>("meta[name='webroot']")!.content;
const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!;
const dropZone = document.getElementById("dropzone") as HTMLDivElement;
const convertButton = document.querySelector<HTMLInputElement>("input[type='submit']")!;
const selectContainer = document.querySelector<HTMLDivElement>("form .select_container")!;
const formConvert = document.querySelector<HTMLFormElement>(`form[action='${webroot}/convert']`)!;
const workbenchTitle = document.getElementById("workbench-title");
const workbenchSubtitle = document.getElementById("workbench-subtitle");
const resetPresetBtn = document.getElementById("reset-preset-btn");

const toolSearch = document.getElementById("tool-search") as HTMLInputElement | null;
const categoryTabs = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-category-tab]"));
const toolGrid = document.getElementById("tool-grid");
const toolEmptyState = document.getElementById("tool-empty-state");
const toolCountLabel = document.getElementById("tool-count-label");
const loadMoreBtn = document.getElementById("load-more-tools") as HTMLButtonElement | null;
const fileListWrapper = document.getElementById("file-list-wrapper");
const fileListCount = document.getElementById("file-list-count");
const uploadFeedback = document.getElementById("upload-feedback");
const uploadFeedbackText = document.getElementById("upload-feedback-text");
const uploadFeedbackClose = document.getElementById("upload-feedback-close");

const syncFileListVisibility = (): void => {
  const count = fileNames.length;
  if (fileListWrapper) {
    fileListWrapper.classList.toggle("hidden", count === 0);
  }
  if (fileListCount) {
    fileListCount.textContent = count === 1 ? "1 file" : `${count} files`;
  }
};

const showUploadError = (message: string): void => {
  if (!uploadFeedback || !uploadFeedbackText) return;
  uploadFeedbackText.textContent = message;
  uploadFeedback.classList.remove("hidden");
  uploadFeedback.classList.add("flex");
};

const hideUploadError = (): void => {
  if (!uploadFeedback) return;
  uploadFeedback.classList.add("hidden");
  uploadFeedback.classList.remove("flex");
};

uploadFeedbackClose?.addEventListener("click", hideUploadError);

// ── Icon & accent lookup for dynamic cards ─────────────────────────────────────
const CATEGORY_ACCENT: Record<string, string> = {
  image: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400",
  video: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400",
  audio: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
  pdf: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400",
  document: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
  data: "bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400",
  vector: "bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400",
  ebook: "bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400",
  "3d": "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const CATEGORY_ICON_PATH: Record<string, string> = {
  image: "M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25z",
  video: "M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z",
  audio: "M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z",
  pdf: "M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z",
  data: "M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125",
  vector: "M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.128zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763",
  ebook: "M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25",
  "3d": "M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9",
  document: "M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z",
};

const selectToolIntoWorkbench = (from: string, to: string, converter: string, title: string) => {
  defaultTo = to;
  defaultConverter = converter;

  if (from) {
    fileInput.setAttribute("accept", `.${from}`);
  }
  if (workbenchTitle) {
    workbenchTitle.textContent = title;
  }
  if (workbenchSubtitle) {
    workbenchSubtitle.textContent = `Drop your .${from.toUpperCase()} file below to convert it to .${to.toUpperCase()} using ${converter}.`;
  }
  resetPresetBtn?.classList.remove("hidden");

  applyPresetTarget();
  document.getElementById("workbench")?.scrollIntoView({ behavior: "smooth", block: "start" });
};

const createToolCardElement = (tool: CatalogTool): HTMLButtonElement => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.toolCard = "true";
  btn.dataset.category = tool.category;
  btn.dataset.from = tool.from;
  btn.dataset.to = tool.to;
  btn.dataset.converter = tool.converter;
  btn.dataset.title = tool.title;
  btn.className =
    "group flex h-full cursor-pointer flex-col items-start rounded-xl border border-line bg-card p-5 text-left transition-colors duration-150 hover:border-brand/50 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

  const iconBox = document.createElement("div");
  const accent = CATEGORY_ACCENT[tool.category] ?? CATEGORY_ACCENT.document!;
  iconBox.className = `flex h-10 w-10 items-center justify-center rounded-lg ${accent}`;
  const pathD = CATEGORY_ICON_PATH[tool.category] ?? CATEGORY_ICON_PATH.document!;
  iconBox.innerHTML = `<svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="${pathD}"/></svg>`;

  const h3 = document.createElement("h3");
  h3.className = "mt-4 text-base font-bold text-ink group-hover:text-brand transition-colors";
  h3.textContent = tool.title;

  const p = document.createElement("p");
  p.className = "mt-1 text-sm leading-relaxed text-ink-secondary";
  p.textContent = tool.description;

  const meta = document.createElement("span");
  meta.className = "mt-auto pt-3 text-xs text-ink-muted";
  meta.textContent = `${tool.categoryLabel} · ${tool.available ? "Ready" : tool.converter}`;

  btn.appendChild(iconBox);
  btn.appendChild(h3);
  btn.appendChild(p);
  btn.appendChild(meta);
  return btn;
};

// Event delegation handles both SSR cards and dynamically loaded cards
toolGrid?.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tool-card]");
  if (!card) return;
  selectToolIntoWorkbench(
    card.dataset.from ?? "",
    card.dataset.to ?? "",
    card.dataset.converter ?? "",
    card.dataset.title ?? "Convert files",
  );
});

const updateTabStyles = () => {
  for (const tab of categoryTabs) {
    const isActive = tab.dataset.categoryTab === activeCategory;
    tab.setAttribute("aria-selected", String(isActive));
    tab.className = isActive
      ? "category-tab shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink shadow-xs transition-colors sm:text-sm"
      : "category-tab shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink sm:text-sm";
  }
};

const renderToolGrid = (append = false): void => {
  if (!toolGrid || allCatalogTools.length === 0) return;

  if (!append) {
    toolGrid.innerHTML = "";
  }

  const startIndex = append ? toolGrid.children.length : 0;
  const slice = filteredTools.slice(startIndex, visibleLimit);
  const frag = document.createDocumentFragment();
  for (const tool of slice) {
    frag.appendChild(createToolCardElement(tool));
  }
  toolGrid.appendChild(frag);

  const shown = Math.min(visibleLimit, filteredTools.length);
  if (toolCountLabel) {
    toolCountLabel.textContent = `Showing ${shown.toLocaleString()} of ${filteredTools.length.toLocaleString()} tools`;
  }
  if (toolEmptyState) {
    toolEmptyState.classList.toggle("hidden", filteredTools.length > 0);
  }
  if (loadMoreBtn) {
    const remaining = filteredTools.length - shown;
    loadMoreBtn.classList.toggle("hidden", remaining <= 0);
    if (remaining > 0) {
      loadMoreBtn.textContent = `Load more tools (${remaining.toLocaleString()} remaining)`;
    }
  }
};

const applyToolFilters = (): void => {
  updateTabStyles();
  if (allCatalogTools.length === 0) return;

  const query = (toolSearch?.value ?? "").toLowerCase().trim();
  const tokens = query ? query.split(/\s+/).filter(Boolean) : [];

  filteredTools = allCatalogTools.filter((tool) => {
    if (activeCategory === "ready" && !tool.available) return false;
    if (activeCategory !== "all" && activeCategory !== "ready" && tool.category !== activeCategory) {
      return false;
    }
    if (tokens.length === 0) return true;
    const haystack = `${tool.title} ${tool.description} ${tool.categoryLabel} ${tool.from} ${tool.to} ${tool.converter}`.toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });

  visibleLimit = PAGE_SIZE;
  renderToolGrid(false);
};

for (const tab of categoryTabs) {
  tab.addEventListener("click", () => {
    activeCategory = tab.dataset.categoryTab ?? "all";
    applyToolFilters();
  });
}

toolSearch?.addEventListener("input", () => {
  applyToolFilters();
});

loadMoreBtn?.addEventListener("click", () => {
  visibleLimit += PAGE_SIZE;
  renderToolGrid(true);
});

resetPresetBtn?.addEventListener("click", () => {
  defaultTo = null;
  defaultConverter = null;
  formatSelected = false;
  if (fileNames.length === 0) {
    fileInput.removeAttribute("accept");
    fileType = null;
  }
  const convertToEl = document.querySelector<HTMLSelectElement>("select[name='convert_to']");
  const convertToInputEl = document.querySelector<HTMLInputElement>(
    "input[name='convert_to_search']",
  );
  if (convertToEl) convertToEl.value = "";
  if (convertToInputEl) convertToInputEl.value = "";
  convertButton.disabled = true;
  if (workbenchTitle) workbenchTitle.textContent = "Convert files";
  if (workbenchSubtitle) {
    workbenchSubtitle.textContent =
      "Drop one or more files below, choose a target format, and convert immediately.";
  }
  resetPresetBtn.classList.add("hidden");
});

// Load the full 1,500+ conversion catalog asynchronously
fetch(`${webroot}/api/tools`)
  .then((res) => (res.ok ? res.json() : null))
  .then((data: { tools?: CatalogTool[] } | null) => {
    if (data?.tools && Array.isArray(data.tools)) {
      allCatalogTools = data.tools;
      applyToolFilters();
    }
  })
  .catch(() => {
    // Keep SSR initial cards if offline
  });

// ── Route helpers ──────────────────────────────────────────────────────────────
async function postConversions(body: { fileType: string; fileName: string }): Promise<string> {
  const res = await fetch(`${webroot}/conversions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST /conversions failed: ${res.status}`);
  return res.text();
}

async function postDelete(body: { filename: string }): Promise<unknown> {
  const res = await fetch(`${webroot}/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST /delete failed: ${res.status}`);
  return res.json();
}

// ── Drag-and-drop ──────────────────────────────────────────────────────────────
dropZone.addEventListener("dragover", (e: DragEvent) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragover");
});

const handleDrop = (e: DragEvent) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");

  const files = e.dataTransfer?.files ?? new DataTransfer().files;
  if (files.length === 0) return;

  for (const file of Array.from(files)) {
    handleFile(file);
  }
};

dropZone.addEventListener("drop", handleDrop);

// ── File handling ──────────────────────────────────────────────────────────────
interface ExtendedFile extends File {
  htmlRow: HTMLTableRowElement;
}

function createFileRow(file: File): HTMLTableRowElement {
  const row = document.createElement("tr");
  row.dataset.fileName = file.name;

  const nameCell = document.createElement("td");
  nameCell.className = "font-medium text-ink";
  nameCell.textContent = file.name;

  const progressCell = document.createElement("td");
  progressCell.className = "whitespace-nowrap";
  const progressWrap = document.createElement("div");
  progressWrap.className = "inline-flex items-center gap-2";
  const progress = document.createElement("progress");
  progress.setAttribute("max", "100");
  progress.value = 0;
  progress.className =
    "inline-block h-1.5 w-24 appearance-none overflow-hidden rounded-full bg-muted accent-brand";
  const pct = document.createElement("span");
  pct.className = "upload-pct text-xs text-ink-muted tabular-nums";
  pct.textContent = "0%";
  progressWrap.appendChild(progress);
  progressWrap.appendChild(pct);
  progressCell.appendChild(progressWrap);

  const sizeCell = document.createElement("td");
  sizeCell.className = "font-mono text-xs text-ink-muted tabular-nums whitespace-nowrap";
  sizeCell.textContent =
    file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
      : `${(file.size / 1024).toFixed(1)} kB`;

  const removeCell = document.createElement("td");
  removeCell.className = "text-right";
  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className =
    "cursor-pointer text-xs font-medium text-rose-600 hover:underline dark:text-rose-400";
  removeBtn.textContent = "Remove";
  removeBtn.addEventListener("click", () => deleteRow(removeBtn));
  removeCell.appendChild(removeBtn);

  row.appendChild(nameCell);
  row.appendChild(progressCell);
  row.appendChild(sizeCell);
  row.appendChild(removeCell);

  return row;
}

function handleFile(file: File): void {
  hideUploadError();
  const fileList = document.querySelector<HTMLTableElement>("#file-list")!;
  const row = createFileRow(file);

  if (!fileType) {
    const extension = file.name.split(".").pop() ?? "";
    fileType = extension;
    fileInput.setAttribute("accept", `.${fileType}`);
    setTitle();

    postConversions({ fileType: extension, fileName: file.name })
      .then((html) => {
        selectContainer.innerHTML = html;
        updateSearchBar();
        applyPresetTarget();
      })
      .catch(console.error);
  }

  fileList.appendChild(row);
  (file as ExtendedFile).htmlRow = row;
  fileNames.push(file.name);
  syncFileListVisibility();
  uploadFile(file);
}

// ── Search / format selection ──────────────────────────────────────────────────
const updateSearchBar = (): void => {
  const convertToInput = document.querySelector<HTMLInputElement>(
    "input[name='convert_to_search']",
  )!;
  const convertToPopup = document.querySelector<HTMLDivElement>(".convert_to_popup")!;
  const convertToGroupElements = document.querySelectorAll<HTMLElement>(".convert_to_group");
  const convertToGroups: Record<string, [HTMLElement[], HTMLElement]> = {};
  const convertToElement = document.querySelector<HTMLSelectElement>("select[name='convert_to']")!;

  const showMatching = (search: string): void => {
    for (const [, groupElement] of Object.values(convertToGroups)) {
      let matchingTargetsFound = 0;
      for (const target of convertToGroups[groupElement.dataset.converter ?? ""]?.[0] ?? []) {
        if (target.dataset.target?.includes(search)) {
          matchingTargetsFound++;
          target.classList.remove("hidden");
        } else {
          target.classList.add("hidden");
        }
      }

      if (matchingTargetsFound === 0) {
        groupElement.classList.add("hidden");
        groupElement.classList.remove("flex");
      } else {
        groupElement.classList.remove("hidden");
        groupElement.classList.add("flex");
      }
    }
  };

  for (const groupElement of Array.from(convertToGroupElements)) {
    const groupName = groupElement.dataset.converter ?? "";
    const targets: HTMLElement[] = Array.from(
      groupElement.querySelectorAll<HTMLElement>(".target"),
    );

    for (const target of targets) {
      target.addEventListener("mousedown", (e: MouseEvent) => e.preventDefault());
      target.addEventListener("click", () => {
        if (target.dataset.value && convertToElement) {
          convertToElement.value = target.dataset.value;
        }
        convertToInput.value = `${(target.dataset.target ?? "").toUpperCase()} (${target.dataset.converter ?? ""})`;
        formatSelected = true;
        if (pendingFiles === 0 && fileNames.length > 0) {
          convertButton.disabled = false;
        }
        convertToPopup.classList.add("hidden");
        convertToPopup.classList.remove("flex");
        showMatching("");
      });
    }

    convertToGroups[groupName] = [targets, groupElement];
  }

  convertToInput.addEventListener("input", (e: Event) => {
    showMatching((e.target as HTMLInputElement).value.toLowerCase());
  });

  convertToInput.addEventListener("search", () => {
    convertButton.disabled = true;
    formatSelected = false;
  });

  convertToInput.addEventListener("blur", (e: FocusEvent) => {
    if ((e.relatedTarget as HTMLElement)?.classList?.contains("target")) {
      return;
    }
    convertToPopup.classList.add("hidden");
    convertToPopup.classList.remove("flex");
  });

  convertToInput.addEventListener("focus", () => {
    convertToPopup.classList.remove("hidden");
    convertToPopup.classList.add("flex");
  });
};

// ── Pre-selection via tool card or ?to=<format>&converter=<name> ───────────────
const applyPresetTarget = (): void => {
  const buttons = Array.from(document.querySelectorAll<HTMLElement>(".target")).map((el) => ({
    target: el.dataset.target ?? "",
    converter: el.dataset.converter ?? "",
    value: el.dataset.value ?? "",
  }));
  const match = findPresetTarget(buttons, defaultTo, defaultConverter);
  if (!match) return;

  const convertToEl = document.querySelector<HTMLSelectElement>("select[name='convert_to']");
  const convertToInputEl = document.querySelector<HTMLInputElement>(
    "input[name='convert_to_search']",
  );
  if (!convertToEl || !convertToInputEl) return;

  convertToEl.value = match.value;
  convertToInputEl.value = `${match.target.toUpperCase()} (${match.converter})`;
  formatSelected = true;
  if (pendingFiles === 0 && fileNames.length > 0) {
    convertButton.disabled = false;
  }
};

// ── File input change ──────────────────────────────────────────────────────────
fileInput.addEventListener("change", (e: Event) => {
  const input = e.target as HTMLInputElement;
  const files = input.files;
  if (!files || files.length === 0) return;
  for (const file of Array.from(files)) {
    handleFile(file);
  }
  input.value = "";
});

// ── Workbench heading ──────────────────────────────────────────────────────────
const setTitle = (): void => {
  if (!workbenchTitle) return;
  if (defaultTo && fileType) {
    workbenchTitle.textContent = `${fileType.toUpperCase()} to ${defaultTo.toUpperCase()}`;
  } else {
    workbenchTitle.textContent = fileType ? `Convert .${fileType.toUpperCase()}` : "Convert files";
  }
};

// ── Row deletion ───────────────────────────────────────────────────────────────
const resetIfNoFiles = (): void => {
  if (fileNames.length > 0) return;
  fileType = null;
  formatSelected = Boolean(defaultTo && defaultConverter);
  if (!defaultTo) {
    fileInput.removeAttribute("accept");
  }
  convertButton.disabled = true;
  setTitle();
};

const deleteRow = (target: HTMLElement): void => {
  const row = target.closest("tr");
  const filename = row?.dataset.fileName ?? row?.children?.[0]?.textContent ?? "";
  if (row) {
    const active = activeUploads.get(row);
    if (active) {
      active.cancelled = true;
      active.xhr?.abort();
      activeUploads.delete(row);
      finishUpload();
    }
  }
  row?.remove();

  const index = fileNames.indexOf(filename);
  if (index !== -1) {
    fileNames.splice(index, 1);
  }

  fileInput.value = "";
  syncFileListVisibility();
  resetIfNoFiles();
  postDelete({ filename }).catch(console.log);
};

// ── Chunked file upload via XHR (bypasses hosted 32 MB per-request limit) ─────
const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per request
const MAX_CHUNK_RETRIES = 3;

interface UploadResponse {
  jobId?: string;
  fileName?: string;
  complete?: boolean;
  error?: string;
  message?: string;
}

interface ActiveUploadState {
  cancelled: boolean;
  xhr: XMLHttpRequest | null;
}

const activeUploads = new WeakMap<HTMLTableRowElement, ActiveUploadState>();

const finishUpload = (): void => {
  pendingFiles = Math.max(0, pendingFiles - 1);
  if (pendingFiles > 0) return;
  if (formatSelected && fileNames.length > 0) {
    convertButton.disabled = false;
  }
  convertButton.value = "Convert Files";
};

const failUpload = (file: File, reason: string): void => {
  const row = (file as ExtendedFile).htmlRow;
  if (row) {
    activeUploads.delete(row);
  }
  const currentName = row?.dataset.fileName ?? file.name;
  row?.remove();
  const index = fileNames.indexOf(currentName);
  if (index !== -1) {
    fileNames.splice(index, 1);
  }
  fileInput.value = "";
  syncFileListVisibility();
  finishUpload();
  resetIfNoFiles();
  showUploadError(reason);
};

const updateRowProgress = (row: HTMLTableRowElement | undefined, pct: number, label?: string): void => {
  if (!row) return;
  const clamped = Math.max(0, Math.min(100, pct));
  const progressbar = row.getElementsByTagName("progress")[0];
  if (progressbar) progressbar.value = clamped;
  const pctEl = row.querySelector<HTMLSpanElement>(".upload-pct");
  if (pctEl) pctEl.textContent = label ?? `${clamped}%`;
};

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const sendChunk = (
  formData: FormData,
  state: ActiveUploadState,
  onProgress: (loaded: number, total: number) => void,
): Promise<{ status: number; payload: UploadResponse | null; networkError: boolean; aborted: boolean }> =>
  new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    state.xhr = xhr;
    xhr.open("POST", `${webroot}/upload`, true);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (e: ProgressEvent): void => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(e.loaded, e.total);
      }
    };

    xhr.onload = (): void => {
      if (state.xhr === xhr) state.xhr = null;
      let payload: UploadResponse | null = null;
      try {
        payload = JSON.parse(xhr.responseText) as UploadResponse;
      } catch {
        payload = null;
      }
      resolve({ status: xhr.status, payload, networkError: false, aborted: false });
    };

    xhr.onerror = (): void => {
      if (state.xhr === xhr) state.xhr = null;
      resolve({ status: xhr.status, payload: null, networkError: true, aborted: false });
    };

    xhr.onabort = (): void => {
      if (state.xhr === xhr) state.xhr = null;
      resolve({ status: 0, payload: null, networkError: false, aborted: true });
    };

    xhr.send(formData);
  });

const isRetryableStatus = (status: number): boolean =>
  status === 0 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;

const uploadFile = (file: File): void => {
  convertButton.disabled = true;
  convertButton.value = "Uploading…";
  pendingFiles += 1;

  const row = (file as ExtendedFile).htmlRow;
  const state: ActiveUploadState = { cancelled: false, xhr: null };
  if (row) activeUploads.set(row, state);

  void (async () => {
    const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
    let serverFileName = file.name;
    let activeJobId: string | null = null;

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      if (state.cancelled) return;

      const start = chunkIndex * CHUNK_SIZE;
      const end = Math.min(file.size, start + CHUNK_SIZE);
      const chunkBlob = file.slice(start, end);
      const chunkBytes = end - start;

      let succeeded = false;
      let lastStatus = 0;
      let lastPayload: UploadResponse | null = null;

      for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
        if (state.cancelled) return;

        const formData = new FormData();
        // Append metadata fields before the file blob for fast streaming on the server
        formData.append("fileName", serverFileName);
        formData.append("chunkIndex", String(chunkIndex));
        formData.append("totalChunks", String(totalChunks));
        formData.append("offset", String(start));
        if (activeJobId) {
          formData.append("jobId", activeJobId);
        }
        formData.append("file", chunkBlob, serverFileName);

        const result = await sendChunk(formData, state, (loaded, total) => {
          if (state.cancelled) return;
          const chunkRatio = total > 0 ? loaded / total : 0;
          const uploadedBytes = Math.min(file.size, start + Math.round(chunkRatio * chunkBytes));
          const overallPct = file.size > 0 ? Math.round((100 * uploadedBytes) / file.size) : 100;
          updateRowProgress(row, overallPct);
        });

        if (result.aborted || state.cancelled) return;

        lastStatus = result.status;
        lastPayload = result.payload;

        if (result.status >= 200 && result.status < 300 && result.payload && !result.payload.error) {
          if (result.payload.jobId) {
            activeJobId = result.payload.jobId;
          }
          if (result.payload.fileName && result.payload.fileName !== serverFileName) {
            const idx = fileNames.indexOf(serverFileName);
            if (idx !== -1) fileNames[idx] = result.payload.fileName;
            serverFileName = result.payload.fileName;
            if (row) {
              row.dataset.fileName = serverFileName;
              const nameCell = row.children[0];
              if (nameCell) nameCell.textContent = serverFileName;
            }
          }
          succeeded = true;
          break;
        }

        const shouldRetry =
          (result.networkError || isRetryableStatus(result.status)) && attempt < MAX_CHUNK_RETRIES;
        if (!shouldRetry) break;

        const basePct = file.size > 0 ? Math.round((100 * start) / file.size) : 0;
        updateRowProgress(row, basePct, `Retrying ${attempt}/${MAX_CHUNK_RETRIES}…`);
        await wait(400 * attempt);
      }

      if (!succeeded) {
        const serverMsg =
          lastPayload?.error ||
          (lastStatus === 413
            ? `An upload chunk for "${file.name}" was rejected as too large. Please refresh and try again.`
            : lastStatus === 0
              ? `Upload interrupted for "${file.name}". Check your internet connection and try again.`
              : `Could not upload "${file.name}" (status ${lastStatus}). Please try again.`);
        failUpload(file, serverMsg);
        return;
      }

      const donePct = file.size > 0 ? Math.round((100 * end) / file.size) : 100;
      updateRowProgress(row, donePct);
    }

    if (state.cancelled) return;
    if (row) activeUploads.delete(row);

    const statusCell = row?.children[1];
    if (statusCell) {
      statusCell.innerHTML = "";
      const badge = document.createElement("span");
      badge.className =
        "inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
      badge.textContent = "Uploaded";
      statusCell.appendChild(badge);
    }

    finishUpload();
  })();
};

// ── Form submission ────────────────────────────────────────────────────────────
formConvert.addEventListener("submit", () => {
  const hiddenInput = document.querySelector<HTMLInputElement>("input[name='file_names']")!;
  hiddenInput.value = JSON.stringify(fileNames);
});

// ── Init ───────────────────────────────────────────────────────────────────────
updateSearchBar();
updateTabStyles();
if (defaultTo && defaultConverter) {
  applyPresetTarget();
  resetPresetBtn?.classList.remove("hidden");
}
