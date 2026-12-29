import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS, type Product, type SiteData } from "./types";

export async function loadSite(db: SupabaseClient): Promise<SiteData> {
  const products: Product[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("products").select("*")
      .order("created_at", { ascending: false }).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    products.push(...(data as Product[]).map((p) => ({ ...p, price: Number(p.price) })));
    if (data.length < 1000) break;
  }
  const [s, c] = await Promise.all([
    db.from("site_settings").select("*").eq("id", 1).maybeSingle(),
    db.from("categories").select("*").order("sort_order"),
  ]);
  if (s.error || c.error) throw new Error((s.error ?? c.error)!.message);
  return { settings: { ...DEFAULT_SETTINGS, ...(s.data ?? {}) }, categories: c.data ?? [], products };
}

export function money(value: number, currency: string) {
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
}
