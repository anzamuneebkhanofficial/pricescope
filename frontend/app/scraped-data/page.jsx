"use client";

import { useEffect, useState } from "react";
import AppNav from "../../components/AppNav";
import { api } from "../../lib/api";
import { useAuthGuard } from "../../lib/useAuth";
import {
  Globe,
  Trash2,
  ExternalLink,
  Search,
  FileSpreadsheet,
  FileJson,
  FileText,
  Eye,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function ScrapedDataPage() {
  const { user, loading: authLoading } = useAuthGuard({ requireAuth: true });
  const [items, setItems] = useState([]);
  const [competitors, setCompetitors] = useState([]);
  const [selectedCompetitor, setSelectedCompetitor] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  // Pagination State
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // View Modal State
  const [viewItem, setViewItem] = useState(null);

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState([]);
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);

  const loadData = async (targetPage = page) => {
    try {
      setLoading(true);
      const params = { page: targetPage, limit: 20 };
      if (selectedCompetitor) params.competitorId = selectedCompetitor;
      if (search) params.search = search;

      const [itemsRes, compRes] = await Promise.all([
        api.getScrapedItems(params),
        api.getCompetitors(),
      ]);

      setItems(itemsRes.data || []);
      if (itemsRes.pagination) {
        setPage(itemsRes.pagination.page);
        setTotalPages(itemsRes.pagination.totalPages);
        setTotalItems(itemsRes.pagination.total);
      }
      setCompetitors(compRes.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setPage(1);
      loadData(1);
    }
  }, [user, selectedCompetitor]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    loadData(1);
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this scraped product record?")) return;
    try {
      await api.deleteScrapedItem(id);
      setSelectedIds((prev) => prev.filter((i) => i !== id));
      await loadData(page);
    } catch (err) {
      alert(err.message || "Failed to delete.");
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(items.map((i) => i._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Delete ${selectedIds.length} selected products?`)) return;

    try {
      setIsDeletingBulk(true);
      await api.bulkDeleteScrapedItems(selectedIds);
      setSelectedIds([]);
      await loadData(page);
    } catch (err) {
      alert(err.message || "Failed to bulk delete items.");
    } finally {
      setIsDeletingBulk(false);
    }
  };

  const handleDeleteAllForCompetitor = async () => {
    if (!selectedCompetitor) return;
    const comp = competitors.find((c) => c._id === selectedCompetitor);
    if (!confirm(`Are you sure you want to delete ALL products for ${comp?.name || "this competitor"}?`)) {
      return;
    }

    try {
      setIsDeletingBulk(true);
      await api.deleteCompetitorScrapedItems(selectedCompetitor);
      setSelectedIds([]);
      await loadData(1);
    } catch (err) {
      alert(err.message || "Failed to wipe competitor products.");
    } finally {
      setIsDeletingBulk(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0e0e0e] text-white selection:bg-blue-600 selection:text-white">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Scraped Competitor Products</h1>
            <p className="text-sm text-[#8e95aa] mt-1">
              Extracted catalog items ({totalItems} total records across tasks).
            </p>
          </div>

          {/* Export Dropdown / Actions */}
          <div className="flex items-center gap-2">
            <a
              href={`${API_BASE}/api/v1/export/csv${selectedCompetitor ? `?competitorId=${selectedCompetitor}` : ""}`}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-center gap-1.5 rounded-md border border-[#242938] bg-[#12141c] px-3 py-2 text-xs font-semibold text-[#8e95aa] hover:text-white hover:border-[#3b435c] transition-all"
            >
              <FileText className="h-3.5 w-3.5 text-blue-400" />
              CSV
            </a>
            <a
              href={`${API_BASE}/api/v1/export/excel${selectedCompetitor ? `?competitorId=${selectedCompetitor}` : ""}`}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-center gap-1.5 rounded-md border border-[#242938] bg-[#12141c] px-3 py-2 text-xs font-semibold text-[#8e95aa] hover:text-white hover:border-[#3b435c] transition-all"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
              Excel (XLSX)
            </a>
            <a
              href={`${API_BASE}/api/v1/export/json${selectedCompetitor ? `?competitorId=${selectedCompetitor}` : ""}`}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-center gap-1.5 rounded-md border border-[#242938] bg-[#12141c] px-3 py-2 text-xs font-semibold text-[#8e95aa] hover:text-white hover:border-[#3b435c] transition-all"
            >
              <FileJson className="h-3.5 w-3.5 text-amber-400" />
              JSON
            </a>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6 bg-[#12141c] p-4 rounded-xl border border-[#242938]">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-80">
            <div className="relative w-full">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#8e95aa]" />
              <input
                type="text"
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-[#242938] bg-[#090a0f] pl-9 pr-3.5 py-1.5 text-xs text-white placeholder-[#454d63] focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-md bg-[#191c28] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#232738] border border-[#2d3345]"
            >
              Filter
            </button>
          </form>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <span className="text-xs text-[#8e95aa]">Competitor:</span>
            <select
              value={selectedCompetitor}
              onChange={(e) => setSelectedCompetitor(e.target.value)}
              className="rounded-md border border-[#242938] bg-[#090a0f] px-3 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Competitors</option>
              {competitors.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.domain})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="mb-4 flex items-center justify-between bg-blue-950/40 border border-blue-500/30 px-4 py-2.5 rounded-lg text-xs">
            <span className="text-blue-300 font-medium">
              {selectedIds.length} product{selectedIds.length > 1 ? "s" : ""} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedIds([])}
                className="text-[#8e95aa] hover:text-white px-2 py-1 rounded transition-colors"
              >
                Clear Selection
              </button>
              <button
                onClick={handleBulkDelete}
                disabled={isDeletingBulk}
                className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white font-medium px-3 py-1.5 rounded transition-all disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected ({selectedIds.length})
              </button>
            </div>
          </div>
        )}

        {/* Competitor-Wide Wipe Action */}
        {selectedCompetitor && (
          <div className="mb-4 flex items-center justify-between bg-[#12141c] border border-[#242938] px-4 py-2 rounded-lg text-xs text-[#8e95aa]">
            <span>
              Managing products for:{" "}
              <strong className="text-white">
                {competitors.find((c) => c._id === selectedCompetitor)?.name}
              </strong>
            </span>
            <button
              onClick={handleDeleteAllForCompetitor}
              disabled={isDeletingBulk}
              className="text-red-400 hover:text-red-300 font-medium transition-colors"
            >
              Wipe All Scraped Products for this Competitor
            </button>
          </div>
        )}

        {/* Scraped Items Table */}
        {loading ? (
          <div className="p-12 text-center text-[#8e95aa]">Loading scraped items...</div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-[#242938] bg-[#12141c] p-12 text-center">
            <Globe className="mx-auto h-8 w-8 text-[#454d63] mb-3" />
            <h3 className="text-sm font-semibold text-white">No scraped items found</h3>
            <p className="text-xs text-[#8e95aa] mt-1">
              Launch a crawling task (Category or Entire Website) to populate data.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-[#242938] bg-[#12141c] overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#090a0f] text-xs uppercase tracking-wider text-[#8e95aa] border-b border-[#242938]">
                  <tr>
                    <th className="px-4 py-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={items.length > 0 && selectedIds.length === items.length}
                        onChange={handleSelectAll}
                        className="rounded border-[#242938] bg-[#090a0f] text-blue-600 focus:ring-0 cursor-pointer"
                      />
                    </th>
                    <th className="px-6 py-3.5 font-medium">Product</th>
                    <th className="px-6 py-3.5 font-medium">Competitor</th>
                    <th className="px-6 py-3.5 font-medium">Scraped Price</th>
                    <th className="px-6 py-3.5 font-medium">Availability</th>
                    <th className="px-6 py-3.5 font-medium">Scraped At</th>
                    <th className="px-6 py-3.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2230]">
                  {items.map((item) => (
                    <tr key={item._id} className="hover:bg-[#161924] transition-colors">
                      <td className="px-4 py-4 w-10">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item._id)}
                          onChange={() => handleToggleSelect(item._id)}
                          className="rounded border-[#242938] bg-[#090a0f] text-blue-600 focus:ring-0 cursor-pointer"
                        />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              className="h-10 w-10 rounded object-cover border border-[#242938] bg-[#090a0f] shrink-0"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            <div className="h-10 w-10 rounded bg-[#090a0f] border border-[#242938] flex items-center justify-center text-[#454d63] shrink-0">
                              <Globe className="h-5 w-5" />
                            </div>
                          )}
                          <div>
                            <div className="font-medium text-white line-clamp-1">{item.title}</div>
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="flex items-center gap-1 text-xs text-[#8e95aa] hover:text-blue-400 line-clamp-1 mt-0.5"
                            >
                              {item.sourceUrl}
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-xs font-medium text-[#8e95aa]">
                        {item.competitorId?.name || "Unknown"}
                      </td>

                      <td className="px-6 py-4">
                        {item.price ? (
                          <span className="font-semibold text-white">
                            {item.currency} {item.price}
                          </span>
                        ) : (
                          <span className="text-xs text-[#8e95aa]">N/A</span>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            item.availability === "InStock"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : "bg-red-500/10 text-red-400 border border-red-500/20"
                          }`}
                        >
                          {item.availability}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-xs text-[#8e95aa]" suppressHydrationWarning>
                        {item.scrapedAt ? new Date(item.scrapedAt).toLocaleDateString() : "Recently"}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setViewItem(item)}
                            className="flex items-center gap-1 rounded bg-[#191c28] px-2.5 py-1 text-xs font-semibold text-blue-400 hover:text-white hover:bg-blue-600 border border-[#2d3345] transition-all cursor-pointer"
                            title="View product details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                          <button
                            onClick={() => handleDelete(item._id)}
                            className="text-[#8e95aa] hover:text-red-400 p-1.5 rounded transition-colors"
                            title="Delete scraped item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[#242938] px-6 py-4 bg-[#0d0f17]">
                <span className="text-xs text-[#8e95aa]">
                  Showing Page <strong className="text-white">{page}</strong> of{" "}
                  <strong className="text-white">{totalPages}</strong> ({totalItems} items)
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (page > 1) {
                        setPage(page - 1);
                        loadData(page - 1);
                      }
                    }}
                    disabled={page <= 1}
                    className="flex items-center gap-1 rounded-md bg-[#191c28] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#232738] disabled:opacity-40 disabled:cursor-not-allowed border border-[#2d3345]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>

                  <button
                    onClick={() => {
                      if (page < totalPages) {
                        setPage(page + 1);
                        loadData(page + 1);
                      }
                    }}
                    disabled={page >= totalPages}
                    className="flex items-center gap-1 rounded-md bg-[#191c28] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#232738] disabled:opacity-40 disabled:cursor-not-allowed border border-[#2d3345]"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* View Details Modal */}
        {viewItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-xl rounded-xl border border-[#242938] bg-[#12141c] p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
              <button
                onClick={() => setViewItem(null)}
                className="absolute right-4 top-4 text-[#8e95aa] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="flex items-start gap-4 mb-6">
                {viewItem.imageUrl ? (
                  <img
                    src={viewItem.imageUrl}
                    alt={viewItem.title}
                    className="h-24 w-24 rounded-lg object-cover border border-[#242938] bg-[#090a0f] shrink-0"
                  />
                ) : (
                  <div className="h-24 w-24 rounded-lg bg-[#090a0f] border border-[#242938] flex items-center justify-center text-[#454d63] shrink-0">
                    <Globe className="h-8 w-8" />
                  </div>
                )}
                <div>
                  <span className="text-xs font-mono text-blue-400 uppercase">
                    {viewItem.competitorId?.name} ({viewItem.competitorId?.domain})
                  </span>
                  <div className="mt-0.5 inline-block ml-2 px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-purple-500/10 text-purple-400 border border-purple-500/20">
                    {viewItem.entityType || "Item"}
                  </div>
                  <h3 className="text-lg font-bold text-white mt-1">{viewItem.title}</h3>
                  <div className="text-xl font-extrabold text-emerald-400 mt-2">
                    {viewItem.price ? `${viewItem.currency} ${viewItem.price}` : "No price specified"}
                  </div>
                </div>
              </div>

              {viewItem.summary && (
                <div className="mb-4 bg-[#090a0f] border border-[#242938] p-3 rounded-lg text-xs text-zinc-300">
                  <span className="text-[10px] uppercase font-bold text-zinc-500 block mb-1">Description / Summary</span>
                  {viewItem.summary}
                </div>
              )}

              <div className="space-y-3 border-t border-[#1e2230] pt-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#8e95aa]">Status:</span>
                  <span className="font-semibold text-white">{viewItem.availability || "Available"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8e95aa]">Category:</span>
                  <span className="font-semibold text-white">{viewItem.category || "General"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8e95aa]">Observed Timestamp:</span>
                  <span className="font-semibold text-white">
                    {new Date(viewItem.scrapedAt).toLocaleString()}
                  </span>
                </div>
                <div className="pt-2">
                  <span className="text-[#8e95aa] block mb-1">Source Endpoint:</span>
                  <a
                    href={viewItem.sourceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-1 font-mono text-blue-400 hover:text-blue-300 break-all"
                  >
                    {viewItem.sourceUrl}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>

                {viewItem.attributes && Object.keys(viewItem.attributes).length > 0 && (
                  <div className="pt-3 border-t border-[#1e2230]">
                    <span className="text-[#8e95aa] block mb-2 font-bold uppercase text-[10px]">
                      Universal Extracted Attributes
                    </span>
                    <div className="bg-[#090a0f] border border-[#242938] p-2.5 rounded-lg max-h-48 overflow-y-auto">
                      <pre className="text-[11px] text-zinc-400 font-mono whitespace-pre-wrap">
                        {JSON.stringify(viewItem.attributes, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => setViewItem(null)}
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
