// Results page logic — monitors conversion progress via polling.
// Loaded as a <script> tag on the results page.

const webroot = document.querySelector<HTMLMetaElement>("meta[name='webroot']")!.content;
const jobId = window.location.pathname.split("/").pop();
const main = document.querySelector("main")!;
let progressElem = document.querySelector<HTMLProgressElement>("progress");

// ── Progress polling ───────────────────────────────────────────────────────────
function refreshData(): void {
  if (progressElem && progressElem.value !== progressElem.max) {
    fetch(`${webroot}/progress/${encodeURIComponent(jobId ?? "")}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`POST /progress failed: ${res.status}`);
        }
        main.innerHTML = await res.text();
      })
      .catch((err) => console.log(err));

    setTimeout(refreshData, 1000);
  }

  progressElem = document.querySelector<HTMLProgressElement>("progress");
}

refreshData();

// ── Download-all handler (delegated: the article is re-rendered while polling) ─
document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest("[data-action='download-all']");
  if (!button) return;

  const downloadLinks = document.querySelectorAll<HTMLAnchorElement>("tbody a[download]");

  // Staggered delays prevent browser throttling
  downloadLinks.forEach((link, index) => {
    setTimeout(() => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    }, index * 300);
  });
});
