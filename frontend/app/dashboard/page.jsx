"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppNav from "../../components/AppNav";
import { api } from "../../lib/api";
import { useAuthGuard } from "../../lib/useAuth";
import { Building2, Globe, Clock, Layers, ArrowUpRight, CheckCircle2, Play, ExternalLink } from "lucide-react";

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuthGuard({ requireAuth: true });
  const [stats, setStats] = useState({
    totalCompetitors: 0,
    totalScrapedItems: 0,
    latestTask: null,
    recentItems: [],
  });
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const res = await api.getDashboardStats();
      if (res.data) {
        setStats(res.data);
      }
    } catch (err) {
      console.error("Dashboard stats error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadDashboard();
    }
  }, [user]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0e0e0e] text-xs font-mono text-zinc-500">
        Verifying session...
      </div>
    );
  }

  const { totalCompetitors, totalScrapedItems, latestTask, recentItems } = stats;

  return (
    <div className="min-h-screen bg-[#0e0e0e] text-white selection:bg-blue-600 selection:text-white">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-6 py-10">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Overview</h1>
            <p className="text-xs text-zinc-400 mt-1 font-normal">
              Real-time competitive intelligence, crawler activity, and extracted product catalog.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/tasks"
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-500 transition-all cursor-pointer active:translate-y-0.5"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Launch Scraping Task
            </Link>

            <Link
              href="/competitors"
              className="flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#161616] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-[#1f1f1f] hover:border-white/[0.2] transition-all"
            >
              Add Competitor
            </Link>
          </div>
        </div>

        {/* Real Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
          <div className="rounded-xl border border-white/[0.08] bg-[#161616] p-6 shadow-sm">
            <div className="flex items-center justify-between text-zinc-400 mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Monitored Competitors</span>
              <Building2 className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-3xl font-bold text-white tracking-tight">{totalCompetitors}</div>
            <p className="text-xs text-zinc-500 mt-1">Distinct verified domains</p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#161616] p-6 shadow-sm">
            <div className="flex items-center justify-between text-zinc-400 mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Total Scraped Products</span>
              <Globe className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-3xl font-bold text-white tracking-tight">{totalScrapedItems}</div>
            <p className="text-xs text-zinc-500 mt-1">Unique products across all scopes</p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#161616] p-6 shadow-sm">
            <div className="flex items-center justify-between text-zinc-400 mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Latest Crawler Outcome</span>
              <Layers className="h-4 w-4 text-zinc-400" />
            </div>
            {latestTask ? (
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded uppercase ${
                      latestTask.status === "completed"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                    }`}
                  >
                    {latestTask.status}
                  </span>
                  <span className="text-xs text-zinc-400 truncate max-w-[150px]">
                    {latestTask.competitorId?.name}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-1.5">
                  Found {latestTask.productsDiscovered} items ({latestTask.pagesCrawled} pages)
                </p>
              </div>
            ) : (
              <div>
                <div className="text-sm font-semibold text-zinc-400">No Runs Yet</div>
                <p className="text-xs text-zinc-500 mt-1">Launch a task to collect data</p>
              </div>
            )}
          </div>
        </div>

        {/* Recently Scraped Products Section */}
        <div className="rounded-xl border border-white/[0.08] bg-[#161616] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-sm font-semibold text-white">Recently Extracted Products</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Live items stored in your competitor catalog.</p>
            </div>

            <Link
              href="/scraped-data"
              className="flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
            >
              <span>View All Catalog ({totalScrapedItems})</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-zinc-500">Refreshing dashboard metrics...</div>
          ) : recentItems.length === 0 ? (
            <div className="p-12 text-center">
              <Globe className="mx-auto h-8 w-8 text-zinc-600 mb-2.5" />
              <h3 className="text-sm font-semibold text-white">No scraped products yet</h3>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                First add a competitor, then run a crawling task to discover product listings and pricing.
              </p>
              <div className="mt-4">
                <Link
                  href="/competitors"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition-colors shadow-sm"
                >
                  Add Competitor
                </Link>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111111] text-[11px] uppercase tracking-wider text-zinc-400 border-b border-white/[0.08]">
                  <tr>
                    <th className="px-6 py-3 font-medium">Product / URL</th>
                    <th className="px-6 py-3 font-medium">Competitor</th>
                    <th className="px-6 py-3 font-medium">Observed Price</th>
                    <th className="px-6 py-3 font-medium">Stock Status</th>
                    <th className="px-6 py-3 font-medium text-right">Extracted At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {recentItems.map((item) => (
                    <tr key={item._id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-6 py-3.5">
                        <div className="font-medium text-white line-clamp-1">{item.title}</div>
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="flex items-center gap-1 text-[11px] text-zinc-500 hover:text-blue-400 line-clamp-1 mt-0.5"
                        >
                          {item.sourceUrl}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </td>

                      <td className="px-6 py-3.5 text-zinc-400 font-medium">
                        {item.competitorId?.name || "Competitor"}
                      </td>

                      <td className="px-6 py-3.5">
                        {item.price ? (
                          <span className="font-semibold text-white font-mono">
                            {item.currency} {item.price}
                          </span>
                        ) : (
                          <span className="text-zinc-600 font-mono">N/A</span>
                        )}
                      </td>

                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            item.availability === "InStock"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : "bg-red-500/10 text-red-400 border border-red-500/20"
                          }`}
                        >
                          {item.availability}
                        </span>
                      </td>

                      <td className="px-6 py-3.5 text-right font-mono text-[11px] text-zinc-500" suppressHydrationWarning>
                        {new Date(item.scrapedAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
