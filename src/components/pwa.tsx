"use client";

import { useEffect } from "react";

/** Daftarkan service worker supaya aplikasi bisa dipasang di HP. */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
