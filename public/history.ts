// History page logic: expandable job rows, bulk selection, and in-page confirm modal deletion.

import {
  arrowPath,
  chunk,
  deleteConfirmMessage,
  deleteResultMessage,
  selectionState,
} from "../src/helpers/historySelection";

const webroot = document.querySelector<HTMLMetaElement>("meta[name='webroot']")?.content ?? "";
const DELETE_BATCH_SIZE = 100;

for (const toggle of Array.from(document.querySelectorAll<HTMLElement>(".job-details-toggle"))) {
  toggle.addEventListener("click", () => {
    const jobId = toggle.dataset.jobId;
    const detailsRow = document.getElementById(`details-${jobId}`);
    const arrow = document.getElementById(`arrow-${jobId}`);
    if (!detailsRow || !arrow) return;
    detailsRow.classList.toggle("hidden");
    arrow.innerHTML = arrowPath(detailsRow.classList.contains("hidden"));
  });
}

const selectAll = document.getElementById("select-all") as HTMLInputElement | null;
const jobCheckboxes = Array.from(
  document.querySelectorAll<HTMLInputElement>('[data-checkbox-type="job"]'),
);
const deleteButton = document.getElementById("delete-selected-btn") as HTMLButtonElement | null;
const selectedCount = document.getElementById("selected-count");
const feedback = document.getElementById("history-feedback");

const showFeedback = (message: string, isError = false) => {
  if (!feedback) return;
  feedback.textContent = message;
  feedback.classList.remove("hidden", "text-rose-600", "dark:text-rose-400", "text-ink-secondary");
  feedback.classList.add(isError ? "text-rose-600" : "text-ink-secondary");
  if (isError) feedback.classList.add("dark:text-rose-400");
};

const confirmInPage = (title: string, message: string): Promise<boolean> => {
  const modal = document.getElementById("app-confirm-modal");
  const titleEl = document.getElementById("app-confirm-title");
  const messageEl = document.getElementById("app-confirm-message");
  const okBtn = document.getElementById("app-confirm-ok");
  const cancelBtn = document.getElementById("app-confirm-cancel");

  if (!modal || !titleEl || !messageEl || !okBtn || !cancelBtn) {
    return Promise.resolve(true);
  }

  titleEl.textContent = title;
  messageEl.textContent = message;
  modal.classList.remove("hidden");
  modal.classList.add("flex");

  return new Promise((resolve) => {
    const cleanup = (result: boolean) => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (e: Event) => {
      if (e.target === modal) cleanup(false);
    };

    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
  });
};

const updateDeleteButton = (): void => {
  const { count } = selectionState(jobCheckboxes.map((cb) => cb.checked));
  if (deleteButton) deleteButton.disabled = count === 0;
  if (selectedCount) selectedCount.textContent = String(count);
};

selectAll?.addEventListener("change", () => {
  for (const checkbox of jobCheckboxes) checkbox.checked = selectAll.checked;
  updateDeleteButton();
});

for (const checkbox of jobCheckboxes) {
  checkbox.addEventListener("change", () => {
    const { all, some } = selectionState(jobCheckboxes.map((cb) => cb.checked));
    if (selectAll) {
      selectAll.checked = all;
      selectAll.indeterminate = some;
    }
    updateDeleteButton();
  });
}

const handleDeleteClick = async () => {
  const jobIds = jobCheckboxes.filter((cb) => cb.checked).map((cb) => cb.dataset.jobId ?? "");
  if (jobIds.length === 0) return;

  const confirmed = await confirmInPage("Delete selected jobs", deleteConfirmMessage(jobIds.length));
  if (!confirmed) return;

  try {
    let deleted = 0;
    let failed = 0;
    let requestFailures = 0;
    for (const batch of chunk(jobIds, DELETE_BATCH_SIZE)) {
      const res = await fetch(`${webroot}/delete-multiple`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobIds: batch }),
      });
      if (!res.ok) {
        requestFailures += 1;
        failed += batch.length;
        continue;
      }
      const data = (await res.json()) as { deleted?: number; failed?: number };
      deleted += data.deleted ?? 0;
      failed += data.failed ?? 0;
    }
    if (deleted === 0 && requestFailures > 0) {
      throw new Error("All delete requests failed");
    }
    const { message, reload } = deleteResultMessage({ success: failed === 0, deleted, failed });
    showFeedback(message, failed > 0);
    if (reload) window.location.reload();
  } catch (error) {
    console.error("Error deleting jobs:", error);
    showFeedback("An error occurred while deleting jobs. Please try again.", true);
  }
};

deleteButton?.addEventListener("click", () => void handleDeleteClick());
