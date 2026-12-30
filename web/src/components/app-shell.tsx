"use client";

import React from "react";
import { Sidebar } from "@/components/sidebar";
import { Footer } from "@/components/footer";
import { SosButton } from "@/components/sos-button";
import { AskFraudLens } from "@/components/ask-fraudlens";
import { AccountMenu } from "@/components/account-menu";
import { useUi } from "@/components/providers";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebarCollapsed } = useUi();

  return (
    <div className="flex min-h-screen bg-bg text-fg">
      <Sidebar />

      {/* Top-right login / profile avatar visible on every desktop screen */}
      <div className="fixed right-5 top-4 z-40 hidden lg:block">
        <AccountMenu />
      </div>

      <div
        className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
          sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-[248px]"
        }`}
      >
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <Footer />
      </div>
      <AskFraudLens />
      <SosButton />
    </div>
  );
}
