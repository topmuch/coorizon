"use client";

import * as React from "react";
import { useTheme } from "next-themes";

/**
 * Scoped dark mode — each dashboard (superadmin, candidat, entreprise,
 * formateur, agent) keeps its own light/dark preference, stored per scope.
 *
 * This solves the cross-contamination issue: when the superadmin activates
 * the dark mode, only the superadmin dashboard turns dark. A candidate on
 * the same browser keeps their own (independent) preference, and the public
 * landing pages always stay light (enforced in site-app.tsx).
 */

const STORAGE_PREFIX = "coorizon-theme-";

export type ThemeScope =
  | "admin"
  | "candidate"
  | "recruiter"
  | "trainer"
  | "agent";

export type ScopedTheme = "light" | "dark";

function readScopedTheme(scope: ThemeScope): ScopedTheme {
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + scope) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

function writeScopedTheme(scope: ThemeScope, theme: ScopedTheme): void {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + scope, theme);
  } catch {
    // Storage unavailable — preference simply won't persist.
  }
}

/**
 * Hook used inside a dashboard shell. On mount it applies the preference
 * saved for this scope (via next-themes → `dark` class on <html>), and the
 * returned setter persists the choice under the scope's own key.
 */
export function useScopedTheme(scope: ThemeScope) {
  const { setTheme } = useTheme();
  const [theme, setThemeState] = React.useState<ScopedTheme>("light");

  // On mount: restore this scope's preference and apply it document-wide.
  React.useEffect(() => {
    const stored = readScopedTheme(scope);
    setThemeState(stored);
    setTheme(stored);
  }, [scope, setTheme]);

  const setScopedTheme = React.useCallback(
    (next: ScopedTheme) => {
      setThemeState(next);
      setTheme(next);
      writeScopedTheme(scope, next);
    },
    [scope, setTheme]
  );

  const toggleTheme = React.useCallback(() => {
    setScopedTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setScopedTheme]);

  return { theme, setTheme: setScopedTheme, toggleTheme };
}
