"use client";

import { useEffect, useRef } from "react";

// Runs `callback` every `ms` while this browser tab is visible. A hidden tab
// makes no requests; returning to it runs the callback at once when a turn was
// missed. ms = 0 switches it off. Does not run on mount.
export default function useVisibleInterval(callback, ms) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  });

  useEffect(() => {
    if (!ms) return undefined;
    let last = Date.now();
    const run = () => {
      last = Date.now();
      saved.current();
    };
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, ms);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= ms) run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ms]);
}
