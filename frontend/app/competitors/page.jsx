"use client";

import { useEffect, useState } from "react";
import AppNav from "../../components/AppNav";
import { api } from "../../lib/api";
import { useAuthGuard } from "../../lib/useAuth";
import { Building2, Plus, Globe, Trash2, ArrowRight, Download, Play, Layers } from "lucide-react";
import Link from "next/link";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function CompetitorsPage() {
  const { user, loading: authLoading } = useAuthGuard({ requireAuth: true });
  const [competitors, setCompetitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadCompetitors = async () => {
    try {
      setLoading(true);
      const res = await api.getCompetitors();
      setCompetitors(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadCompetitors();
    }
  }, [user]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await api.createCompetitor({ name, websiteUrl, notes });
      setName("");
      setWebsiteUrl("");
      setNotes("");
      setShowAddModal(false);
      await loadCompetitors();
    } catch (err) {
      setError(err.message || "Failed to create competitor.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this competitor and all associated scraped products?")) return;
    try {
      await api.deleteCompetitor(id);
      await loadCompetitors();
    } catch (err) {
      alert(err.message || "Failed to delete competitor.");
    }
  };

  return (
    <div className="min-h-screen bg-[#0e0e0e] text-white selection:bg-blue-600 selection:text-white">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Competitor Websites</h1>
            <p className="text-sm text-[#8e95aa] mt-1">
              Registered competitor domains available for web crawling and price observation.
            </p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-blue-500 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Competitor
          </button>
        </div>

        {loading ? (
          <div className="p-12 text-center text-[#8e95aa]">Loading competitors...</div>
        ) : competitors.length === 0 ? (
          <div className="rounded-xl border border-[#242938] bg-[#12141c] p-12 text-center">
            <Building2 className="mx-auto h-8 w-8 text-[#454d63] mb-3" />
            <h3 className="text-sm font-semibold text-white">No competitors registered</h3>
            <p className="text-xs text-[#8e95aa] mt-1">
              Add a competitor website (e.g. Walmart, Books to Scrape) to start scraping its pages.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {competitors.map((comp) => (
              <div
                key={comp._id}
                className="group relative rounded-xl border border-[#242938] bg-[#12141c] p-5 hover:border-[#3b435c] transition-all flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/10 border border-blue-500/20 text-blue-500">
                        <Globe className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-semibold text-white text-base group-hover:text-blue-400 transition-colors">
                          {comp.name}
                        </h2>
                        <span className="text-xs font-mono text-[#8e95aa]">{comp.domain}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDelete(comp._id)}
                      className="text-[#8e95aa] hover:text-red-400 p-1 rounded transition-colors"
                      title="Delete competitor"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {comp.notes && (
                    <p className="text-xs text-[#8e95aa] line-clamp-2 mt-2 mb-4 bg-[#090a0f] p-2.5 rounded border border-[#1e2230]">
                      {comp.notes}
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-[#1e2230] flex items-center justify-between mt-4">
                  <a
                    href={`${API_BASE}/api/v1/export/csv?competitorId=${comp._id}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-1 text-xs text-[#8e95aa] hover:text-white"
                  >
                    <Download className="h-3 w-3" />
                    Export CSV
                  </a>

                  <Link
                    href={`/scraped-data?competitorId=${comp._id}`}
                    className="flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300"
                  >
                    View Scraped Products
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-xl border border-[#242938] bg-[#12141c] p-6 shadow-2xl">
              <h2 className="text-lg font-bold text-white mb-1">Add Competitor</h2>
              <p className="text-xs text-[#8e95aa] mb-5">
                Register a competitor base website. No specific product URL is forced upfront.
              </p>

              {error && (
                <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                  {error}
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Competitor Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Walmart or Books to Scrape"
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Website URL
                  </label>
                  <input
                    type="url"
                    required
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://books.toscrape.com"
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Key pricing policies or competitor notes..."
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-3.5 py-2 text-xs font-medium text-[#8e95aa] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {submitting ? "Saving..." : "Save Competitor"}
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
