"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { dictionaries, type Dictionary, type Lang } from "@/lib/i18n";
import { getFirebaseAuth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";

export type ThemeMode = "light" | "dark" | "system";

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
  configured: boolean;
  loading: boolean;
  signInWithGoogle: () => Promise<string | null>;
  signOut: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const LangContext = createContext<LangContextValue | null>(null);
const AuthContext = createContext<AuthContextValue | null>(null);

const THEME_STORAGE_KEY = "fraudlens-theme";
const LANG_STORAGE_KEY = "fraudlens-lang";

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
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);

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
  }, []);

  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => setResolved(applyThemeClass("system"));
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [mode]);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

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

  const signInWithGoogle = useCallback(async (): Promise<string | null> => {
    const auth = getFirebaseAuth();
    if (!auth) {
      return "Firebase web credentials are not configured yet. Add NEXT_PUBLIC_FIREBASE_* keys to web/.env.local.";
    }
    try {
      await signInWithPopup(auth, googleProvider);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "Sign-in failed.";
    }
  }, []);

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (auth) {
      await fbSignOut(auth);
    }
  }, []);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!user) return null;
    return user.getIdToken();
  }, [user]);

  const themeValue = useMemo(() => ({ mode, resolved, setMode }), [mode, resolved, setMode]);
  const langValue = useMemo(
    () => ({ lang, t: dictionaries[lang], setLang, toggleLang }),
    [lang, setLang, toggleLang]
  );
  const authValue = useMemo(
    () => ({
      user,
      configured: isFirebaseConfigured,
      loading: authLoading,
      signInWithGoogle,
      signOut,
      getIdToken,
    }),
    [user, authLoading, signInWithGoogle, signOut, getIdToken]
  );

  return (
    <ThemeContext.Provider value={themeValue}>
      <LangContext.Provider value={langValue}>
        <AuthContext.Provider value={authValue}>{children}</AuthContext.Provider>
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
