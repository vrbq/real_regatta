import { useCallback, useEffect, useRef, useState } from "react";

const SESSION_KEY = "offshore2d_admin_cheat_v1";

/**
 * Hidden Admin / Cheat mode for time-acceleration & step-skipping.
 * Disabled by default for all players.
 *
 * Secret activation combos:
 *  - Desktop keyboard: Ctrl + Shift + A (or typing "cheat" anywhere outside an input)
 *  - Mobile & Desktop touch: 5 rapid taps (< 2s) on the app logo or race title
 */
export function useAdminCheat() {
  const [isAdminCheat, setIsAdminCheat] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [adminToast, setAdminToast] = useState<string | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const keyBufferRef = useRef<string>("");
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setAdminToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setAdminToast(null), 2600);
  }, []);

  const toggleAdminCheat = useCallback(() => {
    setIsAdminCheat((prev) => {
      const next = !prev;
      try {
        if (next) sessionStorage.setItem(SESSION_KEY, "1");
        else sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // ignore storage errors
      }
      showToast(next ? "Mode Admin activé (accélération & skip débloqués)" : "Mode Admin désactivé");
      return next;
    });
  }, [showToast]);

  const disableAdminCheat = useCallback(() => {
    setIsAdminCheat(false);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    showToast("Mode Admin désactivé");
  }, [showToast]);

  // 5 rapid taps within 2 seconds on the title/logo toggles Admin mode (works on mobile & desktop)
  const registerSecretTap = useCallback(() => {
    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2000);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 5) {
      tapTimesRef.current = [];
      toggleAdminCheat();
    }
  }, [toggleAdminCheat]);

  // Desktop keyboard combo: Ctrl+Shift+A or typing "cheat"
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "A" || e.key === "a")) {
        e.preventDefault();
        toggleAdminCheat();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        keyBufferRef.current = (keyBufferRef.current + e.key.toLowerCase()).slice(-8);
        if (keyBufferRef.current.endsWith("cheat")) {
          keyBufferRef.current = "";
          toggleAdminCheat();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleAdminCheat]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  return {
    isAdminCheat,
    adminToast,
    toggleAdminCheat,
    disableAdminCheat,
    registerSecretTap,
  };
}
