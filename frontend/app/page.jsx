"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ShieldCheck, ArrowRight, Database, Layers, Download, Check, Globe, Play, Sparkles } from "lucide-react";
import { useAuthGuard } from "../lib/useAuth";
import { api } from "../lib/api";

export default function HomePage() {
  const { user, loading } = useAuthGuard();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (user) {
      api.getDashboardStats()
        .then((res) => {
          if (res.data) setStats(res.data);
        })
        .catch(() => {});
    }
  }, [user]);

  return (
    <div className="min-h-screen bg-[#0e0e0e] text-[#ffffff] flex flex-col justify-between selection:bg-blue-600 selection:text-white">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#0e0e0e]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] border border-white/[0.1] text-blue-500">
              <Activity className="h-5 w-5" />
            </div>
            <span className="font-semibold text-lg tracking-tight text-white">PriceScope</span>
          </div>

          <div className="flex items-center gap-4">
            {!loading && user ? (
              <Link
                href="/dashboard"
                className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-all shadow-sm"
              >
                Go to Workspace ({user.email}) &rarr;
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-all shadow-sm"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-5xl px-6 py-20 flex-1 flex flex-col justify-center items-center text-center">
        {/* Subtle status badge */}
        <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-1 text-xs font-medium text-zinc-300 mb-8">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
          <span>PriceScope Intelligence Engine v2.0</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-white max-w-3xl leading-[1.15] mb-6">
          Competitor price tracking, built for precision.
        </h1>

        <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto mb-10 leading-relaxed font-normal">
          Extract, normalize, and monitor product catalog prices across multiple competitors. With mode-agnostic incremental discovery, duplicate items are automatically skipped and price changes are tracked cleanly.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-3.5 mb-16">
          {!loading && user ? (
            <Link
              href="/dashboard"
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-all shadow-md active:translate-y-0.5"
            >
              Open Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/register"
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-all shadow-md active:translate-y-0.5"
              >
                Launch Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="rounded-lg border border-white/[0.12] bg-[#161616] px-6 py-3 text-sm font-semibold text-zinc-200 hover:bg-[#1f1f1f] hover:border-white/[0.2] transition-all"
              >
                Sign In
              </Link>
            </>
          )}
        </div>

        {/* LOGGED IN: Real Live Workspace Card */}
        {!loading && user && (
          <div className="w-full max-w-3xl rounded-xl border border-white/[0.1] bg-[#161616] p-6 text-left shadow-2xl mb-16">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-500"></span>
                <span className="text-xs font-semibold text-white">Your Workspace Overview</span>
              </div>
              <Link href="/dashboard" className="text-[11px] text-blue-400 hover:underline">
                View Full Metrics &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-white/[0.08]">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">Competitors</span>
                <strong className="text-xl font-bold text-white">{stats?.totalCompetitors ?? 0}</strong>
              </div>
              <div>
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">Scraped Products</span>
                <strong className="text-xl font-bold text-emerald-400">{stats?.totalScrapedItems ?? 0}</strong>
              </div>
              <div>
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">Latest Task</span>
                <strong className="text-sm font-bold text-white capitalize block truncate mt-1">
                  {stats?.latestTask ? stats.latestTask.competitorId?.name || "Completed" : "No runs yet"}
                </strong>
              </div>
              <div>
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">Latest Status</span>
                <strong className="text-sm font-bold text-blue-400 block uppercase mt-1">
                  {stats?.latestTask?.status || "Idle"}
                </strong>
              </div>
            </div>

            <div className="pt-4 flex items-center justify-between text-xs text-zinc-400">
              <span>Account: {user.email}</span>
              <Link
                href="/tasks"
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-1"
              >
                <Play className="h-3 w-3 fill-current" /> Launch Crawling Task
              </Link>
            </div>
          </div>
        )}

        {/* LOGGED OUT: Clean Product Capabilities Architecture */}
        {(!user || loading) && (
          <div className="w-full max-w-3xl rounded-xl border border-white/[0.08] bg-[#141414] p-6 text-left shadow-2xl mb-16">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400"></span>
                <span className="text-xs font-semibold text-white">How PriceScope Works</span>
              </div>
              <span className="text-[11px] text-zinc-500">Autonomous &amp; SSRF-Protected</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 border-b border-white/[0.08]">
              <div className="bg-[#181818] p-3.5 rounded-lg border border-white/[0.04]">
                <span className="text-[11px] font-semibold text-blue-400 block mb-1">1. Add Competitors</span>
                <p className="text-xs text-zinc-400">
                  Register any competitor domain without restrictive product requirements.
                </p>
              </div>
              <div className="bg-[#181818] p-3.5 rounded-lg border border-white/[0.04]">
                <span className="text-[11px] font-semibold text-emerald-400 block mb-1">2. Run Crawls</span>
                <p className="text-xs text-zinc-400">
                  Extract product listings across full sites, categories with pagination, or URLs.
                </p>
              </div>
              <div className="bg-[#181818] p-3.5 rounded-lg border border-white/[0.04]">
                <span className="text-[11px] font-semibold text-amber-400 block mb-1">3. Track &amp; Export</span>
                <p className="text-xs text-zinc-400">
                  Observe price history changes and export data to CSV, Excel, or JSON.
                </p>
              </div>
            </div>

            <div className="pt-4 flex items-center justify-between text-xs text-zinc-500">
              <span>Zero third-party scraper dependencies</span>
              <span className="text-zinc-400 font-medium">Ready for immediate deployment</span>
            </div>
          </div>
        )}

        {/* 3 Core Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-left w-full">
          <div className="rounded-xl border border-white/[0.08] bg-[#161616] p-6 hover:border-white/[0.16] transition-colors">
            <Layers className="h-5 w-5 text-blue-400 mb-3" />
            <h2 className="text-sm font-semibold text-white mb-1.5">5 Crawling Scenarios</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Crawl full websites, categories with pagination, URL patterns, specific pages, or single product endpoints.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#161616] p-6 hover:border-white/[0.16] transition-colors">
            <Database className="h-5 w-5 text-emerald-400 mb-3" />
            <h2 className="text-sm font-semibold text-white mb-1.5">Smart Incremental Engine</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Never re-inserts existing products. Automatically updates price changes into historical observation logs.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#161616] p-6 hover:border-white/[0.16] transition-colors">
            <Download className="h-5 w-5 text-amber-400 mb-3" />
            <h2 className="text-sm font-semibold text-white mb-1.5">Multi-Format Pipeline</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Download clean competitor catalogs in CSV, formatted Excel (.xlsx), or JSON with a single click.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] py-8 text-center text-xs text-zinc-500">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>PriceScope &mdash; Real-World Competitor Intelligence Engine.</span>
          <span className="font-mono text-zinc-600">Built for high accuracy &amp; zero duplication.</span>
        </div>
      </footer>
    </div>
  );
}
