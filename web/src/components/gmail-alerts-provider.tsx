"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE_URL } from "@/lib/api";
import { useAuth } from "@/components/providers";

export interface GmailAlertItem {
  id: string;
  is_demo: boolean;
  is_latest_email?: boolean;
  demo_label?: string;
  sender_display: string;
  sender_email: string;
  subject: string;
  to_recipients: string[];
  cc_recipients: string[];
  received_at: string | null;
  risk_score: number;
  risk_level: "low" | "medium" | "high";
  scam_type: string;
  suspicious_items: { kind: "link" | "qr" | "attachment"; value: string; shown_text?: string }[];
  reasons_en: string[];
  reasons_hi: string[];
  what_could_happen_en: string;
  what_could_happen_hi: string;
  recommended_actions_en: string[];
  recommended_actions_hi: string[];
  unreadable_parts: string[];
  other_consenting_users_count: number;
  is_read: boolean;
  user_feedback: "correct" | "false_alarm" | null;
  qr_preview_data_url?: string | null;
}

export interface SyncSummary {
  empty_inbox: boolean;
  fetched_count: number;
  scanned_count: number;
  skipped_count: number;
  new_alerts_count: number;
  low_count: number;
}

interface GmailAlertsContextValue {
  alerts: GmailAlertItem[];
  unreadCount: number;
  connectionStatus: "disconnected" | "connected" | "reconnect_required";
  oauthConfigured: boolean;
  emailMasked: string | null;
  shareLinkCountConsent: boolean;
  lastSyncAt: string | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  lastSyncSummary: SyncSummary | null;
  refresh: () => Promise<void>;
  syncNow: () => Promise<SyncSummary | null>;
  markAllRead: () => Promise<void>;
  submitFeedback: (alertId: string, feedback: "correct" | "false_alarm") => Promise<boolean>;
  setLinkCountConsent: (enabled: boolean) => Promise<boolean>;
  clearError: () => void;
}

const GmailAlertsContext = createContext<GmailAlertsContextValue | null>(null);

export function GmailAlertsProvider({ children }: { children: React.ReactNode }) {
  const { user, getIdToken } = useAuth();
  const [alerts, setAlerts] = useState<GmailAlertItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState<"disconnected" | "connected" | "reconnect_required">(
    "disconnected"
  );
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [emailMasked, setEmailMasked] = useState<string | null>(null);
  const [shareLinkCountConsent, setShareLinkCountConsent] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncSummary | null>(null);

  const syncingRef = useRef(false);
  const autoSyncedConnectedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setAlerts([]);
      setUnreadCount(0);
      setConnectionStatus("disconnected");
      setEmailMasked(null);
      setLastSyncAt(null);
      setShareLinkCountConsent(false);
      return;
    }
    const token = await getIdToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/alerts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setAlerts(Array.isArray(data.alerts) ? data.alerts : []);
      setUnreadCount(Number(data.unread_count || 0));
      setConnectionStatus(data.connection_status || "disconnected");
      setOauthConfigured(Boolean(data.oauth_configured));
      setEmailMasked(data.email_masked ?? null);
      setShareLinkCountConsent(Boolean(data.share_link_count_consent));
      setLastSyncAt(data.last_sync_at ?? null);
    } catch {
      // Keep UI quiet on background refresh failure; manual view shows error cleanly
    } finally {
      setLoading(false);
    }
  }, [user, getIdToken]);

  const syncNow = useCallback(async (): Promise<SyncSummary | null> => {
    if (!user || syncingRef.current) return null;
    const token = await getIdToken();
    if (!token) return null;
    syncingRef.current = true;
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/alerts/sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 409) {
        setConnectionStatus("reconnect_required");
        setError("Your Gmail access expired. Please click Reconnect Gmail.");
        return null;
      }
      if (res.status === 404) {
        setConnectionStatus("disconnected");
        return null;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || `Could not check Gmail (HTTP ${res.status}).`);
      }
      const summary = (await res.json()) as SyncSummary;
      setLastSyncSummary(summary);
      await refresh();
      return summary;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check Gmail right now.");
      return null;
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [user, getIdToken, refresh]);

  const markAllRead = useCallback(async () => {
    if (!user) return;
    const token = await getIdToken();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/gmail/alerts/mark-read`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setUnreadCount(0);
        setAlerts((prev) => prev.map((a) => ({ ...a, is_read: true })));
      }
    } catch {
      // ignore quietly
    }
  }, [user, getIdToken]);

  const submitFeedback = useCallback(
    async (alertId: string, feedback: "correct" | "false_alarm"): Promise<boolean> => {
      if (!user) return false;
      const token = await getIdToken();
      if (!token) return false;
      try {
        const res = await fetch(`${API_BASE_URL}/gmail/alerts/${alertId}/feedback`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ feedback }),
        });
        if (!res.ok) return false;
        setAlerts((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, user_feedback: feedback } : a))
        );
        return true;
      } catch {
        return false;
      }
    },
    [user, getIdToken]
  );

  const setLinkCountConsent = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      if (!user) return false;
      const token = await getIdToken();
      if (!token) return false;
      try {
        const res = await fetch(`${API_BASE_URL}/gmail/alerts/consent`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ share_link_count_consent: enabled }),
        });
        if (!res.ok) return false;
        setShareLinkCountConsent(enabled);
        return true;
      } catch {
        return false;
      }
    },
    [user, getIdToken]
  );

  // Initial load on sign-in
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Auto-sync once immediately after Google OAuth redirect (?gmail=connected)
  useEffect(() => {
    if (!user || connectionStatus !== "connected" || autoSyncedConnectedRef.current) return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("gmail") === "connected") {
      autoSyncedConnectedRef.current = true;
      void syncNow();
    }
  }, [user, connectionStatus, syncNow]);

  // Check for new emails every 60 seconds while app is open, connected, and tab visible
  useEffect(() => {
    if (!user || connectionStatus !== "connected") return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncNow();
      }
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [user, connectionStatus, syncNow]);

  const value = useMemo(
    () => ({
      alerts,
      unreadCount,
      connectionStatus,
      oauthConfigured,
      emailMasked,
      shareLinkCountConsent,
      lastSyncAt,
      loading,
      syncing,
      error,
      lastSyncSummary,
      refresh,
      syncNow,
      markAllRead,
      submitFeedback,
      setLinkCountConsent,
      clearError: () => setError(null),
    }),
    [
      alerts,
      unreadCount,
      connectionStatus,
      oauthConfigured,
      emailMasked,
      shareLinkCountConsent,
      lastSyncAt,
      loading,
      syncing,
      error,
      lastSyncSummary,
      refresh,
      syncNow,
      markAllRead,
      submitFeedback,
      setLinkCountConsent,
    ]
  );

  return <GmailAlertsContext.Provider value={value}>{children}</GmailAlertsContext.Provider>;
}

export function useGmailAlerts() {
  const ctx = useContext(GmailAlertsContext);
  if (!ctx) throw new Error("useGmailAlerts must be used inside GmailAlertsProvider");
  return ctx;
}
