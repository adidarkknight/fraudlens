"use client";

import React from "react";
import { Sidebar } from "@/components/sidebar";
import { SosButton } from "@/components/sos-button";
import { AskFraudLens } from "@/components/ask-fraudlens";
import { useUi } from "@/components/providers";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebarCollapsed } = useUi();

  return (
    <div className="flex min-h-screen bg-bg text-fg">
      <Sidebar />
      <div
        className={`flex min-w-0 flex-1 flex-col pt-14 ${
          sidebarCollapsed ? "lg:pl-[64px]" : "lg:pl-[232px]"
        }`}
      >
        <main id="main-content" className="flex-1 pb-20">
          {children}
        </main>
      </div>
      <AskFraudLens />
      <SosButton />
    </div>
  );
}
