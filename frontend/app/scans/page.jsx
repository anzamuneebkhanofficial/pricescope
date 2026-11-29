"use client";

import { useEffect, useState } from "react";
import AppNav from "../../components/AppNav";
import { api } from "../../lib/api";
import { useAuthGuard } from "../../lib/useAuth";
import { History, CheckCircle2, AlertTriangle, XCircle, Clock } from "lucide-react";

export default function ScansPage() {
  const { user, loading: authLoading } = useAuthGuard({ requireAuth: true });
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadScans = async () => {
    try {
      setLoading(true);
      const res = await api.getScans();
      setScans(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadScans();
    }
  }, [user]);

  return (
    <div className="min-h-screen bg-[#090a0f] text-[#f4f5f8]">
      <AppNav user={user} />

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-white">Scan Audit History</h1>
          <p className="text-sm text-[#8e95aa] mt-1">
            Historical log of bounded manual scan operations and individual page outcomes.
          </p>
        </div>

        {loading ? (
          <div className="p-12 text-center text-[#8e95aa]">Loading audit log...</div>
        ) : scans.length === 0 ? (
          <div className="rounded-xl border border-[#242938] bg-[#12141c] p-12 text-center">
            <History className="mx-auto h-8 w-8 text-[#454d63] mb-3" />
            <h3 className="text-sm font-semibold text-white">No scans executed yet</h3>
            <p className="text-xs text-[#8e95aa] mt-1">
              Trigger a manual scan from the dashboard or products page.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {scans.map((scan) => {
              const duration = scan.finishedAt
                ? Math.round((new Date(scan.finishedAt) - new Date(scan.startedAt)) / 1000)
                : null;

              return (
                <div
                  key={scan._id}
                  className="rounded-xl border border-[#242938] bg-[#12141c] p-5 shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1e2230]">
                    <div className="flex items-center gap-3">
                      {scan.status === "completed" && (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                      )}
                      {scan.status === "partial" && (
                        <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
                      )}
                      {scan.status === "failed" && (
                        <XCircle className="h-5 w-5 text-red-400 shrink-0" />
                      )}
                      {scan.status === "running" && (
                        <Clock className="h-5 w-5 text-blue-400 animate-spin shrink-0" />
                      )}

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white capitalize text-sm">
                            Status: {scan.status}
                          </span>
                          <span className="text-xs text-[#8e95aa]">
                            • {scan.successCount} succeeded, {scan.failedCount} failed
                          </span>
                        </div>
                        <span className="text-xs text-[#8e95aa]">
                          Started: {new Date(scan.startedAt).toLocaleString()}{" "}
                          {duration !== null && `(duration: ${duration}s)`}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs font-mono text-[#8e95aa]">ID: {scan._id}</div>
                  </div>

                  {scan.errorSummary && (
                    <div className="mt-3 text-xs text-red-400 bg-red-500/10 p-2.5 rounded border border-red-500/20">
                      <strong>Errors encountered:</strong> {scan.errorSummary}
                    </div>
                  )}

                  {/* Individual Product Results */}
                  {scan.results && scan.results.length > 0 && (
                    <div className="mt-4">
                      <span className="text-xs font-semibold uppercase text-[#8e95aa] block mb-2">
                        Per-Endpoint Execution Results
                      </span>
                      <div className="space-y-2">
                        {scan.results.map((r, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between bg-[#090a0f] px-3.5 py-2 rounded text-xs border border-[#1e2230]"
                          >
                            <span className="font-mono text-[#8e95aa]">
                              Product #{r.productId ? String(r.productId).slice(-6) : "N/A"}
                            </span>

                            <div className="flex items-center gap-4">
                              {r.status === "success" ? (
                                <span className="text-emerald-400 font-medium">
                                  Extracted: {r.currency} {r.extractedPrice}
                                </span>
                              ) : (
                                <span className="text-red-400">{r.errorMessage || "Failed"}</span>
                              )}
                              <span className="text-[#8e95aa]">{r.durationMs}ms</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
