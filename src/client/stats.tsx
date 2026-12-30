/** @jsxImportSource react */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type RangeOption = "7" | "14" | "30" | "all";

interface TimelinePoint {
  date: string;
  label: string;
  succeeded: number;
  failed: number;
  pending: number;
  total: number;
}

interface FormatStat {
  format: string;
  succeeded: number;
  failed: number;
  total: number;
}

interface RecentJob {
  id: number;
  dateCreated: string;
  status: string;
  numFiles: number;
  succeeded: number;
  failed: number;
  pending: number;
  formats: string[];
}

interface StatsResponse {
  range: RangeOption;
  generatedAt: string;
  summary: {
    total: number;
    succeeded: number;
    failed: number;
    pending: number;
    successRate: number;
    totalJobs: number;
  };
  timeline: TimelinePoint[];
  formats: FormatStat[];
  recentJobs: RecentJob[];
  catalog: {
    total: number;
    ready: number;
  };
}

const RANGE_OPTIONS: { id: RangeOption; label: string }[] = [
  { id: "7", label: "7 Days" },
  { id: "14", label: "14 Days" },
  { id: "30", label: "30 Days" },
  { id: "all", label: "All Time" },
];

const COLORS = {
  succeeded: "#22d3ee",
  failed: "#f43f5e",
  pending: "#8b5cf6",
};

function getWebroot(): string {
  return document.querySelector<HTMLMetaElement>("meta[name='webroot']")?.content ?? "";
}

function useIsDark(): boolean {
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains("dark"),
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatsDashboard() {
  const webroot = useMemo(getWebroot, []);
  const isDark = useIsDark();
  const [range, setRange] = useState<RangeOption>("7");
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(
    async (selectedRange: RangeOption) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${webroot}/api/stats?days=${selectedRange}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`);
        }
        const json = (await res.json()) as StatsResponse;
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load analytics");
      } finally {
        setLoading(false);
      }
    },
    [webroot],
  );

  useEffect(() => {
    void loadStats(range);
  }, [loadStats, range]);

  const handleExportCsv = useCallback(async () => {
    setExporting(true);
    setError(null);
    try {
      const res = await fetch(`${webroot}/api/stats/export?days=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`CSV export failed (${res.status})`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const fallbackName = `convertx-analytics-${range === "all" ? "all-time" : `${range}d`}.csv`;
      const downloadName = match?.[1] ?? fallbackName;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export CSV");
    } finally {
      setExporting(false);
    }
  }, [range, webroot]);

  const axisColor = isDark ? "#8b8fc0" : "#676a8c";
  const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)";
  const tooltipStyle = {
    backgroundColor: isDark ? "#101128" : "#ffffff",
    borderColor: isDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.12)",
    borderRadius: "12px",
    fontSize: "12px",
    color: isDark ? "#f4f5ff" : "#0f1028",
  };

  const pieData = useMemo(() => {
    if (!data) return [];
    const items = [
      { name: "Successful", value: data.summary.succeeded, color: COLORS.succeeded },
      { name: "Failed", value: data.summary.failed, color: COLORS.failed },
      { name: "In Progress", value: data.summary.pending, color: COLORS.pending },
    ];
    return items.filter((item) => item.value > 0);
  }, [data]);

  const hasActivity = Boolean(data && data.summary.total > 0);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Conversion analytics
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Live counts of successful and failed file conversions recorded in this workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Date range"
            className="inline-flex max-w-full overflow-x-auto rounded-lg border border-line bg-canvas p-1"
          >
            {RANGE_OPTIONS.map((option) => {
              const active = option.id === range;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(option.id)}
                  className={
                    active
                      ? "cx-grad shrink-0 whitespace-nowrap cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold text-white shadow-sm shadow-violet-600/30 transition-all"
                      : "shrink-0 whitespace-nowrap cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            disabled={exporting || loading}
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v1a2 2 0 002 2h12a2 2 0 002-2v-1"
              />
            </svg>
            <span>{exporting ? "Exporting..." : "Export CSV"}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadStats(range)}
            className="btn-secondary px-3.5 py-2 text-xs"
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
          <a href={`${webroot}/#workbench`} className="btn-primary px-4 py-2 text-xs">
            Convert File
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
            Total Files
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-ink sm:text-3xl">
            {data ? data.summary.total.toLocaleString() : "—"}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {data ? `${data.summary.totalJobs.toLocaleString()} conversion jobs` : "Loading"}
          </p>
        </div>

        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
            Successful
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-3xl">
            {data ? data.summary.succeeded.toLocaleString() : "—"}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Completed cleanly</p>
        </div>

        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
            Failed
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400 sm:text-3xl">
            {data ? data.summary.failed.toLocaleString() : "—"}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Needs retry or format change</p>
        </div>

        <div className="panel p-4 sm:p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
            Success Rate
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-brand sm:text-3xl">
            {data ? `${data.summary.successRate}%` : "—"}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {data ? `${data.catalog.ready.toLocaleString()} tools ready locally` : "Loading"}
          </p>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Stacked/Grouped Bar Chart: Recent Success vs Failed */}
        <section className="panel min-w-0 p-4 sm:p-5 lg:col-span-2">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                Successful vs Failed Conversions
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Daily conversion outcomes for the selected window.
              </p>
            </div>
            {data && (
              <span className="shrink-0 text-xs text-ink-muted">
                Updated {new Date(data.generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data?.timeline ?? []}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={{ stroke: gridColor }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: isDark ? "#1e293b80" : "#f1f5f9" }} />
                <Legend wrapperStyle={{ fontSize: "12px", color: axisColor }} />
                <Bar
                  dataKey="succeeded"
                  name="Successful"
                  fill={COLORS.succeeded}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
                <Bar
                  dataKey="failed"
                  name="Failed"
                  fill={COLORS.failed}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {data && !hasActivity && (
            <p className="mt-2 text-center text-xs text-ink-muted">
              No conversions recorded yet in this period. Run a conversion to see live counts appear here.
            </p>
          )}
        </section>

        {/* Donut Chart: Outcome Breakdown */}
        <section className="panel flex min-w-0 flex-col p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-bold text-ink">
              Outcome Breakdown
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Share of succeeded, failed, and pending files.
            </p>
          </div>

          {pieData.length > 0 ? (
            <div className="relative h-64 w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={88}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-6">
                <span className="font-display text-2xl font-extrabold tabular-nums text-ink">
                  {data?.summary.total ?? 0}
                </span>
                <span className="text-[11px] font-medium text-ink-muted">files</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-subtle px-4 py-10 text-center">
              <p className="text-sm font-medium text-ink">No conversion data yet</p>
              <p className="text-xs text-ink-muted">
                Convert an image, PDF, video, or data file to populate this breakdown.
              </p>
              <a href={`${webroot}/#workbench`} className="btn-primary mt-1 px-4 py-2 text-xs">
                Start Converting
              </a>
            </div>
          )}
        </section>
      </div>

      {/* Formats Chart + Recent Jobs Table */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Top Output Formats */}
        <section className="panel min-w-0 p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-bold text-ink">
              Top Output Formats
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Most requested target file types.
            </p>
          </div>

          {data && data.formats.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.formats}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="format"
                    width={52}
                    tick={{ fill: axisColor, fontSize: 12, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar
                    dataKey="succeeded"
                    name="Successful"
                    stackId="fmt"
                    fill={COLORS.succeeded}
                    radius={[0, 0, 0, 0]}
                    barSize={18}
                  />
                  <Bar
                    dataKey="failed"
                    name="Failed"
                    stackId="fmt"
                    fill={COLORS.failed}
                    radius={[0, 4, 4, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-line bg-subtle px-4 text-center text-xs text-ink-muted">
              Format distribution appears once files are converted.
            </div>
          )}
        </section>

        {/* Recent Jobs Table */}
        <section className="panel min-w-0 overflow-hidden p-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                Recent Conversion Jobs
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Latest activity with per-job success and failure totals.
              </p>
            </div>
            <a
              href={`${webroot}/history`}
              className="text-xs font-semibold text-brand hover:text-brand-hover"
            >
              View history →
            </a>
          </div>

          {data && data.recentJobs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-line bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th className="px-5 py-3">Job</th>
                    <th className="px-4 py-3">Formats</th>
                    <th className="px-4 py-3">Succeeded</th>
                    <th className="px-4 py-3">Failed</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-5 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.recentJobs.map((job) => (
                    <tr key={job.id} className="transition-colors hover:bg-subtle">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-ink">
                        #{job.id}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">
                        {job.formats.length > 0 ? job.formats.join(", ") : `${job.numFiles} file(s)`}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {job.succeeded}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {job.failed}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                        {formatDateTime(job.dateCreated)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <a
                          href={`${webroot}/results/${job.id}`}
                          className="text-xs font-semibold text-brand hover:text-brand-hover"
                        >
                          Open
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-medium text-ink">No conversion jobs recorded yet</p>
              <p className="mt-1 text-xs text-ink-muted">
                Every file converted in ConvertX is tracked here automatically (in-memory for this session).
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const rootEl = document.getElementById("stats-root");
if (rootEl) {
  createRoot(rootEl).render(<StatsDashboard />);
}
