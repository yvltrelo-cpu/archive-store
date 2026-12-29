"use client";
import { useState } from "react";
import ProductForm from "./ProductForm";
import Customize from "./Customize";
import { useSite } from "@/lib/useSite";
import { supabase } from "@/lib/supabase";
import { removeImage } from "@/lib/images";
import { money } from "@/lib/data";
import type { Product } from "@/lib/types";

export default function Dashboard() {
  const { data, error, refresh } = useSite(null);
  const [tab, setTab] = useState<"products" | "customize">("products");
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");

  async function signOut() {
    await supabase().auth.signOut();
    window.location.assign("/admin/login");
  }

  async function confirmDelete(p: Product) {
    const { data: rows, error } = await supabase().from("products").delete().eq("id", p.id).select("id");
    setDeleting(null);
    if (error || !rows?.length) return setNotice(error?.message ?? "Delete failed. Try signing in again.");
    await removeImage(p.image_path);
    setNotice(`Deleted ${p.name}.`);
    refresh();
  }

  const q = query.toLowerCase();
  const list = data?.products.filter((p) => `${p.name} ${p.brand ?? ""} ${p.tags.join(" ")}`.toLowerCase().includes(q)) ?? [];

  return (
    <div className="admin">
      <header className="flex flex-wrap items-center gap-2 border-b border-neutral-800 px-4 py-3">
        <span className="mr-4 font-mono text-xs tracking-[.3em]">DASHBOARD</span>
        <button className={`btn ${tab === "products" ? "primary" : ""}`} onClick={() => setTab("products")}>Products</button>
        <button className={`btn ${tab === "customize" ? "primary" : ""}`} onClick={() => setTab("customize")}>Customize</button>
        <span className="flex-1" />
        <a className="btn" href="/" target="_blank">View site</a>
        <button className="btn" onClick={signOut}>Sign out</button>
      </header>

      <main className="p-4">
        {error && <p role="alert" className="mb-3 text-red-400">{error}</p>}
        {notice && <p role="status" className="mb-3 text-neutral-300">{notice}</p>}
        {!data ? (
          <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded bg-neutral-900" />)}</div>
        ) : (
          <>
            {/* Both tabs stay mounted so unsaved customisation is not lost when switching. */}
            <section className={tab === "products" ? "mx-auto max-w-4xl" : "hidden"}>
              <div className="mb-4 flex gap-2">
                <input className="input" placeholder={`Search ${data.products.length} products`} value={query} onChange={(e) => setQuery(e.target.value)} />
                <button className="btn primary whitespace-nowrap" onClick={() => { setNotice(""); setEditing("new"); }}>+ Add product</button>
              </div>
              {list.length === 0 && <p className="panel text-center text-neutral-400">{data.products.length ? "No matches." : "No products yet. Add your first one."}</p>}
              <ul className="space-y-2">
                {list.map((p) => (
                  <li key={p.id} className="panel flex items-center gap-3 !p-3">
                    <img src={p.image_url} alt="" className="h-20 w-[60px] rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{p.name}{p.featured && <span title="Featured"> ★</span>}</div>
                      <div className="text-neutral-400">{money(p.price, data.settings.currency)} · {data.categories.find((c) => c.id === p.category_id)?.name ?? "Uncategorised"}</div>
                    </div>
                    <button className="btn" onClick={() => { setNotice(""); setEditing(p); }}>Edit</button>
                    <button className="btn danger" onClick={() => { setNotice(""); setDeleting(p); }}>Delete</button>
                  </li>
                ))}
              </ul>
            </section>
            <section className={tab === "customize" ? "" : "hidden"}>
              <Customize data={data} onSaved={refresh} />
            </section>
          </>
        )}
      </main>

      {editing && data && (
        <ProductForm product={editing === "new" ? null : editing} categories={data.categories} currency={data.settings.currency}
          onClose={() => setEditing(null)} onSaved={(name) => { setEditing(null); setNotice(`Saved ${name}. It is live on the site.`); refresh(); }} />
      )}
      {deleting && (
        <div className="modal">
          <div className="panel !max-w-sm" role="alertdialog" aria-label="Confirm delete">
            <p className="mb-4">Delete <b>{deleting.name}</b>? This cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button className="btn" onClick={() => setDeleting(null)} autoFocus>Cancel</button>
              <button className="btn danger" onClick={() => confirmDelete(deleting)}>Delete product</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
