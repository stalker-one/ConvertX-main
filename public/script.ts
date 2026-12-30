// Clientside application logic for TinyWow-style 1,000+ tool hub and live converter workbench.

import { findPresetTarget } from "../src/helpers/findPresetTarget";
import { getFormatColor } from "../src/helpers/formatColors";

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
const heroSearchBtn = document.getElementById("hero-search-btn");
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

const selectToolIntoWorkbench = (from: string, to: string, converter: string, title: string) => {
  defaultTo = to;
  defaultConverter = converter;

  if (from) {
    fileInput.setAttribute("accept", `.${from}`);
  } else if (fileNames.length === 0) {
    fileInput.removeAttribute("accept");
  }
  if (workbenchTitle) {
    workbenchTitle.textContent = title;
  }
  if (workbenchSubtitle) {
    workbenchSubtitle.textContent = from
      ? `Drop your .${from.toUpperCase()} file below to convert it to .${to.toUpperCase()} using ${converter}.`
      : `Drop any compatible file below to convert it to .${to.toUpperCase()} using ${converter}.`;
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
    "group cx-glass flex h-full cursor-pointer flex-col items-start rounded-2xl p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400";

  const topRow = document.createElement("div");
  topRow.className = "flex w-full items-center justify-between gap-2";

  const badgePair = document.createElement("div");
  badgePair.className = "flex items-center gap-1.5";

  const fromChip = document.createElement("span");
  fromChip.className =
    "inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white";
  fromChip.style.background = getFormatColor(tool.from);
  fromChip.textContent = tool.from;

  const arrow = document.createElement("span");
  arrow.className = "text-xs text-ink-muted";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "→";

  const toChip = document.createElement("span");
  toChip.className =
    "inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-white";
  toChip.style.background = getFormatColor(tool.to);
  toChip.textContent = tool.to;

  badgePair.appendChild(fromChip);
  badgePair.appendChild(arrow);
  badgePair.appendChild(toChip);

  const dot = document.createElement("span");
  dot.className = tool.available
    ? "h-2 w-2 shrink-0 rounded-full bg-emerald-400"
    : "h-2 w-2 shrink-0 rounded-full bg-ink-muted/40";
  dot.setAttribute("aria-hidden", "true");

  topRow.appendChild(badgePair);
  topRow.appendChild(dot);

  const h3 = document.createElement("h3");
  h3.className =
    "mt-3.5 font-display text-base font-bold text-ink transition-colors group-hover:text-cyan-accent";
  h3.textContent = tool.title;

  const p = document.createElement("p");
  p.className = "mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary";
  p.textContent = tool.description;

  const meta = document.createElement("span");
  meta.className = "mt-auto pt-3 font-mono text-[11px] text-ink-muted";
  meta.textContent = `${tool.categoryLabel} · ${tool.available ? "Ready" : tool.converter}`;

  btn.appendChild(topRow);
  btn.appendChild(h3);
  btn.appendChild(p);
  btn.appendChild(meta);
  return btn;
};

// Event delegation handles both SSR cards, hero popular chips, and dynamically loaded cards
document.addEventListener("click", (e) => {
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
      ? "category-tab cx-grad shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-violet-600/30 transition-all sm:text-sm"
      : "category-tab cx-glass shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium text-ink-secondary transition-all hover:border-violet-400/50 hover:text-ink sm:text-sm";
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

heroSearchBtn?.addEventListener("click", () => {
  applyToolFilters();
  document.getElementById("tools")?.scrollIntoView({ behavior: "smooth", block: "start" });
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
  activePresetId = null;
  selectedToolFrom = "";
  renderPresets();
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
    "cx-progress inline-block h-1.5 w-24 appearance-none overflow-hidden rounded-full bg-muted";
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

// ── Conversion Presets / Profiles (persisted in localStorage) ──────────────────
interface ConversionPreset {
  id: string;
  name: string;
  from: string;
  to: string;
  converter: string;
  builtIn?: boolean;
  createdAt: number;
}

const PRESET_STORAGE_KEY = "cx-presets-v1";
const MAX_USER_PRESETS = 24;

const DEFAULT_PRESETS: ConversionPreset[] = [
  { id: "builtin-png-jpg", name: "PNG → JPG", from: "png", to: "jpg", converter: "imagemagick", builtIn: true, createdAt: 0 },
  { id: "builtin-mp4-gif", name: "MP4 → GIF", from: "mp4", to: "gif", converter: "ffmpeg", builtIn: true, createdAt: 0 },
  { id: "builtin-mp4-mp3", name: "MP4 → MP3", from: "mp4", to: "mp3", converter: "ffmpeg", builtIn: true, createdAt: 0 },
  { id: "builtin-png-pdf", name: "Image → PDF", from: "png", to: "pdf", converter: "builtin", builtIn: true, createdAt: 0 },
];

const presetListEl = document.getElementById("preset-list");
const presetCountEl = document.getElementById("preset-count");
const presetSaveToggle = document.getElementById("preset-save-toggle");
const presetSaveForm = document.getElementById("preset-save-form") as HTMLFormElement | null;
const presetNameInput = document.getElementById("preset-name-input") as HTMLInputElement | null;
const presetCancelBtn = document.getElementById("preset-cancel-btn");
const presetFeedbackEl = document.getElementById("preset-feedback");

let activePresetId: string | null = null;
let selectedToolFrom = urlParams.get("from") ?? "";

const showPresetFeedback = (message: string, isError = false): void => {
  if (!presetFeedbackEl) return;
  presetFeedbackEl.textContent = message;
  presetFeedbackEl.classList.remove("hidden", "text-emerald-400", "text-emerald-700", "text-rose-400", "text-rose-700");
  if (isError) {
    presetFeedbackEl.classList.add("text-rose-700", "dark:text-rose-300");
  } else {
    presetFeedbackEl.classList.add("text-emerald-700", "dark:text-emerald-300");
  }
};

const clearPresetFeedback = (): void => {
  if (!presetFeedbackEl) return;
  presetFeedbackEl.classList.add("hidden");
  presetFeedbackEl.textContent = "";
};

const loadUserPresets = (): ConversionPreset[] => {
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ConversionPreset =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.name === "string" &&
          typeof item.to === "string" &&
          typeof item.converter === "string",
      )
      .slice(0, MAX_USER_PRESETS)
      .map((item) => ({
        id: item.id,
        name: item.name.trim().slice(0, 40),
        from: typeof item.from === "string" ? item.from.trim().toLowerCase().replace(/^\./, "") : "",
        to: item.to.trim().toLowerCase().replace(/^\./, ""),
        converter: item.converter.trim(),
        builtIn: false,
        createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      }));
  } catch {
    return [];
  }
};

const saveUserPresets = (presets: ConversionPreset[]): void => {
  try {
    window.localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets.slice(0, MAX_USER_PRESETS)));
  } catch {
    showPresetFeedback("Could not save preset in browser storage.", true);
  }
};

const getCurrentPresetSelection = (): { from: string; to: string; converter: string } | null => {
  const convertToEl = document.querySelector<HTMLSelectElement>("select[name='convert_to']");
  const rawValue = convertToEl?.value ?? "";
  let to = "";
  let converter = "";

  if (rawValue.includes(",")) {
    const parts = rawValue.split(",");
    to = (parts[0] ?? "").trim().toLowerCase();
    converter = (parts[1] ?? "").trim();
  } else if (defaultTo && defaultConverter) {
    to = defaultTo.trim().toLowerCase();
    converter = defaultConverter.trim();
  }

  if (!to || !converter) return null;
  const from = (fileType ?? selectedToolFrom ?? "").trim().toLowerCase().replace(/^\./, "");
  return { from, to, converter };
};

const renderPresets = (): void => {
  if (!presetListEl) return;
  const userPresets = loadUserPresets();
  const combined = [...userPresets, ...DEFAULT_PRESETS];
  presetListEl.innerHTML = "";

  if (presetCountEl) {
    presetCountEl.textContent = String(combined.length);
  }

  for (const preset of combined) {
    const isActive = activePresetId === preset.id;
    const wrapper = document.createElement("div");
    wrapper.className = isActive
      ? "inline-flex items-center overflow-hidden rounded-full border border-cyan-400/70 bg-violet-500/20 text-ink shadow-sm"
      : "inline-flex items-center overflow-hidden rounded-full border border-line bg-canvas/70 text-ink-secondary transition-colors hover:border-violet-400/60 hover:text-ink";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-medium";
    loadBtn.title = `Load preset: ${preset.from ? `${preset.from.toUpperCase()} → ` : ""}${preset.to.toUpperCase()} (${preset.converter})`;

    const dot = document.createElement("span");
    dot.className = "h-2 w-2 shrink-0 rounded-full";
    dot.style.background = getFormatColor(preset.to);
    dot.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.textContent = preset.name;

    const tag = document.createElement("span");
    tag.className = "font-mono text-[10px] uppercase text-ink-muted";
    tag.textContent = preset.to;

    loadBtn.appendChild(dot);
    loadBtn.appendChild(label);
    if (!preset.name.toLowerCase().includes(preset.to.toLowerCase())) {
      loadBtn.appendChild(tag);
    }

    loadBtn.addEventListener("click", () => {
      activePresetId = preset.id;
      selectedToolFrom = preset.from;
      const title = preset.from
        ? `${preset.from.toUpperCase()} to ${preset.to.toUpperCase()}`
        : `Convert to ${preset.to.toUpperCase()}`;
      selectToolIntoWorkbench(preset.from, preset.to, preset.converter, title);
      showPresetFeedback(`Loaded preset “${preset.name}”.`);
      renderPresets();
    });

    wrapper.appendChild(loadBtn);

    if (!preset.builtIn) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className =
        "cursor-pointer border-l border-line px-2 py-1.5 text-xs text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-400";
      delBtn.setAttribute("aria-label", `Delete preset ${preset.name}`);
      delBtn.title = "Delete preset";
      delBtn.textContent = "×";
      delBtn.addEventListener("click", () => {
        const next = loadUserPresets().filter((p) => p.id !== preset.id);
        saveUserPresets(next);
        if (activePresetId === preset.id) activePresetId = null;
        showPresetFeedback(`Removed preset “${preset.name}”.`);
        renderPresets();
      });
      wrapper.appendChild(delBtn);
    }

    presetListEl.appendChild(wrapper);
  }
};

presetSaveToggle?.addEventListener("click", () => {
  clearPresetFeedback();
  const current = getCurrentPresetSelection();
  if (!current) {
    showPresetFeedback("Select a target output format or tool card first, then save it as a preset.", true);
    return;
  }
  presetSaveForm?.classList.remove("hidden");
  presetSaveForm?.classList.add("flex");
  if (presetNameInput) {
    presetNameInput.value = current.from
      ? `${current.from.toUpperCase()} → ${current.to.toUpperCase()}`
      : `To ${current.to.toUpperCase()} (${current.converter})`;
    presetNameInput.focus();
    presetNameInput.select();
  }
});

presetCancelBtn?.addEventListener("click", () => {
  presetSaveForm?.classList.add("hidden");
  presetSaveForm?.classList.remove("flex");
  clearPresetFeedback();
});

presetSaveForm?.addEventListener("submit", (e: Event) => {
  e.preventDefault();
  const current = getCurrentPresetSelection();
  if (!current) {
    showPresetFeedback("Choose an output format before saving a preset.", true);
    return;
  }
  const name = (presetNameInput?.value ?? "").trim().slice(0, 40);
  if (!name) {
    showPresetFeedback("Enter a name for this preset.", true);
    presetNameInput?.focus();
    return;
  }

  const existing = loadUserPresets();
  if (existing.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    showPresetFeedback(`A preset named “${name}” already exists.`, true);
    return;
  }
  if (existing.length >= MAX_USER_PRESETS) {
    showPresetFeedback(`You can save up to ${MAX_USER_PRESETS} custom presets. Remove one to add another.`, true);
    return;
  }

  const created: ConversionPreset = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    from: current.from,
    to: current.to,
    converter: current.converter,
    builtIn: false,
    createdAt: Date.now(),
  };
  saveUserPresets([created, ...existing]);
  activePresetId = created.id;
  presetSaveForm.classList.add("hidden");
  presetSaveForm.classList.remove("flex");
  if (presetNameInput) presetNameInput.value = "";
  showPresetFeedback(`Saved preset “${created.name}” for quick reuse.`);
  renderPresets();
});

// Track selected tool source format whenever a tool card is clicked
document.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-tool-card]");
  if (!card) return;
  selectedToolFrom = card.dataset.from ?? "";
  activePresetId = null;
  renderPresets();
});

// ── Init ───────────────────────────────────────────────────────────────────────
updateSearchBar();
updateTabStyles();
renderPresets();
if (defaultTo && defaultConverter) {
  applyPresetTarget();
  resetPresetBtn?.classList.remove("hidden");
}
