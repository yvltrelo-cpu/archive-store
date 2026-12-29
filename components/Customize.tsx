"use client";
import { useEffect, useRef, useState } from "react";
import Storefront from "./Storefront";
import { supabase } from "@/lib/supabase";
import { uploadImage } from "@/lib/images";
import type { Category, Settings, SiteData } from "@/lib/types";

type Draft = { settings: Settings; categories: Category[]; featured: string[] };
const fromData = (d: SiteData): Draft => ({ settings: d.settings, categories: d.categories, featured: d.products.filter((p) => p.featured).map((p) => p.id) });

export default function Customize({ data, onSaved }: { data: SiteData; onSaved: () => Promise<void> }) {
  const [edit, setEdit] = useState<Draft | null>(null); // null = no unsaved changes
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const draft = edit ?? fromData(data);
  const s = draft.settings;

  const change = (patch: Partial<Draft>) => { setStatus(""); setEdit((e) => ({ ...(e ?? fromData(data)), ...patch })); };
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => change({ settings: { ...s, [key]: value } });

  useEffect(() => {
    if (!edit) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edit]);

  async function upload(file: File | undefined, key: "logo_image_url" | "background_image_url") {
    if (!file) return;
    setBusy(true); setStatus("Uploading…");
    try {
      const { url } = await uploadImage(file, "site", 1600);
      set(key, url);
      setStatus("Uploaded. Press Save changes to publish.");
    } catch (e) { setStatus((e as Error).message); }
    setBusy(false);
  }

  async function save() {
    if (draft.categories.some((c) => !c.name.trim())) return setStatus("Every category needs a name.");
    if (!/^[A-Za-z]{3}$/.test(s.currency)) return setStatus("Currency is a 3 letter code, such as USD.");
    setBusy(true); setStatus("Saving…");
    const { error } = await supabase().rpc("save_site", {
      settings: { ...s, currency: s.currency.toUpperCase() }, cats: draft.categories, featured_ids: draft.featured,
    });
    if (error) setStatus(error.message);
    else { await onSaved(); setEdit(null); setStatus("Published."); }
    setBusy(false);
  }

  const move = (i: number, by: number) => {
    const next = [...draft.categories];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    change({ categories: next });
  };

  const previewData: SiteData = {
    settings: { ...s, currency: s.currency.length === 3 ? s.currency : "USD" },
    categories: draft.categories,
    products: data.products.map((p) => ({ ...p, featured: draft.featured.includes(p.id) })),
  };

  const text = (label: string, key: "site_name" | "logo_text" | "announcement" | "currency", max = 120) => (
    <label className="field"><span>{label}</span><input className="input" maxLength={max} value={s[key]} onChange={(e) => set(key, e.target.value)} /></label>
  );
  const image = (label: string, key: "logo_image_url" | "background_image_url") => (
    <div className="field"><span>{label}</span>
      <div className="flex gap-2">
        <label className="btn">Upload<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy}
          onChange={(e) => { upload(e.target.files?.[0], key); e.target.value = ""; }} /></label>
        {s[key] && <button className="btn danger" onClick={() => set(key, null)}>Remove</button>}
      </div>
    </div>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="panel">
        {text("Website name", "site_name", 60)}
        {text("Logo text", "logo_text", 30)}
        {image("Logo image (replaces logo text)", "logo_image_url")}
        {image("Background image (tiles)", "background_image_url")}
        <div className="grid grid-cols-2 gap-3">
          {(["background_color", "text_color"] as const).map((k) => (
            <label key={k} className="field"><span>{k === "text_color" ? "Text colour" : "Background colour"}</span>
              <input type="color" className="input h-11" value={s[k]} onChange={(e) => set(k, e.target.value)} /></label>
          ))}
        </div>
        {text("Currency (USD, GBP, EUR, CAD…)", "currency", 3)}
        {text("Announcement (blank to hide)", "announcement")}
        <label className="field"><span>Products per row (desktop): {s.columns}</span>
          <input type="range" min={2} max={7} value={s.columns} className="w-full" onChange={(e) => set("columns", Number(e.target.value))} /></label>
        <label className="field"><span>Grid spacing: {s.grid_gap}px</span>
          <input type="range" min={0} max={80} value={s.grid_gap} className="w-full" onChange={(e) => set("grid_gap", Number(e.target.value))} /></label>
        <label className="mb-3 flex gap-2"><input type="checkbox" checked={s.open_new_tab} onChange={(e) => set("open_new_tab", e.target.checked)} /> Open all product links in a new tab</label>

        <div className="field"><span>Navigation categories (ALL is automatic)</span>
          {draft.categories.map((c, i) => (
            <div key={c.id} className="mb-1 flex gap-1">
              <input className="input" aria-label="Category name" maxLength={40} value={c.name}
                onChange={(e) => change({ categories: draft.categories.map((x) => x.id === c.id ? { ...x, name: e.target.value } : x) })} />
              <button className="btn !px-2" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button className="btn !px-2" aria-label="Move down" disabled={i === draft.categories.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button className="btn danger !px-2" aria-label={`Remove ${c.name}`} onClick={() => {
                const used = data.products.filter((p) => p.category_id === c.id).length;
                if (!used || confirm(`${used} product(s) in ${c.name} will become uncategorised when you save. Remove it?`))
                  change({ categories: draft.categories.filter((x) => x.id !== c.id) });
              }}>✕</button>
            </div>
          ))}
          <button className="btn mt-1" onClick={() => change({ categories: [...draft.categories, { id: crypto.randomUUID(), name: "NEW", sort_order: 0 }] })}>+ Category</button>
        </div>

        <div className="field"><span>Homepage featured products</span>
          <label className="mb-2 flex gap-2"><input type="checkbox" checked={s.featured_first} onChange={(e) => set("featured_first", e.target.checked)} /> Show featured products first</label>
          <div className="max-h-44 overflow-y-auto rounded border border-neutral-800 p-2">
            {data.products.length === 0 && <p className="text-neutral-500">Add products first.</p>}
            {data.products.map((p) => (
              <label key={p.id} className="flex gap-2 py-1"><input type="checkbox" checked={draft.featured.includes(p.id)}
                onChange={(e) => change({ featured: e.target.checked ? [...draft.featured, p.id] : draft.featured.filter((id) => id !== p.id) })} /><span className="truncate">{p.name}</span></label>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:sticky lg:top-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] tracking-[.2em] text-neutral-400">LIVE PREVIEW</span>
          <button className={`btn ${device === "desktop" ? "primary" : ""}`} onClick={() => setDevice("desktop")}>Desktop</button>
          <button className={`btn ${device === "mobile" ? "primary" : ""}`} onClick={() => setDevice("mobile")}>Mobile</button>
          <span className="flex-1" />
          <span role="status" className="text-neutral-400">{status || (edit ? "Unsaved changes" : "")}</span>
          {edit && <button className="btn" disabled={busy} onClick={() => { setEdit(null); setStatus(""); }}>Discard</button>}
          <button className="btn primary" disabled={!edit || busy} onClick={save}>Save changes</button>
        </div>
        <Preview width={device === "desktop" ? 1440 : 390} data={previewData} />
      </div>
    </div>
  );
}

/** Renders the real storefront at a true screen width, scaled to fit the panel. */
function Preview({ width, data }: { width: number; data: SiteData }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => el.clientWidth && setScale(Math.min(1, el.clientWidth / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={box} className="h-[75vh] overflow-y-auto overflow-x-hidden rounded border border-neutral-800 bg-black">
      {/* transform keeps the filter drawer inside the preview; zoom-like sizing keeps scrolling right */}
      <div style={{ width, zoom: scale, margin: "0 auto", transform: "translateZ(0)" }}>
        <Storefront data={data} preview />
      </div>
    </div>
  );
}
