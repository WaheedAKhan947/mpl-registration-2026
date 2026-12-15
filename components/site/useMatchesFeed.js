"use client";

import { useSyncExternalStore } from "react";
import { feedIntervalMs } from "@/lib/matchesFeed";

// GET /api/matches, shared by every homepage section that shows fixtures: one
// request and one timer however many components use it. Paused while the tab
// is hidden; coming back to the tab refreshes at once. A failed request keeps
// the last data.
const RETURN_REFRESH_MS = 15 * 1000;

let data = null;
let timer = 0;
let loading = false;
let loadedAt = 0;
const listeners = new Set();

const visible = () => document.visibilityState === "visible";

function schedule() {
  clearTimeout(timer);
  if (listeners.size && visible()) timer = setTimeout(load, feedIntervalMs(data));
}

async function load() {
  if (loading) return;
  loading = true;
  loadedAt = Date.now();
  try {
    const res = await fetch("/api/matches", { cache: "no-store" });
    if (res.ok) {
      data = await res.json();
      listeners.forEach((notify) => notify());
    }
  } catch {
    // Keep showing whatever loaded last.
  } finally {
    loading = false;
    schedule();
  }
}

function onVisibility() {
  if (visible() && Date.now() - loadedAt > RETURN_REFRESH_MS) load();
  else schedule();
}

function subscribe(notify) {
  listeners.add(notify);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", onVisibility);
    load();
  }
  return () => {
    listeners.delete(notify);
    if (listeners.size) return;
    document.removeEventListener("visibilitychange", onVisibility);
    clearTimeout(timer);
  };
}

export default function useMatchesFeed() {
  return useSyncExternalStore(
    subscribe,
    () => data,
    () => null
  );
}
