"use client";

import { use, useEffect, useState } from "react";
import AppNav from "../../../components/AppNav";
import { api } from "../../../lib/api";
import { useAuthGuard } from "../../../lib/useAuth";
import { Package, ExternalLink, Calendar, Play, CheckCircle2, AlertCircle, Download } from "lucide-react";
import Link from "next/link";

export default function ProductDetailPage({ params }) {
  const unwrappedParams = use(params);
  const productId = unwrappedParams.id;
  const { user, loading: authLoading } = useAuthGuard({ requireAuth: true });

  const [product, setProduct] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState(null);

  const loadDetails = async () => {
    try {
      setLoading(true);
      const [prodRes, histRes] = await Promise.all([
        api.getProduct(productId),
        api.getPriceHistory(productId),
      ]);
      setProduct(prodRes.data);
      setHistory(histRes.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [productId]);

  const handleSingleScan = async () => {
    setScanning(true);
    setMessage(null);
    try {
      const res = await api.triggerScan([productId]);
      setMessage({
        type: res.data.status === "completed" ? "success" : "partial",
        text: `Scan complete: ${res.data.status}`,
      });
      await loadDetails();
    } catch (err) {
      setMessage({ type: "error", text: err.message || "Failed to scan product." });
    } finally {
      setScanning(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090a0f] text-[#f4f5f8]">
        <AppNav />
        <div className="p-12 text-center text-[#8e95aa]">Loading product details...</div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-[#090a0f] text-[#f4f5f8]">
        <AppNav />
        <div className="p-12 text-center text-[#8e95aa]">Product not found.</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090a0f] text-[#f4f5f8]">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-6">
          <Link href="/products" className="text-xs text-blue-400 hover:text-blue-300">
            &larr; Back to Products
          </Link>
        </div>

        {/* Product Overview Card */}
        <div className="rounded-xl border border-[#242938] bg-[#12141c] p-6 mb-8">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex items-start gap-4">
              {product.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.title}
                  className="h-20 w-20 rounded-lg object-cover border border-[#242938] bg-[#090a0f]"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-[#242938] bg-[#090a0f] text-[#454d63]">
                  <Package className="h-8 w-8" />
                </div>
              )}

              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#8e95aa]">
                  {product.competitorId?.name} ({product.competitorId?.domain})
                </span>
                <h1 className="text-xl font-bold text-white mt-0.5">{product.title}</h1>
                <a
                  href={product.sourceUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-1 text-xs text-[#8e95aa] hover:text-blue-400 mt-1"
                >
                  {product.sourceUrl}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="text-right">
                <span className="text-xs text-[#8e95aa] block">Current Extracted Price</span>
                <span className="text-2xl font-bold text-white">
                  {product.latestPrice ? `${product.currency} ${typeof product.latestPrice === "object" && product.latestPrice?.$numberDecimal ? product.latestPrice.$numberDecimal : product.latestPrice}` : "Not yet extracted"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}/api/v1/products/${productId}/export-csv`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center gap-1.5 rounded-md border border-[#242938] bg-[#090a0f] px-3 py-2 text-xs font-semibold text-[#8e95aa] hover:text-white hover:border-[#3b435c] transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export History CSV
                </a>

                <button
                  onClick={handleSingleScan}
                  disabled={scanning}
                  className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-all cursor-pointer"
                >
                  <Play className={`h-3.5 w-3.5 fill-current ${scanning ? "animate-spin" : ""}`} />
                  {scanning ? "Scanning..." : "Scan Now"}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-[#1e2230] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-[#8e95aa] block">Availability</span>
              <span className="font-semibold text-white mt-0.5 inline-block">{product.availability}</span>
            </div>
            <div>
              <span className="text-[#8e95aa] block">Last Checked</span>
              <span className="font-semibold text-white mt-0.5 inline-block">
                {product.lastCheckedAt ? new Date(product.lastCheckedAt).toLocaleString() : "Never"}
              </span>
            </div>
            <div>
              <span className="text-[#8e95aa] block">Last Outcome</span>
              <span className="font-semibold text-white mt-0.5 inline-block capitalize">
                {product.lastScanStatus}
              </span>
            </div>
            <div>
              <span className="text-[#8e95aa] block">Monitoring Status</span>
              <span className="font-semibold text-emerald-400 mt-0.5 inline-block">Active</span>
            </div>
          </div>
        </div>

        {message && (
          <div
            className={`mb-6 flex items-center gap-2.5 rounded-lg border p-4 text-sm ${
              message.type === "success"
                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                : "border-red-500/20 bg-red-500/10 text-red-400"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="h-5 w-5 shrink-0" />
            ) : (
              <AlertCircle className="h-5 w-5 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        {/* Price History Table */}
        <div className="rounded-xl border border-[#242938] bg-[#12141c] overflow-hidden">
          <div className="border-b border-[#242938] px-6 py-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recorded Price Observations</h2>
            <span className="text-xs text-[#8e95aa]">Logged only when meaningful price/stock changes occur</span>
          </div>

          {history.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#8e95aa]">
              No price changes recorded yet. Observations are logged on initial extraction and subsequent changes.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#090a0f] text-xs uppercase tracking-wider text-[#8e95aa] border-b border-[#242938]">
                  <tr>
                    <th className="px-6 py-3.5 font-medium">Observed At</th>
                    <th className="px-6 py-3.5 font-medium">Price</th>
                    <th className="px-6 py-3.5 font-medium">Currency</th>
                    <th className="px-6 py-3.5 font-medium">Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2230]">
                  {history.map((record) => (
                    <tr key={record._id} className="hover:bg-[#161924] transition-colors">
                      <td className="px-6 py-3.5 text-xs text-[#8e95aa]">
                        {new Date(record.observedAt).toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 font-semibold text-white">
                        {record.price}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-[#8e95aa]">
                        {record.currency}
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            record.availability === "InStock"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : "bg-red-500/10 text-red-400 border border-red-500/20"
                          }`}
                        >
                          {record.availability}
                        </span>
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
