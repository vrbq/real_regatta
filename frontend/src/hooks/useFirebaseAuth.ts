import { useCallback, useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { auth } from "../firebase";

export function useFirebaseAuth() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsBrowserFallback, setNeedsBrowserFallback] = useState(false);

  useEffect(() => {
    // Normalize 127.0.0.1 to localhost per Firebase Auth guidelines
    if (window.location.hostname === "127.0.0.1") {
      const url = new URL(window.location.href);
      url.hostname = "localhost";
      window.location.replace(url.toString());
      return;
    }

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<FirebaseUser | null> => {
    setAuthError(null);
    if (window.location.hostname === "127.0.0.1") {
      const url = new URL(window.location.href);
      url.hostname = "localhost";
      window.location.replace(url.toString());
      return null;
    }
    try {
      const res = await signInWithPopup(auth, new GoogleAuthProvider());
      setNeedsBrowserFallback(false);
      return res.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || "";
      if (
        window.self !== window.top ||
        code === "auth/popup-blocked" ||
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request" ||
        code === "auth/unauthorized-domain"
      ) {
        setNeedsBrowserFallback(true);
      }
      setAuthError(
        code === "auth/popup-closed-by-user"
          ? "Fenêtre de connexion fermée."
          : "Connexion Google impossible dans cet aperçu. Ouvrez l'application dans votre navigateur."
      );
      return null;
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  return {
    user,
    loading,
    authError,
    needsBrowserFallback,
    signInWithGoogle,
    logout,
  };
}
