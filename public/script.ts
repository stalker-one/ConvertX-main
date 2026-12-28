// Clientside application logic for TinyWow-style tool hub and live converter workbench.

import { findPresetTarget } from "../src/helpers/findPresetTarget";

// ── State ──────────────────────────────────────────────────────────────────────
let fileType: string | null = null;
const fileNames: string[] = [];
let pendingFiles = 0;
let formatSelected = false;

const urlParams = new URLSearchParams(window.location.search);
let defaultTo = urlParams.get("to");
let defaultConverter = urlParams.get("converter");
let activeCategory = urlParams.get("category") ?? "all";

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

// ── Tool search & category filtering ───────────────────────────────────────────
const toolSearch = document.getElementById("tool-search") as HTMLInputElement | null;
const categoryTabs = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-category-tab]"));
const toolCards = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-tool-card]"));
const toolEmptyState = document.getElementById("tool-empty-state");

const applyToolFilters = (): void => {
  const query = (toolSearch?.value ?? "").toLowerCase().trim();
  let visibleCount = 0;

  for (const tab of categoryTabs) {
    const isActive = tab.dataset.categoryTab === activeCategory;
    tab.setAttribute("aria-selected", String(isActive));
    if (isActive) {
      tab.className =
        "category-tab shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-card px-3 py-1.5 text-xs font-semibold text-ink shadow-xs transition-colors sm:text-sm";
    } else {
      tab.className =
        "category-tab shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink sm:text-sm";
    }
  }

  for (const card of toolCards) {
    const matchesCategory = activeCategory === "all" || card.dataset.category === activeCategory;
    const matchesSearch = !query || (card.dataset.search ?? "").includes(query);
    const show = matchesCategory && matchesSearch;
    card.classList.toggle("hidden", !show);
    if (show) visibleCount += 1;
  }

  if (toolEmptyState) {
    toolEmptyState.classList.toggle("hidden", visibleCount > 0);
  }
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

for (const card of toolCards) {
  card.addEventListener("click", () => {
    const from = card.dataset.from ?? "";
    const to = card.dataset.to ?? "";
    const converter = card.dataset.converter ?? "";
    const title = card.dataset.title ?? "Convert files";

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
  });
}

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

applyToolFilters();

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

  const nameCell = document.createElement("td");
  nameCell.className = "font-medium text-ink";
  nameCell.textContent = file.name;

  const progressCell = document.createElement("td");
  const progress = document.createElement("progress");
  progress.setAttribute("max", "100");
  progress.className =
    "inline-block h-1.5 w-24 appearance-none overflow-hidden rounded-full bg-muted accent-brand";
  progressCell.appendChild(progress);

  const sizeCell = document.createElement("td");
  sizeCell.className = "font-mono text-xs text-ink-muted tabular-nums whitespace-nowrap";
  sizeCell.textContent = `${(file.size / 1024).toFixed(2)} kB`;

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
  const files = (e.target as HTMLInputElement).files;
  if (!files) return;
  for (const file of Array.from(files)) {
    handleFile(file);
  }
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
  const filename = target.parentElement?.parentElement?.children?.[0]?.textContent ?? "";
  const row = target.parentElement?.parentElement;
  row?.remove();

  const index = fileNames.indexOf(filename);
  if (index !== -1) {
    fileNames.splice(index, 1);
  }

  fileInput.value = "";
  resetIfNoFiles();
  postDelete({ filename }).catch(console.log);
};

// ── File upload via XHR ───────────────────────────────────────────────────────
const finishUpload = (): void => {
  pendingFiles -= 1;
  if (pendingFiles > 0) return;
  if (formatSelected && fileNames.length > 0) {
    convertButton.disabled = false;
  }
  convertButton.value = "Convert Files";
};

const failUpload = (file: File): void => {
  const row = (file as ExtendedFile).htmlRow;
  row?.remove();
  const index = fileNames.indexOf(file.name);
  if (index !== -1) {
    fileNames.splice(index, 1);
  }
  fileInput.value = "";
  finishUpload();
  resetIfNoFiles();
};

const uploadFile = (file: File): void => {
  convertButton.disabled = true;
  convertButton.value = "Uploading…";
  pendingFiles += 1;

  const formData = new FormData();
  formData.append("file", file, file.name);

  const xhr = new XMLHttpRequest();
  xhr.open("POST", `${webroot}/upload`, true);

  xhr.onload = (): void => {
    if (xhr.status < 200 || xhr.status >= 300) {
      failUpload(file);
      return;
    }

    try {
      JSON.parse(xhr.responseText);
    } catch {
      failUpload(file);
      return;
    }

    finishUpload();
    const progressbar = (file as ExtendedFile).htmlRow?.getElementsByTagName("progress");
    progressbar?.[0]?.parentElement?.remove();
  };

  xhr.upload.onprogress = (e: ProgressEvent): void => {
    const progressbar = (file as ExtendedFile).htmlRow?.getElementsByTagName("progress");
    if (progressbar?.[0] && e.total > 0) {
      progressbar[0].value = (100 * e.loaded) / e.total;
    }
  };

  xhr.onerror = (): void => {
    failUpload(file);
  };

  xhr.send(formData);
};

// ── Form submission ────────────────────────────────────────────────────────────
formConvert.addEventListener("submit", () => {
  const hiddenInput = document.querySelector<HTMLInputElement>("input[name='file_names']")!;
  hiddenInput.value = JSON.stringify(fileNames);
});

// ── Init ───────────────────────────────────────────────────────────────────────
updateSearchBar();
if (defaultTo && defaultConverter) {
  applyPresetTarget();
  resetPresetBtn?.classList.remove("hidden");
}
