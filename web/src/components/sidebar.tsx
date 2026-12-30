"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Globe,
  History,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageCircleQuestion,
  Monitor,
  Moon,
  Newspaper,
  PhoneOff,
  ScanSearch,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User,
  X,
} from "lucide-react";
import { useAuth, useLang, useTheme, useUi, type ThemeMode } from "@/components/providers";
import { AccountMenu } from "@/components/account-menu";

interface NavItem {
  href?: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  action?: () => void;
}

export function Sidebar() {
  const pathname = usePathname();
  const { t, lang, toggleLang } = useLang();
  const { mode, setMode } = useTheme();
  const { user, profile, demoSession, isSignedIn, isAdmin, signOut } = useAuth();
  const { sidebarCollapsed, setSidebarCollapsed, chatOpen, setChatOpen } = useUi();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [accountOpen]);

  const primaryItems: NavItem[] = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/scan", label: t.nav.scan, icon: ScanSearch },
    { href: "/news", label: t.nav.news, icon: Newspaper },
    { label: t.nav.chat, icon: MessageCircleQuestion, action: () => setChatOpen(!chatOpen) },
    { href: "/history", label: t.nav.history, icon: History },
    { href: "/call-flags", label: t.nav.callFlags, icon: PhoneOff },
    { href: "/report", label: t.nav.report, icon: ShieldAlert },
  ];

  const adminItems: NavItem[] = isAdmin
    ? [
        { href: "/analyst", label: t.nav.analyst, icon: Activity },
        { href: "/admin", label: t.nav.admin, icon: SlidersHorizontal },
      ]
    : [];

  const displayName =
    profile?.display_name ||
    user?.displayName ||
    demoSession?.display_name ||
    profile?.email_masked ||
    profile?.phone_masked ||
    user?.email?.split("@")[0] ||
    demoSession?.phone ||
    (lang === "hi" ? "उपयोगकर्ता" : "Account");

  const subText =
    profile?.city ||
    demoSession?.city ||
    (demoSession && !user ? "Demo preview" : "");

  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U";

  const themeOrder: ThemeMode[] = ["light", "dark", "system"];
  const cycleTheme = () => {
    const idx = themeOrder.indexOf(mode);
    setMode(themeOrder[(idx + 1) % themeOrder.length]);
  };

  const ThemeIcon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;
  const themeText =
    mode === "light" ? t.theme.light : mode === "dark" ? t.theme.dark : t.theme.system;

  const renderNavContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col">
      {/* Brand + Collapse */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-border px-4 ${
          isCollapsed ? "justify-center" : "justify-between"
        }`}
      >
        <Link
          href="/"
          className="fl-focus-ring flex items-center gap-2.5 rounded-lg font-heading text-lg font-bold tracking-tight text-fg"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-fg">
            <ShieldCheck className="h-4 w-4" aria-hidden={true} />
          </span>
          {!isCollapsed ? <span>{t.brand}</span> : null}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label={t.nav.closeMenu}
            className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            <X className="h-5 w-5" />
          </button>
        ) : !isCollapsed ? (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            aria-label={t.nav.collapse}
            title={t.nav.collapse}
            className="fl-focus-ring hidden h-8 w-8 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-elevated hover:text-fg lg:flex"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Expand button when collapsed */}
      {isCollapsed && !isMobile ? (
        <div className="flex justify-center pt-3">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label={t.nav.expand}
            title={t.nav.expand}
            className="fl-focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Primary Links */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const active = item.href ? pathname === item.href : chatOpen;

          if (item.action) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action?.();
                  if (isMobile) setMobileOpen(false);
                }}
                title={isCollapsed ? item.label : undefined}
                className={`fl-focus-ring flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                  isCollapsed ? "justify-center px-0" : ""
                } ${
                  active
                    ? "bg-surface-tint text-primary"
                    : "text-fg-muted hover:bg-surface-elevated hover:text-fg"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
              </button>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href!}
              title={isCollapsed ? item.label : undefined}
              className={`fl-focus-ring flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                isCollapsed ? "justify-center px-0" : ""
              } ${
                active
                  ? "bg-surface-tint text-primary"
                  : "text-fg-muted hover:bg-surface-elevated hover:text-fg"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
              {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
            </Link>
          );
        })}

        {/* Admin-only section */}
        {adminItems.length > 0 ? (
          <div className="mt-4 border-t border-border pt-4">
            {!isCollapsed ? (
              <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-fg-muted">
                {lang === "hi" ? "एडमिन" : "Admin"}
              </p>
            ) : null}
            <div className="space-y-1">
              {adminItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href!}
                    title={isCollapsed ? item.label : undefined}
                    className={`fl-focus-ring flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                      isCollapsed ? "justify-center px-0" : ""
                    } ${
                      active
                        ? "bg-surface-tint text-primary"
                        : "text-fg-muted hover:bg-surface-elevated hover:text-fg"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                    {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </nav>

      {/* Bottom Controls & Account */}
      <div className="shrink-0 space-y-2 border-t border-border p-3">
        <div className={`flex gap-1.5 ${isCollapsed ? "flex-col items-center" : "items-center"}`}>
          <button
            type="button"
            onClick={toggleLang}
            title={lang === "en" ? "Switch to Hindi" : "अंग्रेज़ी में बदलें"}
            aria-label={lang === "en" ? "Switch language to Hindi" : "Switch language to English"}
            className={`fl-focus-ring flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-bg text-xs font-medium text-fg-muted hover:border-border-strong hover:text-fg ${
              isCollapsed ? "w-9" : "flex-1 px-2.5"
            }`}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            {!isCollapsed ? <span>{lang === "en" ? "EN / हि" : "हि / EN"}</span> : null}
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            title={`${t.theme.label}: ${themeText}`}
            aria-label={`${t.theme.label}: ${themeText}`}
            className={`fl-focus-ring flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-bg text-xs font-medium text-fg-muted hover:border-border-strong hover:text-fg ${
              isCollapsed ? "w-9" : "flex-1 px-2.5"
            }`}
          >
            <ThemeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            {!isCollapsed ? <span>{themeText}</span> : null}
          </button>
        </div>

        {isSignedIn ? (
          <div className="relative" ref={accountRef}>
            <button
              type="button"
              onClick={() => setAccountOpen((v) => !v)}
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              className={`fl-focus-ring flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-elevated ${
                isCollapsed ? "justify-center" : ""
              }`}
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  className="h-8 w-8 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-tint text-xs font-semibold text-primary">
                  {initials}
                </span>
              )}
              {!isCollapsed ? (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{displayName}</span>
                  {subText ? (
                    <span className="block truncate text-[11px] text-fg-muted">{subText}</span>
                  ) : null}
                </span>
              ) : null}
            </button>

            {accountOpen ? (
              <div
                role="menu"
                className={`fl-card absolute bottom-12 z-50 w-52 p-1.5 shadow-xl ${
                  isCollapsed ? "left-12" : "left-0 right-0 w-auto"
                }`}
              >
                <Link
                  href="/signin?edit=1"
                  role="menuitem"
                  onClick={() => setAccountOpen(false)}
                  className="fl-focus-ring flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-fg hover:bg-surface-elevated"
                >
                  <User className="h-4 w-4 text-fg-muted" aria-hidden={true} />
                  <span>{t.nav.profile}</span>
                </Link>
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setAccountOpen(false)}
                  className="fl-focus-ring flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-fg hover:bg-surface-elevated"
                >
                  <Settings className="h-4 w-4 text-fg-muted" aria-hidden={true} />
                  <span>{t.nav.settings}</span>
                </Link>
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false);
                    void signOut();
                  }}
                  className="fl-focus-ring flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-red-500 hover:bg-surface-elevated"
                >
                  <LogOut className="h-4 w-4" aria-hidden={true} />
                  <span>{t.nav.signOut}</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <Link
            href="/signin"
            title={isCollapsed ? t.nav.signIn : undefined}
            className={`fl-focus-ring flex h-10 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-fg hover:bg-primary-hover ${
              isCollapsed ? "w-full px-0" : "w-full px-3"
            }`}
          >
            <LogIn className="h-4 w-4 shrink-0" aria-hidden={true} />
            {!isCollapsed ? <span>{t.nav.signIn}</span> : null}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      <a
        href="#main-content"
        className="fl-focus-ring sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-fg"
      >
        Skip to content
      </a>

      {/* Mobile Top Bar with top-right profile pfp / Sign in */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-bg/95 px-4 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t.nav.openMenu}
            className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-fg"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link
            href="/"
            className="fl-focus-ring flex items-center gap-2 font-heading text-base font-bold text-fg"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-fg">
              <ShieldCheck className="h-4 w-4" aria-hidden={true} />
            </span>
            <span>{t.brand}</span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={lang === "en" ? "Switch to Hindi" : "Switch to English"}
            className="fl-focus-ring flex h-9 items-center rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-fg"
          >
            {lang === "en" ? "हि" : "EN"}
          </button>
          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`${t.theme.label}: ${themeText}`}
            className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-fg"
          >
            <ThemeIcon className="h-4 w-4" />
          </button>
          <AccountMenu compact />
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative h-full w-64 border-r border-border bg-surface shadow-2xl">
            {renderNavContent(false, true)}
          </aside>
        </div>
      ) : null}

      {/* Desktop Fixed Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-border bg-surface transition-[width] duration-200 lg:block ${
          sidebarCollapsed ? "w-[72px]" : "w-[248px]"
        }`}
      >
        {renderNavContent(sidebarCollapsed, false)}
      </aside>
    </>
  );
}
