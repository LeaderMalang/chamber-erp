"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import {
  BadgeCheck,
  BookOpenText,
  Boxes,
  ClipboardCheck,
  FileSignature,
  Gavel,
  Home,
  Landmark,
  Menu,
  MessageCircle,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  UsersRound,

} from "lucide-react";
import { cn } from "@/lib/format";
import { CHAMBER, CURRENT_USER, PRODUCT, VENDOR } from "@/lib/data/config";
import { useStore } from "@/lib/store";
import { pendingApprovals } from "@/lib/data/queries";
import { MunshiPanel } from "./munshi-panel";
import { GuideWizard } from "./guide-wizard";

const NAV = [
  {
    group: "Overview",
    items: [
      { href: "/", label: "Home", icon: Home },
      { href: "/approvals", label: "Approvals", icon: ClipboardCheck },
    ],
  },
  {
    group: "Members",
    items: [
      { href: "/members", label: "Members", icon: Users },
      { href: "/services", label: "Services & Certificates", icon: FileSignature },
      { href: "/whatsapp", label: "WhatsApp Desk", icon: MessageCircle },
    ],
  },
  { group: "Finance", items: [{ href: "/accounts", label: "Accounts", icon: Landmark }] },
  {
    group: "Governance",
    items: [
      { href: "/elections", label: "Elections", icon: Gavel },
      { href: "/committees", label: "Committees", icon: UsersRound },
      { href: "/diary", label: "Diary & Letters", icon: BookOpenText },
    ],
  },
  {
    group: "System",
    items: [
      { href: "/modules", label: "All 35 modules", icon: Boxes },
      { href: "/verify", label: "Public QR verify", icon: BadgeCheck },
    ],
  },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-4 py-4">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-[13px] font-bold tracking-tight text-white">AM</span>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-white">{PRODUCT}</p>
        <p className="text-[11px] text-white/60">by {VENDOR}</p>
      </div>
    </div>
  );
}

function Nav(props: { onNavigate?: () => void }) {
  // usePathname needs a Suspense boundary on dynamic routes (cacheComponents)
  return (
    <Suspense fallback={<NavView path="" {...props} />}>
      <NavWithPath {...props} />
    </Suspense>
  );
}

function NavWithPath(props: { onNavigate?: () => void }) {
  return <NavView path={usePathname()} {...props} />;
}

function NavView({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  const { db } = useStore();
  const pending = pendingApprovals(db).length;
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
      {NAV.map((g) => (
        <div key={g.group}>
          <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/40">{g.group}</p>
          <ul className="space-y-0.5">
            {g.items.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition",
                      active ? "bg-white/12 font-medium text-white" : "text-white/70 hover:bg-white/6 hover:text-white",
                    )}
                  >
                    <Icon size={16} strokeWidth={1.8} />
                    <span className="flex-1">{label}</span>
                    {href === "/approvals" && pending > 0 && (
                      <span className="rounded-full bg-ai px-1.5 text-[10px] font-semibold text-white">{pending}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-[#0d1b24]">
      <Brand />
      <div className="mx-4 mb-4 rounded-lg bg-white/5 px-3 py-2">
        <p className="text-[11px] text-white/50">Organization</p>
        <p className="text-xs font-medium text-white/90">{CHAMBER.name}</p>
      </div>
      <Nav onNavigate={onNavigate} />
      <div className="border-t border-white/10 p-3 text-[10px] leading-relaxed text-white/35">
        Demo build. Mock data only — all names are fictional.
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const [munshi, setMunshi] = useState(false);
  const { reset } = useStore();

  return (
    <div className="flex min-h-screen overflow-x-clip">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block print:hidden">
        <Sidebar />
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-64">
            <Sidebar onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60 print:pl-0">
        <header className="print:hidden sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6">
          <button className="rounded-md p-1.5 text-muted hover:bg-canvas lg:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}>
            <Menu size={20} />
          </button>

          <button
            onClick={() => setMunshi(true)}
            className="flex h-9 min-w-0 max-w-md flex-1 items-center gap-2 rounded-lg bg-canvas px-3 text-left text-sm text-muted ring-1 ring-inset ring-line transition hover:ring-ai/40"
          >
            <Search size={15} />
            <span className="truncate">Ask AI Munshi or search members…</span>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => {
                if (confirm("Reset the demo to its starting data?")) reset();
              }}
              className="hidden items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-canvas hover:text-ink sm:flex"
              title="Restore the demo's starting data"
            >
              <RotateCcw size={13} /> Reset demo
            </button>
            <button
              onClick={() => setMunshi((v) => !v)}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-ai px-3 text-sm font-medium text-white shadow-sm hover:brightness-95"
            >
              <Sparkles size={15} /> <span className="hidden sm:inline">AI Munshi</span>
            </button>
            <div className="hidden items-center gap-2 border-l border-line pl-3 md:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-strong">
                {CURRENT_USER.initials}
              </span>
              <div className="leading-tight">
                <p className="text-xs font-medium text-ink">{CURRENT_USER.name}</p>
                <p className="text-[11px] text-muted">{CURRENT_USER.role}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">{children}</main>
      </div>

      <Suspense fallback={null}>
        <GuideWizard />
      </Suspense>
      <MunshiPanel open={munshi} onClose={() => setMunshi(false)} onOpen={() => setMunshi(true)} />
    </div>
  );
}

