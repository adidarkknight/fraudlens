"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";

export function Footer() {
  const { t } = useLang();
  const { isAdmin } = useAuth();

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center gap-2 font-heading text-lg font-bold text-fg">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-fg">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>{t.brand}</span>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-fg-muted">
            {t.footer.description}
          </p>
          <p className="text-sm font-semibold text-primary">
            {t.footer.emergency}
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">
            {t.footer.linksTitle}
          </h3>
          <ul className="space-y-2 text-sm text-fg-muted">
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/scan">{t.nav.scan}</Link></li>
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/payment-guard">Payment Guard</Link></li>
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/resources">Resources</Link></li>
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/news">{t.nav.news}</Link></li>
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/history">{t.nav.history}</Link></li>
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/report">{t.nav.report}</Link></li>
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">
            {t.footer.legalTitle}
          </h3>
          <ul className="space-y-2 text-sm text-fg-muted">
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/signin">{t.nav.signIn}</Link></li>
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/settings">{t.nav.settings}</Link></li>
            <li><Link className="fl-focus-ring rounded hover:text-fg" href="/privacy">{t.nav.privacy}</Link></li>
            {isAdmin ? (
              <>
                <li><Link className="fl-focus-ring rounded hover:text-fg" href="/analyst">{t.nav.analyst}</Link></li>
                <li><Link className="fl-focus-ring rounded hover:text-fg" href="/admin">{t.nav.admin}</Link></li>
              </>
            ) : null}
          </ul>
        </div>
      </div>

      {/* Extra bottom padding so floating chat/SOS buttons never cover footer copy */}
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 pb-24 pt-6 text-xs text-fg-muted sm:flex-row sm:items-center sm:justify-between sm:pb-20 lg:px-8">
          <p>{t.footer.copyright}</p>
          <p>{t.footer.honestyNote}</p>
        </div>
      </div>
    </footer>
  );
}
