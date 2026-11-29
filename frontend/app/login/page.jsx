"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Activity, ArrowRight, ShieldCheck } from "lucide-react";
import { authClient } from "../../lib/auth-client";
import { useAuthGuard, recordLoginTime } from "../../lib/useAuth";

export default function LoginPage() {
  const router = useRouter();
  // Redirect away if already authenticated
  const { loading: authLoading } = useAuthGuard({ redirectIfAuth: true });

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (res.error) {
        throw new Error(res.error.message || "Invalid credentials.");
      }

      // Store identifier for development fallback if needed
      const simulatedUserId = email.split("@")[0].replace(/[^a-zA-Z0-9]/g, "_");
      localStorage.setItem("pricescope_dev_user", simulatedUserId);

      // Start the 24-hour session countdown from this exact login moment
      recordLoginTime();

      router.replace("/dashboard");
    } catch (err) {
      setError(err.message || "Failed to sign in.");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090a0f] text-sm text-[#8e95aa]">
        Verifying session...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090a0f] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-[#242938] bg-[#12141c] p-8 shadow-2xl">
        <div className="flex items-center gap-2.5 mb-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/10 border border-blue-500/20 text-blue-500">
              <Activity className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">PriceScope</h1>
              <p className="text-xs text-[#8e95aa]">Competitor Price Observation</p>
            </div>
          </Link>
        </div>

        <div className="mb-6">
          <h2 className="text-lg font-semibold text-white">Sign in to workspace</h2>
          <p className="text-sm text-[#8e95aa] mt-1">Access your monitored competitors and scan history.</p>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-[#8e95aa] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@company.com"
              className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white placeholder-[#454d63] focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-[#8e95aa] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-md border border-[#242938] bg-[#090a0f] px-3.5 py-2 text-sm text-white placeholder-[#454d63] focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50 transition-all cursor-pointer"
          >
            {loading ? "Authenticating..." : "Enter Workspace"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-[#242938] flex items-center justify-between text-xs text-[#8e95aa]">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Better Auth Protected
          </span>
          <Link href="/register" className="hover:text-white transition-colors">
            Create an account &rarr;
          </Link>
        </div>
      </div>
    </div>
  );
}
