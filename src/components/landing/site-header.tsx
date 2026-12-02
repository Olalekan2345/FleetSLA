"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "#platform", label: "Platform" },
  { href: "#solutions", label: "Solutions" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#genlayer", label: "GenLayer" },
  { href: "#resources", label: "Resources" },
];

function subscribeScroll(cb: () => void) {
  window.addEventListener("scroll", cb, { passive: true });
  return () => window.removeEventListener("scroll", cb);
}

export function SiteHeader() {
  const scrolled = useSyncExternalStore(subscribeScroll, () => window.scrollY > 12, () => false);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const onWide = () => mq.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    mq.addEventListener("change", onWide);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onWide);
      document.body.style.overflow = "";
    };
  }, [open]);

  const solid = scrolled || open;
  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,border-color] duration-300",
        solid ? "border-b border-slate-200/80 bg-white/95 shadow-[0_6px_24px_-18px_rgba(8,26,51,0.5)] backdrop-blur" : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8 lg:h-[72px]">
        <Link href="/" aria-label="FleetSLA home" className="shrink-0 rounded-md">
          <Logo size="md" preload />
        </Link>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.href}>
                <a href={n.href} className="rounded-full px-3.5 py-2 text-[14px] font-medium text-fs-ink/80 transition-colors hover:bg-fs-blue/[0.07] hover:text-fs-ink">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link href="/signin" className="rounded-full px-4 py-2 text-[14px] font-semibold text-fs-ink transition-colors hover:bg-slate-100">
            Sign In
          </Link>
          <Link
            href="/signin"
            className="rounded-full bg-fs-blue px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(22,119,255,0.9)] transition-colors hover:bg-[#0f66e6]"
          >
            Get Started
          </Link>
        </div>

        <button
          ref={toggleRef}
          type="button"
          className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-fs-ink hover:bg-slate-100 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
        </button>
      </div>

      <div id="mobile-menu" hidden={!open} className="h-[calc(100dvh-4rem)] overflow-y-auto border-t border-slate-200 bg-white lg:hidden">
        <nav aria-label="Mobile" className="px-5 py-4 sm:px-8">
          <ul className="divide-y divide-slate-100">
            {NAV.map((n) => (
              <li key={n.href}>
                <a
                  href={n.href}
                  onClick={(e) => {
                    // Close first (releases the scroll lock), then scroll once the layout has settled.
                    e.preventDefault();
                    setOpen(false);
                    document.body.style.overflow = "";
                    requestAnimationFrame(() =>
                      requestAnimationFrame(() => {
                        document.querySelector(n.href)?.scrollIntoView({ block: "start" });
                        history.replaceState(null, "", n.href);
                      }),
                    );
                  }}
                  className="flex items-center justify-between py-4 text-lg font-semibold text-fs-ink"
                >
                  {n.label}
                  <span aria-hidden="true" className="text-fs-blue">→</span>
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-3">
            <Link href="/signin" className="rounded-full bg-fs-blue px-5 py-3.5 text-center text-base font-semibold text-white">
              Get Started
            </Link>
            <Link href="/signin" className="rounded-full border border-slate-300 px-5 py-3.5 text-center text-base font-semibold text-fs-ink">
              Sign In
            </Link>
          </div>
          <p className="mt-6 text-sm text-slate-500">Sign in with a browser wallet. Your address identifies you as a party to transport agreements.</p>
        </nav>
      </div>
    </header>
  );
}
