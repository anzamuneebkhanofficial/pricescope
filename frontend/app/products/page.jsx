"use client";

import { useEffect, useState } from "react";
import AppNav from "../../components/AppNav";
import { api } from "../../lib/api";
import { useAuthGuard } from "../../lib/useAuth";
import { Package, Plus, TrendingDown, TrendingUp, Minus, Trash2, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function CatalogProductsPage() {
  const { user, loading: authLoading } = useAuthGuard({ requireAuth: true });
  const [products, setProducts] = useState([]);
  const [competitors, setCompetitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  // Form State
  const [title, setTitle] = useState("");
  const [sku, setSku] = useState("");
  const [ourPrice, setOurPrice] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [category, setCategory] = useState("General");
  const [selectedCompetitor, setSelectedCompetitor] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [pRes, cRes] = await Promise.all([api.getProducts(), api.getCompetitors()]);
      setProducts(pRes.data || []);
      setCompetitors(cRes.data || []);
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

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await api.createProduct({
        title,
        sku,
        ourPrice: Number(ourPrice),
        currency,
        category,
        competitorId: selectedCompetitor || null,
      });

      setTitle("");
      setSku("");
      setOurPrice("");
      setShowAddModal(false);
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to create catalog product.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this catalog product?")) return;
    try {
      await api.deleteProduct(id);
      await loadData();
    } catch (err) {
      alert(err.message || "Failed to delete.");
    }
  };

  return (
    <div className="min-h-screen bg-[#090a0f] text-[#f4f5f8]">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Our Product Catalog & Price Comparison</h1>
            <p className="text-sm text-[#8e95aa] mt-1">
              Track our selling prices against scraped competitor benchmark rates.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/scraped-data"
              className="rounded-md border border-[#242938] bg-[#12141c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#191c28] transition-all"
            >
              View Scraped Competitor Items &rarr;
            </Link>

            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-blue-500 transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Our Product
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-[#8e95aa]">Loading catalog...</div>
        ) : products.length === 0 ? (
          <div className="rounded-xl border border-[#242938] bg-[#12141c] p-12 text-center">
            <Package className="mx-auto h-8 w-8 text-[#454d63] mb-3" />
            <h3 className="text-sm font-semibold text-white">No catalog products registered</h3>
            <p className="text-xs text-[#8e95aa] mt-1 max-w-sm mx-auto">
              Add your store's products with your selling prices to compare them against competitor rates.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-[#242938] bg-[#12141c] overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#090a0f] text-xs uppercase tracking-wider text-[#8e95aa] border-b border-[#242938]">
                  <tr>
                    <th className="px-6 py-3.5 font-medium">Product / SKU</th>
                    <th className="px-6 py-3.5 font-medium">Category</th>
                    <th className="px-6 py-3.5 font-medium">Our Selling Price</th>
                    <th className="px-6 py-3.5 font-medium">Monitored Competitor</th>
                    <th className="px-6 py-3.5 font-medium">Competitor Price</th>
                    <th className="px-6 py-3.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2230]">
                  {products.map((p) => {
                    const priceDiff = p.priceDifference ? Number(p.priceDifference) : null;
                    return (
                      <tr key={p._id} className="hover:bg-[#161924] transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-medium text-white">{p.title}</div>
                          {p.sku && <div className="text-xs font-mono text-[#8e95aa] mt-0.5">SKU: {p.sku}</div>}
                        </td>

                        <td className="px-6 py-4 text-xs text-[#8e95aa]">{p.category}</td>

                        <td className="px-6 py-4 font-bold text-white">
                          {p.currency} {p.ourPrice}
                        </td>

                        <td className="px-6 py-4 text-xs font-medium text-[#8e95aa]">
                          {p.competitorId?.name ? (
                            <span className="flex items-center gap-1.5">
                              {p.competitorId.name} ({p.competitorId.domain})
                            </span>
                          ) : (
                            <span className="text-zinc-600">Unassigned</span>
                          )}
                        </td>

                        <td className="px-6 py-4">
                          {p.matchedCompetitorPrice ? (
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white">
                                {p.currency} {p.matchedCompetitorPrice}
                              </span>
                              {priceDiff !== null && (
                                <span
                                  className={`inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded ${
                                    priceDiff < 0
                                      ? "bg-emerald-500/10 text-emerald-400"
                                      : priceDiff > 0
                                      ? "bg-red-500/10 text-red-400"
                                      : "bg-zinc-500/10 text-zinc-400"
                                  }`}
                                >
                                  {priceDiff < 0 ? (
                                    <TrendingDown className="h-3 w-3 mr-1" />
                                  ) : priceDiff > 0 ? (
                                    <TrendingUp className="h-3 w-3 mr-1" />
                                  ) : (
                                    <Minus className="h-3 w-3 mr-1" />
                                  )}
                                  {priceDiff > 0 ? `+${priceDiff}` : priceDiff}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-[#8e95aa]">No match yet</span>
                          )}
                        </td>

                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => handleDelete(p._id)}
                            className="text-[#8e95aa] hover:text-red-400 p-1 rounded transition-colors"
                            title="Delete product"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Add Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-md rounded-xl border border-[#242938] bg-[#12141c] p-6 shadow-2xl">
              <h2 className="text-lg font-bold text-white mb-1">Add Our Product</h2>
              <p className="text-xs text-[#8e95aa] mb-5">
                Register our item to monitor price variances against competitor data.
              </p>

              {error && (
                <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                  {error}
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Product Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Samsung Galaxy S25 Ultra"
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                      Our Selling Price
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={ourPrice}
                      onChange={(e) => setOurPrice(e.target.value)}
                      placeholder="1299.00"
                      className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="PKR">PKR (Rs)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                      SKU (Optional)
                    </label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="SAM-S25U"
                      className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="Smartphones"
                      className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#8e95aa] mb-1">
                    Benchmark Competitor (Optional)
                  </label>
                  <select
                    value={selectedCompetitor}
                    onChange={(e) => setSelectedCompetitor(e.target.value)}
                    className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">No Competitor Assigned</option>
                    {competitors.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.domain})
                      </option>
                    ))}
                  </select>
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
                    {submitting ? "Saving..." : "Save Product"}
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
