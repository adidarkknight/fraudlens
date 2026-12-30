"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Globe,
  History,
  Home,
  Menu,
  MessageCircleQuestion,
  Monitor,
  Moon,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  PlaySquare,
  ScanSearch,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Wallet,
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
  const { isAdmin } = useAuth();
  const { sidebarCollapsed, setSidebarCollapsed, chatOpen, setChatOpen } = useUi();
  const [mobileOpen, setMobileOpen] = useState(false);
  const hi = lang === "hi";

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const primaryItems: NavItem[] = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/scan", label: t.nav.scan, icon: ScanSearch },
    { href: "/payment-guard", label: hi ? "पेमेंट गार्ड" : "Payment Guard", icon: Wallet },
    { href: "/protection", label: hi ? "सुरक्षा सूट" : "Protection Suite", icon: Shield },
    { href: "/call-flags", label: hi ? "कॉल व पहचान" : "Caller ID & Call", icon: PhoneCall },
    { label: t.nav.chat, icon: MessageCircleQuestion, action: () => setChatOpen(!chatOpen) },
    { href: "/resources", label: hi ? "संसाधन व वीडियो" : "Resources", icon: PlaySquare },
    { href: "/news", label: t.nav.news, icon: Newspaper },
    { href: "/history", label: t.nav.history, icon: History },
    { href: "/report", label: t.nav.report, icon: ShieldAlert },
  ];

  const adminItems: NavItem[] = isAdmin
    ? [
        { href: "/analyst", label: t.nav.analyst, icon: Activity },
        { href: "/admin", label: t.nav.admin, icon: SlidersHorizontal },
      ]
    : [];

  const themeOrder: ThemeMode[] = ["light", "dark", "system"];
  const cycleTheme = () => {
    const idx = themeOrder.indexOf(mode);
    setMode(themeOrder[(idx + 1) % themeOrder.length]);
  };

  const ThemeIcon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;
  const themeText =
    mode === "light" ? t.theme.light : mode === "dark" ? t.theme.dark : t.theme.system;

  const renderLinks = (isCollapsed: boolean, isMobile = false) => (
    <nav aria-label="Primary navigation" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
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

      {adminItems.length > 0 ? (
        <div className="mt-4 border-t border-border pt-4">
          {!isCollapsed ? (
            <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-fg-muted">
              {hi ? "एडमिन" : "Admin"}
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
  );

  return (
    <>
      <a
        href="#main-content"
        className="fl-focus-ring sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-fg"
      >
        Skip to content
      </a>

      {/* Always-visible slim Top Bar: Brand stays top-left even when sidebar collapses; User Manual + Lang + Theme + Profile pfp stay top-right */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between border-b border-border bg-bg/92 px-3 backdrop-blur-md sm:px-4">
        <div className="flex items-center gap-2">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            className="fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Desktop sidebar toggle (brand stays visible!) */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? t.nav.expand : t.nav.collapse}
            title={sidebarCollapsed ? t.nav.expand : t.nav.collapse}
            className="fl-focus-ring hidden h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg lg:flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          {/* Always-visible Logo + FraudLens Brand */}
          <Link
            href="/"
            className="fl-focus-ring flex shrink-0 items-center gap-2.5 rounded-lg font-heading text-lg font-bold tracking-tight text-fg"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-fg">
              <ShieldCheck className="h-4 w-4" aria-hidden={true} />
            </span>
            <span>{t.brand}</span>
          </Link>
        </div>

        {/* Right Controls: User Manual + Language + Theme + Profile PFP */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            href="/manual"
            title={hi ? "यूज़र मैनुअल" : "User Manual"}
            aria-label={hi ? "यूज़र मैनुअल" : "User Manual"}
            className={`fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors sm:px-3 ${
              pathname === "/manual"
                ? "border-primary bg-surface-tint text-primary"
                : "border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span className="hidden md:inline">{hi ? "मैनुअल" : "Manual"}</span>
          </Link>

          <button
            type="button"
            onClick={toggleLang}
            title={lang === "en" ? "Switch to Hindi" : "Switch to English"}
            aria-label={lang === "en" ? "Switch language to Hindi" : "Switch language to English"}
            className="fl-focus-ring inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-fg-muted hover:border-border-strong hover:text-fg sm:px-3"
          >
            <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{lang === "en" ? "EN / हि" : "हि / EN"}</span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            title={`${t.theme.label}: ${themeText}`}
            aria-label={`${t.theme.label}: ${themeText}`}
            className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-fg-muted hover:border-border-strong hover:text-fg sm:px-3"
          >
            <ThemeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span className="hidden sm:inline">{themeText}</span>
          </button>

          <AccountMenu compact={false} />
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 top-14 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex h-full w-64 flex-col border-r border-border bg-surface shadow-2xl">
            {renderLinks(false, true)}
          </aside>
        </div>
      ) : null}

      {/* Desktop Fixed Left Sidebar below Top Bar (no width transition to prevent WebGL ball glitches) */}
      <aside
        className={`fixed bottom-0 left-0 top-14 z-40 hidden flex-col border-r border-border bg-surface lg:flex ${
          sidebarCollapsed ? "w-[64px]" : "w-[232px]"
        }`}
      >
        {renderLinks(sidebarCollapsed, false)}
      </aside>
    </>
  );
}
