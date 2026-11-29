"use client";

import { useEffect, useState } from "react";
import AppNav from "../../components/AppNav";
import { api } from "../../lib/api";
import { useAuthGuard } from "../../lib/useAuth";
import { Layers, Plus, Play, CheckCircle2, AlertTriangle, XCircle, Clock, ExternalLink, Trash2 } from "lucide-react";

export default function TasksPage() {
  const { user, loading: authLoading } = useAuthGuard({ requireAuth: true });
  const [tasks, setTasks] = useState([]);
  const [competitors, setCompetitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Form State
  const [selectedCompetitor, setSelectedCompetitor] = useState("");
  const [scope, setScope] = useState("category");
  const [targetUrl, setTargetUrl] = useState("");
  const [urlPattern, setUrlPattern] = useState("");
  const [pageLimitMode, setPageLimitMode] = useState("50");
  const [customPages, setCustomPages] = useState("50");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [tRes, cRes] = await Promise.all([api.getTasks(), api.getCompetitors()]);
      setTasks(tRes.data || []);
      setCompetitors(cRes.data || []);
      if (cRes.data && cRes.data.length > 0) {
        setSelectedCompetitor(cRes.data[0]._id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  // Real-time polling: If any task is currently "running", poll every 3 seconds
  useEffect(() => {
    const hasRunningTask = tasks.some((t) => t.status === "running");
    if (!hasRunningTask) return;

    const interval = setInterval(async () => {
      try {
        const tRes = await api.getTasks();
        setTasks(tRes.data || []);
      } catch (err) {
        console.warn("Polling error:", err.message);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [tasks]);

  const handleLaunch = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const resolvedPages =
        scope === "single_product" || scope === "specific_page"
          ? 1
          : pageLimitMode === "custom"
          ? Math.max(1, parseInt(customPages, 10) || 50)
          : parseInt(pageLimitMode, 10) || 50;

      await api.launchTask({
        competitorId: selectedCompetitor,
        scope,
        targetUrl,
        urlPattern: urlPattern || undefined,
        maxPages: resolvedPages,
      });

      setTargetUrl("");
      setUrlPattern("");
      setShowModal(false);
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to launch scraping task.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!confirm("Are you sure you want to delete this scraping task?")) return;
    try {
      setDeletingId(taskId);
      await api.deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t._id !== taskId));
    } catch (err) {
      console.error("Delete task failed:", err);
      alert(err.message || "Failed to delete task.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#0e0e0e] text-white selection:bg-blue-600 selection:text-white">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Scraping Tasks</h1>
            <p className="text-sm text-[#8e95aa] mt-1">
              Multi-mode web crawling engine (Entire Website, Category, Section, Page, Single Product).
            </p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            disabled={competitors.length === 0}
            className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-blue-500 disabled:opacity-50 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Launch Scraping Task
          </button>
        </div>

        {loading ? (
          <div className="p-12 text-center text-[#8e95aa]">Loading tasks...</div>
        ) : tasks.length === 0 ? (
          <div className="rounded-xl border border-[#242938] bg-[#12141c] p-12 text-center">
            <Layers className="mx-auto h-8 w-8 text-[#454d63] mb-3" />
            <h3 className="text-sm font-semibold text-white">No tasks configured</h3>
            <p className="text-xs text-[#8e95aa] mt-1 max-w-sm mx-auto">
              Launch a crawling task across a whole website or specific category to discover products.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {tasks.map((task) => (
              <div
                key={task._id}
                className="rounded-xl border border-[#242938] bg-[#12141c] p-5 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1e2230]">
                  <div className="flex items-center gap-3">
                    {task.status === "completed" && (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                    )}
                    {task.status === "partial" && (
                      <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                    )}
                    {(task.status === "failed" || task.status === "interrupted") && (
                      <XCircle className="h-5 w-5 text-red-400 shrink-0" />
                    )}
                    {task.status === "running" && (
                      <Clock className="h-5 w-5 text-blue-400 animate-spin shrink-0" />
                    )}

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white capitalize text-sm">
                          {task.competitorId?.name} — {task.scope.replace("_", " ")}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded uppercase ${
                            task.status === "completed"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : task.status === "running"
                              ? "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                              : task.status === "partial"
                              ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                              : "bg-red-500/10 text-red-400 border border-red-500/20"
                          }`}
                        >
                          {task.status}
                        </span>
                      </div>
                      <span className="text-xs text-[#8e95aa] block mt-0.5" suppressHydrationWarning>
                        Started: {new Date(task.startedAt).toLocaleString()} • Discovered:{" "}
                        <strong className="text-white">{task.productsDiscovered} products</strong> (
                        {task.pagesCrawled} pages)
                      </span>
                      {task.stopReason && (
                        <span className="text-[11px] text-[#8e95aa] block mt-1">
                          Stop reason: {task.stopReason}
                        </span>
                      )}

                      {/* Explicit Incremental Scraping Breakdown Metrics */}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium">
                          +{task.newProductsCount || 0} New Products
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 font-medium">
                          {task.existingProductsCount || 0} Existing Products
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#1e2230] text-[#8e95aa] border border-[#2d3345]">
                          {task.duplicatesSkipped || task.existingProductsCount || 0} Duplicates Skipped
                        </span>
                        {(task.failedExtractions > 0 || task.errorSummary) && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20 font-medium">
                            {task.failedExtractions || 1} Failed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <a
                      href={task.targetUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex items-center gap-1 text-xs text-[#8e95aa] hover:text-white line-clamp-1 max-w-xs"
                    >
                      {task.targetUrl}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>

                    <button
                      onClick={() => handleDeleteTask(task._id)}
                      disabled={deletingId === task._id}
                      className="p-1.5 text-[#8e95aa] hover:text-red-400 hover:bg-red-500/10 rounded transition-colors disabled:opacity-50"
                      title="Delete task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {task.errorSummary && (
                  <div className="mt-3 text-xs text-red-400 bg-red-500/10 p-2.5 rounded border border-red-500/20">
                    <strong>Notice:</strong> {task.errorSummary}
                  </div>
                )}
                {(task.failedUrls?.length > 0 || task.skippedUrls?.length > 0) && (
                  <details className="mt-3 rounded border border-[#2d3345] bg-[#0e1017] p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-[#c5cada]">
                      URL report: {task.failedUrls?.length || 0} failed, {task.skippedUrls?.length || 0} skipped
                    </summary>
                    {task.failedUrls?.length > 0 && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold text-red-300">Failed</p>
                        <ul className="mt-1 space-y-2">
                          {task.failedUrls.map((failure, index) => (
                            <li key={`failed-${failure.url}-${index}`} className="text-xs">
                              <code className="break-all text-[#c5cada]">{failure.url}</code>
                              <p className="mt-0.5 break-words text-red-300">{failure.reason}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {task.skippedUrls?.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-semibold text-amber-300">Skipped</p>
                        <ul className="mt-1 space-y-2">
                          {task.skippedUrls.map((skipped, index) => (
                            <li key={`skipped-${skipped.url}-${index}`} className="text-xs">
                              <code className="break-all text-[#c5cada]">{skipped.url}</code>
                              <p className="mt-0.5 break-words text-amber-300">{skipped.reason}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </details>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Launch Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-lg rounded-xl border border-[#242938] bg-[#12141c] p-6 shadow-2xl">
              <h2 className="text-lg font-bold text-white mb-1">Launch Scraping Task</h2>
              <p className="text-xs text-[#8e95aa] mb-5">
                Configure real-world crawling mode, target scope, and link discovery bounds.
              </p>

              {error && (
                <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                  {error}
                </div>
              )}

              <form onSubmit={handleLaunch} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Select Competitor
                  </label>
                  <select
                    value={selectedCompetitor}
                    onChange={(e) => setSelectedCompetitor(e.target.value)}
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    {competitors.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.domain})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Scraping Scope / Mode
                  </label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="category">Mode 4: Category-Based Scraping (Follows Pagination)</option>
                    <option value="single_product">Mode 3: Specific Single Product</option>
                    <option value="specific_page">Mode 2: Specific Single Page</option>
                    <option value="section">Mode 5: Section or URL Pattern</option>
                    <option value="entire_website">Mode 1: Entire Website Crawling</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Target URL
                  </label>
                  <input
                    type="url"
                    required
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://books.toscrape.com/catalogue/category/books/travel_2/index.html"
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                  <span className="text-[11px] text-[#8e95aa] mt-1 block">
                    Must belong to the selected competitor's domain.
                  </span>
                </div>

                {scope === "section" && (
                  <div>
                    <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                      URL Pattern (Inclusion Filter)
                    </label>
                    <input
                      type="text"
                      value={urlPattern}
                      onChange={(e) => setUrlPattern(e.target.value)}
                      placeholder="e.g. /travel_2/ or /electronics/"
                      className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}

                {(scope === "category" || scope === "entire_website" || scope === "section") && (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold uppercase text-zinc-400 mb-1">
                      Crawl Page Limit (Upper Boundary)
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={pageLimitMode}
                        onChange={(e) => {
                          setPageLimitMode(e.target.value);
                          if (e.target.value !== "custom") {
                            setCustomPages(e.target.value);
                          }
                        }}
                        className="w-full rounded-md border border-white/[0.1] bg-[#161616] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      >
                        <option value="10">10 Pages</option>
                        <option value="20">20 Pages</option>
                        <option value="50">50 Pages (Standard)</option>
                        <option value="100">100 Pages</option>
                        <option value="250">250 Pages</option>
                        <option value="500">500 Pages</option>
                        <option value="1000">1,000 Pages</option>
                        <option value="2500">2,500 Pages</option>
                        <option value="custom">Custom Limit...</option>
                      </select>

                      {pageLimitMode === "custom" && (
                        <input
                          type="number"
                          min={1}
                          max={5000}
                          placeholder="e.g. 13 or 750"
                          value={customPages}
                          onChange={(e) => setCustomPages(e.target.value)}
                          className="w-full rounded-md border border-white/[0.1] bg-[#161616] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-blue-500 focus:outline-none font-mono"
                        />
                      )}
                    </div>

                    <p className="text-[11px] text-zinc-500">
                      The crawler processes up to this many eligible pages (e.g. 50 pages &times; 20 products = 1,000 products). If the site has fewer pages, it finishes automatically when pagination ends.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-3.5 py-2 text-xs font-medium text-[#8e95aa] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {submitting ? "Starting task..." : "Launch Task"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
