"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Monitor, Moon, ShieldCheck, Sun, X } from "lucide-react";
import { useAuth, useLang, useTheme, type ThemeMode } from "@/components/providers";

export function Navbar() {
  const pathname = usePathname();
  const { t, lang, toggleLang } = useLang();
  const { mode, setMode } = useTheme();
  const { user, signInWithGoogle, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const primaryLinks = [
    { href: "/", label: t.nav.home },
    { href: "/scan", label: t.nav.scan },
    { href: "/history", label: t.nav.history },
    { href: "/call-flags", label: t.nav.callFlags },
    { href: "/report", label: t.nav.report },
    { href: "/rewards", label: t.nav.rewards },
  ];

  const secondaryLinks = [
    { href: "/settings", label: t.nav.settings },
    { href: "/privacy", label: t.nav.privacy },
    { href: "/analyst", label: t.nav.analyst },
    { href: "/admin", label: t.nav.admin },
  ];

  const themeOrder: ThemeMode[] = ["light", "dark", "system"];
  const cycleTheme = () => {
    const idx = themeOrder.indexOf(mode);
    setMode(themeOrder[(idx + 1) % themeOrder.length]);
  };

  const handleSignIn = async () => {
    const err = await signInWithGoogle();
    if (err) setAuthNotice(err);
    else setAuthNotice(null);
  };

  const themeIcon =
    mode === "light" ? (
      <Sun className="h-4 w-4" aria-hidden="true" />
    ) : mode === "dark" ? (
      <Moon className="h-4 w-4" aria-hidden="true" />
    ) : (
      <Monitor className="h-4 w-4" aria-hidden="true" />
    );

  const themeText =
    mode === "light" ? t.theme.light : mode === "dark" ? t.theme.dark : t.theme.system;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/90 backdrop-blur-md">
      <a
        href="#main-content"
        className="fl-focus-ring sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-fg"
      >
        Skip to content
      </a>

      <nav
        aria-label="Primary navigation"
        className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"
      >
        <Link
          href="/"
          className="fl-focus-ring flex shrink-0 items-center gap-2 rounded-lg text-lg font-bold tracking-tight text-fg"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-fg">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>{t.brand}</span>
        </Link>

        {/* Desktop Links */}
        <div className="hidden items-center gap-1 lg:flex">
          {primaryLinks.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`fl-focus-ring rounded-full px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-surface-tint text-primary"
                    : "text-fg-muted hover:bg-surface hover:text-fg"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/analyst"
            className={`fl-focus-ring rounded-full px-3 py-2 text-sm font-medium transition-colors ${
              pathname === "/analyst"
                ? "bg-surface-tint text-primary"
                : "text-fg-muted hover:bg-surface hover:text-fg"
            }`}
          >
            {t.nav.analyst}
          </Link>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={`Switch language to ${lang === "en" ? "Hindi" : "English"}`}
            className="fl-focus-ring flex h-11 min-w-[44px] items-center justify-center rounded-full border border-border bg-surface px-3 text-xs font-semibold text-fg hover:border-border-strong"
          >
            {lang === "en" ? "EN / हिन्दी" : "हिन्दी / EN"}
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`${t.theme.label}: ${themeText}. Click to switch.`}
            title={`${t.theme.label}: ${themeText}`}
            className="fl-focus-ring flex h-11 items-center gap-2 rounded-full border border-border bg-surface px-3 text-xs font-semibold text-fg hover:border-border-strong"
          >
            {themeIcon}
            <span className="hidden sm:inline">{themeText}</span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={signOut}
              className="fl-focus-ring hidden h-11 items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold text-fg hover:border-border-strong md:inline-flex"
            >
              {t.nav.signOut}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="fl-focus-ring hidden h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg hover:bg-primary-hover md:inline-flex"
            >
              {t.nav.signIn}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="fl-focus-ring flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-fg hover:border-border-strong"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* Honest Auth Config Notice */}
      {authNotice ? (
        <div
          role="alert"
          className="border-t border-border bg-surface px-4 py-2 text-center text-xs text-fg-muted"
        >
          <span>{authNotice}</span>{" "}
          <button
            type="button"
            onClick={() => setAuthNotice(null)}
            className="fl-focus-ring ml-2 rounded font-semibold text-primary underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Expandable Drawer Menu */}
      {menuOpen ? (
        <div className="border-t border-border bg-surface">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-4 py-4 sm:grid-cols-5 sm:px-6 lg:px-8">
            {[...primaryLinks, ...secondaryLinks].map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`fl-focus-ring flex h-11 items-center justify-center rounded-xl border text-sm font-medium transition-colors ${
                    active
                      ? "border-border-strong bg-surface-tint text-primary"
                      : "border-border bg-bg text-fg hover:border-border-strong"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                if (user) void signOut();
                else void handleSignIn();
              }}
              className="fl-focus-ring flex h-11 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-fg md:hidden"
            >
              {user ? t.nav.signOut : t.nav.signIn}
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
