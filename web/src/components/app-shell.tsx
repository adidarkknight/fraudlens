"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { SosButton } from "@/components/sos-button";
import { AskFraudLens } from "@/components/ask-fraudlens";
import { HelpGuidePanel } from "@/components/help-guide-panel";
import { GlitterBackground } from "@/components/glitter-background";
import { useLang, useUi } from "@/components/providers";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { sidebarCollapsed, frameMode, setFrameMode } = useUi();
  const { lang } = useLang();
  const hi = lang === "hi";
  const [isEmbedded, setIsEmbedded] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setIsEmbedded(params.get("embed") === "1");
    }
  }, []);

  // Build iframe URL keeping pathname + ?embed=1 so real responsive breakpoints apply at 390px
  const iframeSrc = `${pathname || "/"}${pathname?.includes("?") ? "&" : "?"}embed=1`;

  if (isEmbedded) {
    return (
      <div className="relative flex min-h-screen flex-col bg-bg text-fg">
        <GlitterBackground />
        <Sidebar isEmbedded />
        <div className="relative z-10 flex min-w-0 flex-1 flex-col pt-14">
          <main id="main-content" className="flex-1 pb-20">
            {children}
          </main>
        </div>
        <AskFraudLens isEmbedded />
        <SosButton />
        <HelpGuidePanel />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen bg-bg text-fg">
      <GlitterBackground />
      <Sidebar isEmbedded={false} />
      <div
        className={`relative z-10 flex min-w-0 flex-1 flex-col pt-14 ${
          sidebarCollapsed ? "lg:pl-[64px]" : "lg:pl-[232px]"
        }`}
      >
        {frameMode === "mobile" ? (
          <div className="hidden flex-1 flex-col items-center justify-start gap-3 px-6 py-8 lg:flex">
            <div className="flex items-center gap-3 text-xs text-fg-muted">
              <span>{hi ? "मोबाइल फ़्रेम प्रीव्यू (390px लाइव ऐप)" : "Mobile frame preview (390px live app)"}</span>
              <button
                type="button"
                onClick={() => setFrameMode("desktop")}
                className="fl-focus-ring rounded-full border border-border-strong bg-surface px-3 py-1 font-medium text-fg hover:bg-surface-elevated"
              >
                {hi ? "डेस्कटॉप पर लौटें" : "Back to desktop"}
              </button>
            </div>
            <div className="flex h-[812px] w-[410px] flex-col overflow-hidden rounded-[44px] border-[10px] border-neutral-800 bg-neutral-950 shadow-2xl ring-1 ring-border-strong">
              <div
                aria-hidden="true"
                className="flex h-7 shrink-0 items-center justify-center bg-neutral-950"
              >
                <span className="h-4 w-24 rounded-full bg-black ring-1 ring-neutral-800" />
              </div>
              <iframe
                key={iframeSrc}
                src={iframeSrc}
                title={hi ? "FraudLens मोबाइल दृश्य" : "FraudLens mobile view"}
                className="w-[390px] flex-1 border-0 bg-bg"
              />
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          className={`flex-1 pb-20 ${frameMode === "mobile" ? "lg:hidden" : ""}`}
        >
          {children}
        </main>
      </div>
      <div className={frameMode === "mobile" ? "lg:hidden" : ""}>
        <AskFraudLens isEmbedded={false} />
        <SosButton />
      </div>
      <HelpGuidePanel />
    </div>
  );
}
