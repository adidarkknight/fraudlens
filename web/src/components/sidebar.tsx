"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Gauge,
  Globe,
  GraduationCap,
  History,
  Home,
  Lightbulb,
  Mail,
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
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAuth, useLang, useTheme, useUi } from "@/components/providers";
import { useGmailAlerts } from "@/components/gmail-alerts-provider";
import { AccountMenu } from "@/components/account-menu";
import { BrandLogo } from "@/components/brand-logo";

interface NavItem {
  href?: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  action?: () => void;
  badge?: number;
}

export function Sidebar({ isEmbedded = false }: { isEmbedded?: boolean }) {
  const pathname = usePathname();
  const { t, lang, toggleLang } = useLang();
  const { mode, toggleTheme } = useTheme();
  const { isAdmin } = useAuth();
  const { unreadCount } = useGmailAlerts();
  const {
    sidebarCollapsed,
    setSidebarCollapsed,
    chatOpen,
    setChatOpen,
    helpOpen,
    setHelpOpen,
    frameMode,
    setFrameMode,
  } = useUi();
  const [mobileOpen, setMobileOpen] = useState(false);
  const hi = lang === "hi";

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const primaryItems: NavItem[] = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/scan", label: t.nav.scan, icon: ScanSearch },
    {
      href: "/gmail-alerts",
      label: lang === "mr" ? "Gmail अलर्ट" : hi ? "Gmail अलर्ट" : "Gmail Alerts",
      icon: Mail,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { href: "/call-flags", label: t.nav.callFlags, icon: PhoneCall },
    {
      href: "/payment-guard",
      label: lang === "mr" ? "पेमेंट गार्ड" : hi ? "पेमेंट गार्ड" : "Payment Guard",
      icon: Wallet,
    },
    {
      href: "/report",
      label: lang === "mr" ? "पीडित मदत 1930" : hi ? "पीड़ित सहायता 1930" : "Victim Help 1930",
      icon: ShieldAlert,
    },
    { href: "/history", label: t.nav.history, icon: History },
    { label: t.nav.chat, icon: MessageCircleQuestion, action: () => setChatOpen(!chatOpen) },
  ];

  const moreItems: NavItem[] = [
    {
      href: "/resources",
      label: lang === "mr" ? "साधने" : hi ? "संसाधन" : "Resources",
      icon: PlaySquare,
    },
    {
      href: "/learn",
      label: lang === "mr" ? "शिका" : hi ? "सीखें" : "Learn",
      icon: GraduationCap,
    },
    { href: "/news", label: t.nav.news, icon: Newspaper },
    {
      href: "/risk-profile",
      label: lang === "mr" ? "जोखीम प्रोफाइल" : hi ? "जोखिम प्रोफ़ाइल" : "Risk Profile",
      icon: Gauge,
    },
    {
      href: "/family",
      label: lang === "mr" ? "फॅमिली प्रोटेक्ट" : hi ? "फ़ैमिली प्रोटेक्ट" : "Family Protect",
      icon: Users,
    },
  ];

  const adminItems: NavItem[] = isAdmin
    ? [
        { href: "/analyst", label: t.nav.analyst, icon: Activity },
        { href: "/admin", label: t.nav.admin, icon: SlidersHorizontal },
      ]
    : [];

  const ThemeIcon = mode === "light" ? Sun : Moon;
  const themeText = mode === "light" ? t.theme.light : t.theme.dark;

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
            href={isEmbedded ? `${item.href}?embed=1` : item.href!}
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
            {!isCollapsed ? (
              <span className="flex flex-1 items-center justify-between gap-2 truncate">
                <span className="truncate">{item.label}</span>
                {item.badge ? (
                  <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </span>
            ) : item.badge ? (
              <span className="sr-only">{item.badge} unread</span>
            ) : null}
          </Link>
        );
      })}

      {moreItems.length > 0 ? (
        <div className="mt-4 border-t border-border pt-4">
          {!isCollapsed ? (
            <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-fg-muted">
              {lang === "mr" ? "इतर" : hi ? "अन्य" : "More"}
            </p>
          ) : null}
          <div className="space-y-1">
            {moreItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={isEmbedded ? `${item.href}?embed=1` : item.href!}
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

      {adminItems.length > 0 ? (
        <div className="mt-4 border-t border-border pt-4">
          {!isCollapsed ? (
            <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-fg-muted">
              {lang === "mr" ? "ॲडमिन" : hi ? "एडमिन" : "Admin"}
            </p>
          ) : null}
          <div className="space-y-1">
            {adminItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={isEmbedded ? `${item.href}?embed=1` : item.href!}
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

      {/* Always-visible slim Top Bar */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between border-b border-border bg-bg px-3 sm:px-4">
        <div className="flex items-center gap-2">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            className={`fl-focus-ring flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface hover:text-fg ${
              isEmbedded ? "" : "lg:hidden"
            }`}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Desktop sidebar toggle (brand stays visible!) */}
          {!isEmbedded ? (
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
          ) : null}

          {/* Always-visible Option 6 Logo + fraudlens wordmark */}
          <Link
            href={isEmbedded ? "/?embed=1" : "/"}
            className="fl-focus-ring flex shrink-0 items-center rounded-lg py-1"
            aria-label="fraudlens home"
          >
            <BrandLogo size={28} />
          </Link>
        </div>

        {/* Right Controls: Bulb Help Guide + Desktop/Mobile Frame + Language + Theme (Light/Dark only) + Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setHelpOpen(!helpOpen)}
            title={hi ? "सहायता गाइड" : "Help guide"}
            aria-label={hi ? "सहायता गाइड खोलें" : "Open help guide"}
            aria-pressed={helpOpen}
            className={`fl-focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              helpOpen
                ? "border-primary bg-surface-tint text-primary"
                : "border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg"
            }`}
          >
            <Lightbulb className="h-4 w-4" aria-hidden={true} />
          </button>

          {!isEmbedded ? (
            <div
              className="hidden h-9 items-center rounded-full border border-border bg-surface p-0.5 lg:inline-flex"
              role="group"
              aria-label={hi ? "दृश्य फ़्रेम बदलें" : "Switch viewport frame"}
            >
              <button
                type="button"
                onClick={() => setFrameMode("desktop")}
                aria-pressed={frameMode === "desktop"}
                title={hi ? "डेस्कटॉप दृश्य" : "Desktop view"}
                aria-label={hi ? "डेस्कटॉप दृश्य" : "Desktop view"}
                className={`fl-focus-ring inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors ${
                  frameMode === "desktop" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden={true} />
                <span className="hidden xl:inline">{hi ? "डेस्कटॉप" : "Desktop"}</span>
              </button>
              <button
                type="button"
                onClick={() => setFrameMode("mobile")}
                aria-pressed={frameMode === "mobile"}
                title={hi ? "मोबाइल दृश्य (390px)" : "Mobile view (390px)"}
                aria-label={hi ? "मोबाइल दृश्य (390px)" : "Mobile view (390px)"}
                className={`fl-focus-ring inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors ${
                  frameMode === "mobile" ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden={true} />
                <span className="hidden xl:inline">{hi ? "मोबाइल" : "Mobile"}</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={toggleLang}
            title={lang === "en" ? "Switch to Hindi" : lang === "hi" ? "Switch to Marathi" : "Switch to English"}
            aria-label={lang === "en" ? "Switch language to Hindi" : lang === "hi" ? "Switch language to Marathi" : "Switch language to English"}
            className="fl-focus-ring inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-fg-muted hover:border-border-strong hover:text-fg sm:px-3"
          >
            <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span className={isEmbedded ? "text-[11px]" : ""}>
              {isEmbedded
                ? lang === "en"
                  ? "EN"
                  : lang === "hi"
                  ? "हि"
                  : "मरा"
                : lang === "en"
                ? "EN"
                : lang === "hi"
                ? "हिन्दी"
                : "मराठी"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={`${t.theme.label}: ${themeText}`}
            aria-label={`${t.theme.label}: ${themeText}`}
            className="fl-focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-fg-muted hover:border-border-strong hover:text-fg sm:px-3"
          >
            <ThemeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            {!isEmbedded ? <span className="hidden sm:inline">{themeText}</span> : null}
          </button>

          <AccountMenu compact={isEmbedded} />
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className={`fixed inset-0 top-14 z-40 ${isEmbedded ? "" : "lg:hidden"}`}>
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

      {/* Desktop Fixed Left Sidebar below Top Bar */}
      {!isEmbedded ? (
        <aside
          className={`fixed bottom-0 left-0 top-14 z-40 hidden flex-col border-r border-border bg-surface lg:flex ${
            sidebarCollapsed ? "w-[64px]" : "w-[232px]"
          }`}
        >
          {renderLinks(sidebarCollapsed, false)}
        </aside>
      ) : null}
    </>
  );
}
