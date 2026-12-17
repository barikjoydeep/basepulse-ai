"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ChartNoAxesCombined,
  ChartCandlestick,
  CircleDollarSign,
  Compass,
  FileSearch,
  LayoutDashboard,
  Zap,
} from "lucide-react";
import ConnectWallet from "@/components/wallet/connect-wallet";

const navigation = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Portfolio", href: "/portfolio", icon: ChartNoAxesCombined },
  { label: "Research", href: "/research", icon: FileSearch },
  { label: "Asset Explorer", href: "/asset-explorer", icon: Compass },
  { label: "DeFi Intelligence", href: "/defi-intelligence", icon: CircleDollarSign },
  { label: "Tokenized Stocks", href: "/tokenized-stocks", icon: ChartCandlestick },
];

export default function WorkspaceNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#070d19]/95 shadow-[0_12px_40px_rgba(0,0,0,0.22)] backdrop-blur-2xl">
      <div className="mx-auto flex min-h-[76px] max-w-[1800px] items-center gap-5 px-4 sm:px-6 xl:px-9">
        <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="BasePulse home">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-400 via-blue-600 to-indigo-700 shadow-[0_8px_25px_rgba(37,99,235,0.35)]">
            <Zap className="h-5 w-5 text-white" />
          </span>
          <span className="hidden sm:block">
            <span className="block text-base font-bold tracking-tight text-white">BasePulse</span>
            <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-[0.22em] text-slate-500">Financial Intelligence</span>
          </span>
        </Link>

        <nav aria-label="Main navigation" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition sm:px-3.5 sm:text-[13px] ${
                  active
                    ? "border border-blue-400/20 bg-blue-500/15 text-blue-200 shadow-[inset_0_0_18px_rgba(59,130,246,0.08)]"
                    : "border border-transparent text-slate-400 hover:border-white/[0.07] hover:bg-white/[0.045] hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <span className="mr-1 hidden items-center gap-1.5 text-[10px] font-medium text-emerald-400 xl:inline-flex">
            <Activity className="h-3.5 w-3.5" /> BASE MAINNET
          </span>
          <ConnectWallet />
        </div>
      </div>
      <div className="border-t border-white/[0.045] px-4 py-2 md:hidden">
        <div className="flex justify-end">
          <ConnectWallet />
        </div>
      </div>
    </header>
  );
}
