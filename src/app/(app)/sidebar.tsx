"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FileCheck2, FileText, Gavel, LayoutDashboard, LogOut, Plug, Scale, Settings, Truck } from "lucide-react";
import { Logo } from "@/components/brand";
import { TestFunds } from "@/components/test-funds";
import { cn, shortHash } from "@/lib/utils";

const NAV = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/slas", label: "SLAs", icon: FileText },
  { href: "/shipments", label: "Shipments", icon: Truck },
  { href: "/evidence", label: "Evidence", icon: FileCheck2 },
  { href: "/adjudications", label: "Adjudications", icon: Scale },
  { href: "/disputes", label: "Disputes", icon: Gavel },
  { href: "/integrations", label: "Integrations", icon: Plug },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ orgName, role, wallet, network, contractConfigured }: { orgName: string; role: string; wallet: string; network: string; contractConfigured: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/signin");
    router.refresh();
  }
  return (
    <aside className="w-60 shrink-0 bg-navy-900 text-navy-100">
      <div className="sticky top-0 flex h-screen flex-col">
      <div className="px-5 py-5">
        <Logo inverted size="md" />
      </div>
      <div className="mx-3 mb-4 rounded-md bg-navy-800 px-3 py-2.5">
        <div className="truncate text-sm font-medium text-white">{orgName}</div>
        <div className="text-xs text-navy-100/70">{role.replace(/_/g, " ").toLowerCase()}</div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors", active ? "bg-navy-700 text-white" : "text-navy-100/80 hover:bg-navy-800 hover:text-white")}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-navy-800 px-5 py-4 text-xs">
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", contractConfigured ? "bg-green-400" : "bg-amber-400")} />
          <span className="truncate">{network}</span>
        </div>
        <div className="mt-1 font-mono text-navy-100/70">{shortHash(wallet, 6, 4)}</div>
        <TestFunds />
        <button onClick={logout} className="mt-3 flex items-center gap-2 text-navy-100/70 hover:text-white">
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </div>
      </div>
    </aside>
  );
}
