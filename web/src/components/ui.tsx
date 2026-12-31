"use client";

import React from "react";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useLang } from "@/components/providers";

export type Severity = "high" | "medium" | "low";

export function SeverityBadge({ level }: { level: Severity }) {
  const { t } = useLang();
  const styles: Record<Severity, { bg: string; color: string; border: string; icon: React.ReactNode; label: string }> = {
    high: {
      bg: "var(--fl-high-bg)",
      color: "var(--fl-high-text)",
      border: "var(--fl-high-border)",
      icon: <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />,
      label: t.severity.high,
    },
    medium: {
      bg: "var(--fl-med-bg)",
      color: "var(--fl-med-text)",
      border: "var(--fl-med-border)",
      icon: <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />,
      label: t.severity.medium,
    },
    low: {
      bg: "var(--fl-low-bg)",
      color: "var(--fl-low-text)",
      border: "var(--fl-low-border)",
      icon: <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />,
      label: t.severity.low,
    },
  };
  const cfg = styles[level];
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide"
      style={{
        backgroundColor: cfg.bg,
        color: cfg.color,
        borderColor: cfg.border,
      }}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
}

export function PhaseBanner({
  phase,
  title,
  description,
}: {
  phase: string;
  title: string;
  description: string;
}) {
  return (
    <div
      role="status"
      className="fl-card flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-4"
      style={{ borderColor: "var(--fl-border-strong)" }}
    >
      <div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-surface-tint px-3 py-1 text-xs font-semibold text-primary">
        <Info className="h-4 w-4" aria-hidden="true" />
        <span>{phase}</span>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-fg">{title}</p>
        <p className="mt-1 text-sm leading-relaxed text-fg-muted">{description}</p>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="mb-8 space-y-2">
      {eyebrow ? (
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="text-3xl font-bold tracking-tight text-fg sm:text-4xl">
        {title}
      </h1>
      {subtitle ? (
        <p className="max-w-2xl text-base leading-relaxed text-fg-muted">
          {subtitle}
        </p>
      ) : null}
    </header>
  );
}
