"use client";
import Storefront from "./Storefront";
import { useSite } from "@/lib/useSite";
import type { SiteData } from "@/lib/types";

export default function Live({ initial }: { initial: SiteData | null }) {
  const { data, error, refresh } = useSite(initial);
  if (!data) return (
    <p className="empty">{error ? <>Could not load products. <button onClick={refresh} style={{ textDecoration: "underline" }}>Try again</button></> : "Loading…"}</p>
  );
  return <Storefront data={data} />;
}
