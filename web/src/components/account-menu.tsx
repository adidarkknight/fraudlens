"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LogIn, LogOut, MapPin, Settings, ShieldCheck, User } from "lucide-react";
import { useAuth, useLang } from "@/components/providers";

export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const { lang, t } = useLang();
  const hi = lang === "hi";
  const { user, profile, demoSession, isSignedIn, isAdmin, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!isSignedIn) {
    return (
      <Link
        href="/signin"
        className={`fl-focus-ring inline-flex items-center justify-center gap-2 rounded-full border border-border-strong bg-surface/90 text-xs font-semibold text-fg shadow-md backdrop-blur-md transition-colors hover:bg-surface-elevated ${
          compact ? "h-9 px-3" : "h-10 px-4"
        }`}
      >
        <LogIn className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
        <span>{t.nav.signIn}</span>
      </Link>
    );
  }

  const displayName =
    profile?.display_name ||
    user?.displayName ||
    demoSession?.display_name ||
    profile?.email_masked ||
    user?.email?.split("@")[0] ||
    demoSession?.phone ||
    (hi ? "खाता" : "Account");

  const secondaryLine =
    profile?.email_masked ||
    user?.email ||
    profile?.phone_masked ||
    demoSession?.phone ||
    demoSession?.email ||
    "";

  const city = profile?.city || demoSession?.city || null;
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "U";

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={hi ? "प्रोफ़ाइल मेनू खोलें" : "Open profile menu"}
        className={`fl-focus-ring flex items-center gap-2 rounded-full border border-border-strong bg-surface/90 p-1 shadow-md backdrop-blur-md transition-colors hover:bg-surface-elevated ${
          compact ? "pr-1" : "pr-3.5"
        }`}
      >
        {user?.photoURL ? (
          <img
            src={user.photoURL}
            alt={displayName}
            className="h-8 w-8 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-fg">
            {initials}
          </span>
        )}
        {!compact ? (
          <span className="hidden max-w-[130px] truncate text-xs font-medium text-fg sm:inline">
            {displayName}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="menu"
          className="fl-card absolute right-0 top-12 z-50 w-64 overflow-hidden shadow-2xl"
        >
          {/* Profile Summary */}
          <div className="flex items-start gap-3 border-b border-border bg-surface-elevated p-4">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                className="h-11 w-11 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-tint text-sm font-semibold text-primary">
                {initials}
              </span>
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="truncate font-heading text-sm font-semibold text-fg">{displayName}</p>
                {demoSession && !user ? (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                    DEMO
                  </span>
                ) : null}
                {isAdmin ? (
                  <span className="inline-flex items-center gap-0.5 rounded bg-surface-tint px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                    Admin
                  </span>
                ) : null}
              </div>
              {secondaryLine ? (
                <p className="truncate text-xs text-fg-muted">{secondaryLine}</p>
              ) : null}
              {city ? (
                <p className="flex items-center gap-1 text-[11px] text-fg-muted">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{city}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="p-1.5">
            <Link
              href="/signin?edit=1"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="fl-focus-ring flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm text-fg hover:bg-surface-elevated"
            >
              <User className="h-4 w-4 text-fg-muted" aria-hidden="true" />
              <span>{t.nav.profile}</span>
            </Link>
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="fl-focus-ring flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm text-fg hover:bg-surface-elevated"
            >
              <Settings className="h-4 w-4 text-fg-muted" aria-hidden="true" />
              <span>{t.nav.settings}</span>
            </Link>
            <div className="my-1 border-t border-border" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                void signOut();
              }}
              className="fl-focus-ring flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-red-500 hover:bg-surface-elevated"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{t.nav.signOut}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
