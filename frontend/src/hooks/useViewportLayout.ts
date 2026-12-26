import { useEffect, useState } from "react";

export type ViewportLayout = "portrait-mobile" | "landscape-mobile" | "desktop";

function detectLayout(): ViewportLayout {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w >= 1024 && h >= 560) return "desktop";
  if (w > h) return "landscape-mobile";
  return "portrait-mobile";
}

export function useViewportLayout(): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(detectLayout);

  useEffect(() => {
    const update = () => setLayout(detectLayout());
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return layout;
}
