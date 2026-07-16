"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { useRef, useState, useEffect, useLayoutEffect, useCallback } from "react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inventory", label: "Inventory" },
  { href: "/catalog", label: "Catalog" },
  { href: "/forecasts", label: "Forecasts" },
  { href: "/purchase-orders", label: "Purchase Orders" },
  { href: "/vendors", label: "Vendors" },
  { href: "/integrations", label: "Integrations" },
  { href: "/orders", label: "Orders" },
] as const;

function UserAvatar() {
  const { user } = useUser();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const initials = mounted && user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || "U"
    : "U";

  return (
    <div
      className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white select-none"
      style={{ background: "linear-gradient(135deg, var(--accent), var(--teal))" }}
      aria-label={mounted && user ? `User avatar: ${user.fullName}` : "User avatar"}
    >
      {initials}
    </div>
  );
}

export function NavShell() {
  const pathname = usePathname();
  const navRef = useRef<HTMLDivElement>(null);
  const linksRef = useRef<(HTMLAnchorElement | null)[]>([]);
  const [underline, setUnderline] = useState({ left: 0, width: 0 });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const activeIndex = NAV_ITEMS.findIndex((item) =>
    pathname?.startsWith(item.href)
  );

  const updateUnderline = useCallback(() => {
    if (activeIndex < 0 || !navRef.current) return;
    const link = linksRef.current[activeIndex];
    if (!link) return;
    const navRect = navRef.current.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    setUnderline({
      left: linkRect.left - navRect.left,
      width: linkRect.width,
    });
  }, [activeIndex]);

  useLayoutEffect(() => {
    updateUnderline();
  }, [updateUnderline]);

  useEffect(() => {
    setMounted(true);
    window.addEventListener("resize", updateUnderline);
    return () => window.removeEventListener("resize", updateUnderline);
  }, [updateUnderline]);

  return (
    <>
      <header
        className="sticky top-0 z-50 w-full bg-surface"
        style={{ borderBottom: "1px solid var(--line)" }}
      >
        <div className="mx-auto flex h-14 max-w-[1400px] items-center px-4 sm:px-6">
          {/* Brand */}
          <div className="mr-8 flex items-center gap-2 shrink-0">
            <span
              className="inline-block h-2 w-2 rounded-full animate-pulse-dot"
              style={{ backgroundColor: "var(--teal)" }}
              aria-hidden="true"
            />
            <Link href="/dashboard" className="font-display text-lg font-bold tracking-tight text-ink">
              SupplyWise
            </Link>
          </div>

          {/* Desktop nav */}
          <nav
            ref={navRef}
            className="relative hidden lg:flex items-center gap-1"
            aria-label="Main navigation"
          >
            {NAV_ITEMS.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                ref={(el) => { linksRef.current[i] = el; }}
                className={cn(
                  "px-3 py-2 text-[13px] font-medium transition-colors duration-200 rounded-md focus-accent",
                  pathname?.startsWith(item.href)
                    ? "text-ink"
                    : "text-sw-slate hover:text-ink"
                )}
              >
                {item.label}
              </Link>
            ))}

            {/* Animated underline */}
            {mounted && activeIndex >= 0 && (
              <span
                className="absolute bottom-0 h-[2px] rounded-full transition-all duration-300 ease-out"
                style={{
                  left: underline.left,
                  width: underline.width,
                  backgroundColor: "var(--accent)",
                }}
                aria-hidden="true"
              />
            )}
          </nav>

          {/* Right side */}
          <div className="ml-auto flex items-center gap-3">
            <UserAvatar />

            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="flex lg:hidden h-9 w-9 items-center justify-center rounded-lg hover:bg-paper focus-accent transition-colors"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                {mobileOpen ? (
                  <path d="M5 5L15 15M15 5L5 15" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" />
                ) : (
                  <>
                    <path d="M3 5H17" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" />
                    <path d="M3 10H17" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" />
                    <path d="M3 15H17" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile nav: horizontal scroll */}
        <div
          className={cn(
            "lg:hidden overflow-x-auto nav-scroll border-t",
            mobileOpen ? "block" : "hidden"
          )}
          style={{ borderColor: "var(--line)" }}
        >
          <nav className="flex gap-1 px-4 py-2 min-w-max" aria-label="Main navigation mobile">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "whitespace-nowrap px-3 py-2 text-[13px] font-medium rounded-md transition-colors focus-accent",
                  pathname?.startsWith(item.href)
                    ? "text-ink bg-accent-soft"
                    : "text-sw-slate hover:text-ink hover:bg-paper"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
    </>
  );
}

export function NavShellPublic() {
  return (
    <header
      className="sticky top-0 z-50 w-full bg-surface"
      style={{ borderBottom: "1px solid var(--line)" }}
    >
      <div className="mx-auto flex h-14 max-w-[1400px] items-center px-4 sm:px-6">
        <div className="mr-6 flex items-center gap-2 shrink-0">
          <span
            className="inline-block h-2 w-2 rounded-full animate-pulse-dot"
            style={{ backgroundColor: "var(--teal)" }}
            aria-hidden="true"
          />
          <Link href="/" className="font-display text-lg font-bold tracking-tight text-ink">
            SupplyWise
          </Link>
        </div>
        <nav className="ml-auto flex items-center gap-3">
          <Link
            href="/sign-in"
            className="px-4 py-2 text-sm font-medium rounded-[10px] transition-colors focus-accent"
            style={{ color: "var(--slate)", border: "1px solid var(--line)" }}
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className="px-4 py-2 text-sm font-semibold text-white rounded-[10px] transition-all hover:-translate-y-0.5 focus-accent"
            style={{ backgroundColor: "var(--accent)" }}
          >
            Sign up
          </Link>
        </nav>
      </div>
    </header>
  );
}
