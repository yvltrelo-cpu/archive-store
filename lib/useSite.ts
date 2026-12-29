"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { loadSite } from "./data";
import type { SiteData } from "./types";

/** Site data that refetches whenever the database changes. */
export function useSite(initial: SiteData | null) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const run = ++latest.current;
    try {
      const next = await loadSite(supabase());
      if (run === latest.current) { setData(next); setError(""); }
    } catch (e) {
      if (run === latest.current) setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const db = supabase();
    const soon = () => { clearTimeout(timer.current); timer.current = setTimeout(refresh, 250); };
    const channel = db.channel(`site-${Math.random().toString(36).slice(2)}`);
    for (const table of ["products", "categories", "site_settings"])
      channel.on("postgres_changes", { event: "*", schema: "public", table }, soon);
    if (!initial) refresh(); // do not wait for the live connection to show data
    channel.subscribe((status) => { if (status === "SUBSCRIBED") soon(); });
    // Catch up after sleep, lost connection, or the back button.
    const wake = () => { if (document.visibilityState === "visible") soon(); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", soon);
    window.addEventListener("pageshow", soon);
    return () => {
      clearTimeout(timer.current);
      db.removeChannel(channel);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", soon);
      window.removeEventListener("pageshow", soon);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  return { data, error, refresh };
}
