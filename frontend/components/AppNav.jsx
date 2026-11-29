"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, LayoutDashboard, Building2, Globe, Layers, LogOut } from "lucide-react";
import { authClient } from "../lib/auth-client";

export default function AppNav({ user }) {
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = async () => {
    try {
      await authClient.signOut();
    } catch (err) {
      console.warn("Signout error:", err);
    } finally {
      if (typeof window !== "undefined") {
        localStorage.removeItem("pricescope_dev_user");
      }
      router.replace("/login");
    }
  };

  const navItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/competitors", label: "Competitors", icon: Building2 },
    { href: "/scraped-data", label: "Scraped Products", icon: Globe },
    { href: "/tasks", label: "Scraping Tasks", icon: Layers },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/[0.08] bg-[#0e0e0e]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link href="/dashboard" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] border border-white/[0.1] text-blue-500 group-hover:border-white/[0.2] transition-colors">
              <Activity className="h-5 w-5" />
            </div>
            <span className="font-semibold text-lg tracking-tight text-white">PriceScope</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                    isActive
                      ? "bg-[#1f1f1f] text-white border border-white/[0.12]"
                      : "text-zinc-400 hover:text-white hover:bg-[#161616]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          {user && (
            <span className="hidden sm:inline-block text-xs font-mono text-zinc-500 max-w-[200px] truncate">
              {user.email}
            </span>
          )}

          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-red-400 py-1.5 px-2.5 rounded hover:bg-red-500/10 transition-colors cursor-pointer"
            title="Sign out of account"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
