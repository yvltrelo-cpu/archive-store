"use client";
import { useEffect } from "react";
import Storefront from "./Storefront";
import Skeleton from "./Skeleton";
import Setup from "./Setup";
import { configured } from "@/lib/env";
import { useSite } from "@/lib/useSite";

export default function Live() {
  return configured ? <Shop /> : <Setup />;
}

function Shop() {
  const { data, error, refresh } = useSite(null);
  const name = data?.settings.site_name;
  useEffect(() => { if (name) document.title = name; }, [name]);
  if (data) return <Storefront data={data} />;
  if (!error) return <Skeleton />;
  return <p className="empty">Could not load products. <button onClick={refresh} style={{ textDecoration: "underline" }}>Try again</button></p>;
}
