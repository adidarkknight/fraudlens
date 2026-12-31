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
import { GmailAlertsProvider } from "@/components/gmail-alerts-provider";

// Only Light and Dark themes (no System option). Default: Dark.
export type ThemeMode = "light" | "dark";
export type FrameMode = "desktop" | "mobile";

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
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
  isSignedIn: boolean;
  isAdmin: boolean;
  needsOnboarding: boolean;
  configured: boolean;
  loading: boolean;
  signInWithGoogle: (opts?: { loginHint?: string; preferredName?: string }) => Promise<string | null>;
  signOut: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  refreshProfile: () => Promise<UserProfile | null>;
}

interface UiContextValue {
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  chatOpen: boolean;
  setChatOpen: (v: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (v: boolean) => void;
  frameMode: FrameMode;
  setFrameMode: (v: FrameMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const LangContext = createContext<LangContextValue | null>(null);
const AuthContext = createContext<AuthContextValue | null>(null);
const UiContext = createContext<UiContextValue | null>(null);

const THEME_STORAGE_KEY = "fraudlens-theme";
const LANG_STORAGE_KEY = "fraudlens-lang";
const SIDEBAR_STORAGE_KEY = "fraudlens-sidebar-collapsed";

export function formatAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";
  const msg = err instanceof Error ? err.message : "";

  if (code === "auth/unauthorized-domain" || msg.includes("unauthorized-domain")) {
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    if (host === "127.0.0.1") {
      return "This address (127.0.0.1) is not authorized for Google sign-in. Please open http://localhost:3000 instead.";
    }
    return `Sign-in is not authorized for "${host || "this domain"}". Add it in Firebase Console → Authentication → Authorized domains.`;
  }
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in window was closed before completing.";
  }
  if (code === "auth/popup-blocked") {
    return "Popup was blocked by your browser. Allow popups and try again.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error while signing in. Check your connection and try again.";
  }
  if (
    code === "auth/operation-not-allowed" ||
    code === "auth/billing-not-enabled" ||
    code === "auth/invalid-app-credential" ||
    code === "auth/captcha-check-failed"
  ) {
    return "Phone SMS OTP is not enabled on this Firebase project (requires Blaze billing). Please use Google sign-in.";
  }
  return msg || "Could not complete sign-in. Please try again.";
}

function applyThemeClass(mode: ThemeMode): ThemeMode {
  if (typeof window === "undefined") return "dark";
  document.documentElement.classList.toggle("dark", mode === "dark");
  document.documentElement.style.colorScheme = mode;
  return mode;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("dark");
  const [lang, setLangState] = useState<Lang>("en");
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [frameMode, setFrameMode] = useState<FrameMode>("desktop");

  useEffect(() => {
    const rawTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const validTheme: ThemeMode = rawTheme === "light" ? "light" : "dark";
    setModeState(validTheme);
    applyThemeClass(validTheme);

    const savedLang = localStorage.getItem(LANG_STORAGE_KEY);
    const validLang: Lang = savedLang === "hi" ? "hi" : savedLang === "mr" ? "mr" : "en";
    setLangState(validLang);
    document.documentElement.lang = validLang;

    setSidebarCollapsedState(localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true");

    // Sync theme/language across Mobile iframe & parent desktop window via storage events
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const next: ThemeMode = e.newValue === "light" ? "light" : "dark";
        setModeState(next);
        applyThemeClass(next);
      }
      if (e.key === LANG_STORAGE_KEY) {
        const next: Lang = e.newValue === "hi" ? "hi" : e.newValue === "mr" ? "mr" : "en";
        setLangState(next);
        document.documentElement.lang = next;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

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
      await loadBackendProfile(fbUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, [loadBackendProfile]);

  const setMode = useCallback((next: ThemeMode) => {
    const safe: ThemeMode = next === "light" ? "light" : "dark";
    setModeState(safe);
    localStorage.setItem(THEME_STORAGE_KEY, safe);
    applyThemeClass(safe);
  }, []);

  const toggleTheme = useCallback(() => {
    setMode(mode === "dark" ? "light" : "dark");
  }, [mode, setMode]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem(LANG_STORAGE_KEY, next);
    document.documentElement.lang = next;
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "en" ? "hi" : lang === "hi" ? "mr" : "en");
  }, [lang, setLang]);

  const setSidebarCollapsed = useCallback((v: boolean) => {
    setSidebarCollapsedState(v);
    localStorage.setItem(SIDEBAR_STORAGE_KEY, v ? "true" : "false");
  }, []);

  const signInWithGoogle = useCallback(
    async (opts?: { loginHint?: string; preferredName?: string }): Promise<string | null> => {
      const auth = getFirebaseAuth();
      if (!auth) {
        return "Google sign-in is not configured on this deployment.";
      }
      try {
        const provider = new GoogleAuthProvider();
        const params: Record<string, string> = { prompt: "select_account" };
        if (opts?.loginHint && opts.loginHint.includes("@")) {
          params.login_hint = opts.loginHint.trim();
        }
        provider.setCustomParameters(params);

        const cred = await signInWithPopup(auth, provider);
        const token = await cred.user.getIdToken();
        const preferredName = opts?.preferredName?.trim();
        if (preferredName) {
          try {
            const updated = await updatePreferences({ display_name: preferredName }, token);
            setProfile(updated);
            return null;
          } catch {
            // fall through to reload profile
          }
        }
        await loadBackendProfile(cred.user);
        return null;
      } catch (err) {
        return formatAuthError(err);
      }
    },
    [loadBackendProfile]
  );

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (auth && user) {
      await fbSignOut(auth);
    }
    setProfile(null);
  }, [user]);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!user) return null;
    return user.getIdToken();
  }, [user]);

  const refreshProfile = useCallback(async () => {
    return loadBackendProfile(user);
  }, [user, loadBackendProfile]);

  const isSignedIn = Boolean(user);
  const isAdmin = Boolean(user && profile?.role === "admin");
  const needsOnboarding = Boolean(user && profile && (!profile.display_name || !profile.city));

  const themeValue = useMemo(
    () => ({ mode, resolved: mode, setMode, toggleTheme }),
    [mode, setMode, toggleTheme]
  );
  const langValue = useMemo(
    () => ({ lang, t: dictionaries[lang], setLang, toggleLang }),
    [lang, setLang, toggleLang]
  );
  const authValue = useMemo(
    () => ({
      user,
      profile,
      isSignedIn,
      isAdmin,
      needsOnboarding,
      configured: isFirebaseConfigured,
      loading: authLoading,
      signInWithGoogle,
      signOut,
      getIdToken,
      refreshProfile,
    }),
    [user, profile, isSignedIn, isAdmin, needsOnboarding, authLoading, signInWithGoogle, signOut, getIdToken, refreshProfile]
  );
  const uiValue = useMemo(
    () => ({
      sidebarCollapsed,
      setSidebarCollapsed,
      chatOpen,
      setChatOpen,
      helpOpen,
      setHelpOpen,
      frameMode,
      setFrameMode,
    }),
    [sidebarCollapsed, setSidebarCollapsed, chatOpen, helpOpen, frameMode]
  );

  return (
    <ThemeContext.Provider value={themeValue}>
      <LangContext.Provider value={langValue}>
        <AuthContext.Provider value={authValue}>
          <GmailAlertsProvider>
            <UiContext.Provider value={uiValue}>{children}</UiContext.Provider>
          </GmailAlertsProvider>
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
