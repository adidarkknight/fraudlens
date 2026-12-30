"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { dictionaries, type Dictionary, type Lang } from "@/lib/i18n";
import { fetchMe, updatePreferences, type UserProfile } from "@/lib/api";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";

export type ThemeMode = "light" | "dark" | "system";

export interface DemoSession {
  display_name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  lang: Lang;
  isDemo: true;
}

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
}

interface LangContextValue {
  lang: Lang;
  t: Dictionary;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
}

interface AuthContextValue {
  user: FirebaseUser | null;
  profile: UserProfile | null;
  demoSession: DemoSession | null;
  isSignedIn: boolean;
  isAdmin: boolean;
  needsOnboarding: boolean;
  configured: boolean;
  loading: boolean;
  signInWithGoogle: (opts?: { loginHint?: string; preferredName?: string }) => Promise<string | null>;
  setDemoSession: (session: DemoSession | null) => void;
  signOut: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  refreshProfile: () => Promise<UserProfile | null>;
}

interface UiContextValue {
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  chatOpen: boolean;
  setChatOpen: (v: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const LangContext = createContext<LangContextValue | null>(null);
const AuthContext = createContext<AuthContextValue | null>(null);
const UiContext = createContext<UiContextValue | null>(null);

const THEME_STORAGE_KEY = "fraudlens-theme";
const LANG_STORAGE_KEY = "fraudlens-lang";
const SIDEBAR_STORAGE_KEY = "fraudlens-sidebar-collapsed";
const DEMO_SESSION_KEY = "fraudlens-demo-session";

export function formatAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";
  const msg = err instanceof Error ? err.message : "";

  if (code === "auth/unauthorized-domain" || msg.includes("unauthorized-domain")) {
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    if (host === "127.0.0.1") {
      return "This browser address (127.0.0.1) is not allowed for Google sign-in. Please open http://localhost:3000 instead.";
    }
    return `Sign-in is not enabled for "${host || "this domain"}" yet. Open http://localhost:3000 or add this domain in Authentication settings.`;
  }
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in popup was closed before completing.";
  }
  if (code === "auth/popup-blocked") {
    return "Sign-in popup was blocked by your browser. Please allow popups and try again.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error while signing in. Check your connection and try again.";
  }
  if (code === "auth/operation-not-allowed") {
    return "This sign-in method is not enabled yet.";
  }
  return "Could not complete sign-in. Please try again.";
}

function applyThemeClass(mode: ThemeMode): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = mode === "system" ? (prefersDark ? "dark" : "light") : mode;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
  return resolved;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("dark");
  const [resolved, setResolved] = useState<"light" | "dark">("dark");
  const [lang, setLangState] = useState<Lang>("en");
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [demoSession, setDemoSessionState] = useState<DemoSession | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    const savedTheme = (localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null) ?? "dark";
    const validTheme: ThemeMode =
      savedTheme === "light" || savedTheme === "dark" || savedTheme === "system"
        ? savedTheme
        : "dark";
    setModeState(validTheme);
    setResolved(applyThemeClass(validTheme));

    const savedLang = (localStorage.getItem(LANG_STORAGE_KEY) as Lang | null) ?? "en";
    const validLang: Lang = savedLang === "hi" ? "hi" : "en";
    setLangState(validLang);
    document.documentElement.lang = validLang;

    const savedCollapsed = localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
    setSidebarCollapsedState(savedCollapsed);

    try {
      const rawDemo = localStorage.getItem(DEMO_SESSION_KEY);
      if (rawDemo) {
        const parsed = JSON.parse(rawDemo) as DemoSession;
        if (parsed && parsed.isDemo && parsed.display_name) {
          setDemoSessionState(parsed);
        }
      }
    } catch {
      localStorage.removeItem(DEMO_SESSION_KEY);
    }
  }, []);

  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => setResolved(applyThemeClass("system"));
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [mode]);

  const loadBackendProfile = useCallback(
    async (fbUser: FirebaseUser | null): Promise<UserProfile | null> => {
      if (!fbUser) {
        setProfile(null);
        return null;
      }
      try {
        const token = await fbUser.getIdToken();
        const me = await fetchMe(token);
        setProfile(me);
        return me;
      } catch {
        setProfile(null);
        return null;
      }
    },
    []
  );

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        // Real session takes precedence over any local demo preview
        setDemoSessionState(null);
        localStorage.removeItem(DEMO_SESSION_KEY);
      }
      await loadBackendProfile(fbUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, [loadBackendProfile]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
    setResolved(applyThemeClass(next));
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem(LANG_STORAGE_KEY, next);
    document.documentElement.lang = next;
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "en" ? "hi" : "en");
  }, [lang, setLang]);

  const setSidebarCollapsed = useCallback((v: boolean) => {
    setSidebarCollapsedState(v);
    localStorage.setItem(SIDEBAR_STORAGE_KEY, v ? "true" : "false");
  }, []);

  const setDemoSession = useCallback((session: DemoSession | null) => {
    setDemoSessionState(session);
    if (session) {
      localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(DEMO_SESSION_KEY);
    }
  }, []);

  const signInWithGoogle = useCallback(
    async (opts?: { loginHint?: string; preferredName?: string }): Promise<string | null> => {
      const auth = getFirebaseAuth();
      if (!auth) {
        return "Google sign-in is not available right now. Please try again later.";
      }
      try {
        const provider = new GoogleAuthProvider();
        const params: Record<string, string> = { prompt: "select_account" };
        if (opts?.loginHint && opts.loginHint.includes("@")) {
          params.login_hint = opts.loginHint.trim();
        }
        provider.setCustomParameters(params);

        const cred = await signInWithPopup(auth, provider);
        setDemoSession(null);

        const token = await cred.user.getIdToken();
        const preferredName = opts?.preferredName?.trim();
        if (preferredName) {
          try {
            const updated = await updatePreferences({ display_name: preferredName }, token);
            setProfile(updated);
            return null;
          } catch {
            // fall through to fetch profile
          }
        }
        await loadBackendProfile(cred.user);
        return null;
      } catch (err) {
        return formatAuthError(err);
      }
    },
    [loadBackendProfile, setDemoSession]
  );

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (auth && user) {
      await fbSignOut(auth);
    }
    setProfile(null);
    setDemoSession(null);
  }, [user, setDemoSession]);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!user) return null;
    return user.getIdToken();
  }, [user]);

  const refreshProfile = useCallback(async () => {
    return loadBackendProfile(user);
  }, [user, loadBackendProfile]);

  const isSignedIn = Boolean(user || demoSession);
  const isAdmin = Boolean(user && profile?.role === "admin");
  const needsOnboarding = Boolean(user && profile && (!profile.display_name || !profile.city));

  const themeValue = useMemo(() => ({ mode, resolved, setMode }), [mode, resolved, setMode]);
  const langValue = useMemo(
    () => ({ lang, t: dictionaries[lang], setLang, toggleLang }),
    [lang, setLang, toggleLang]
  );
  const authValue = useMemo(
    () => ({
      user,
      profile,
      demoSession,
      isSignedIn,
      isAdmin,
      needsOnboarding,
      configured: isFirebaseConfigured,
      loading: authLoading,
      signInWithGoogle,
      setDemoSession,
      signOut,
      getIdToken,
      refreshProfile,
    }),
    [
      user,
      profile,
      demoSession,
      isSignedIn,
      isAdmin,
      needsOnboarding,
      authLoading,
      signInWithGoogle,
      setDemoSession,
      signOut,
      getIdToken,
      refreshProfile,
    ]
  );
  const uiValue = useMemo(
    () => ({ sidebarCollapsed, setSidebarCollapsed, chatOpen, setChatOpen }),
    [sidebarCollapsed, setSidebarCollapsed, chatOpen]
  );

  return (
    <ThemeContext.Provider value={themeValue}>
      <LangContext.Provider value={langValue}>
        <AuthContext.Provider value={authValue}>
          <UiContext.Provider value={uiValue}>{children}</UiContext.Provider>
        </AuthContext.Provider>
      </LangContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside AppProviders");
  return ctx;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used inside AppProviders");
  return ctx;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AppProviders");
  return ctx;
}

export function useUi() {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error("useUi must be used inside AppProviders");
  return ctx;
}
