"use client";
import { useEffect, useMemo, useState } from "react";
import { money } from "@/lib/data";
import type { Product, SiteData } from "@/lib/types";

type Sort = "newest" | "low" | "high";
const EMPTY = { brand: "", min: "", max: "", sort: "" as Sort | "" };

export default function Storefront({ data, preview = false }: { data: SiteData; preview?: boolean }) {
  const { settings: s, categories, products } = data;
  const [cat, setCat] = useState("");
  const [f, setF] = useState(EMPTY);
  const [open, setOpen] = useState(false);

  // A category deleted while selected falls back to ALL.
  const active = categories.some((c) => c.id === cat) ? cat : "";
  const brands = useMemo(() => [...new Set(products.map((p) => p.brand?.trim()).filter(Boolean) as string[])].sort(), [products]);
  const brand = brands.includes(f.brand) ? f.brand : "";

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const newest = (a: Product, b: Product) => b.created_at.localeCompare(a.created_at);
  const shown = products
    .filter((p) => (!active || p.category_id === active) && (!brand || p.brand?.trim() === brand)
      && (f.min === "" || p.price >= Number(f.min)) && (f.max === "" || p.price <= Number(f.max)))
    .sort((a, b) => {
      if (f.sort === "low") return a.price - b.price;
      if (f.sort === "high") return b.price - a.price;
      if (!f.sort && s.featured_first && a.featured !== b.featured) return a.featured ? -1 : 1;
      return newest(a, b);
    });

  const count = [active, brand, f.min, f.max, f.sort].filter(Boolean).length;
  const reset = () => { setF(EMPTY); setCat(""); };
  const style = { background: s.background_color, color: s.text_color } as React.CSSProperties;

  return (
    <div className="shop" style={style}>
      {s.background_image_url && <div className="shop-bg" aria-hidden style={{ backgroundImage: `url(${JSON.stringify(s.background_image_url)})` }} />}
      {s.announcement && <div className="announce">{s.announcement}</div>}
      <div className="shop-in">
        <header className="logo">
          <button onClick={reset} aria-label={`${s.site_name} home`}>
            {s.logo_image_url ? <img src={s.logo_image_url} alt={s.site_name} /> : s.logo_text}
          </button>
        </header>

        <nav className="navrow">
          <div className="cats">
            {[{ id: "", name: "ALL" }, ...categories].map((c) => (
              <button key={c.id} className="cat" aria-pressed={active === c.id} onClick={() => setCat(c.id)}>{c.name}</button>
            ))}
          </div>
          <button className="filter-btn" onClick={() => setOpen(true)} aria-expanded={open}>
            FILTER{count > 0 && ` (${count})`}
            <svg width="17" height="15" viewBox="0 0 17 15" fill="currentColor" aria-hidden>
              <path d="M1 0h2v15H1zM7.5 0h2v15h-2zM14 0h2v15h-2zM0 3h4v3H0zM6.5 9h4v3h-4zM13 4h4v3h-4z" />
            </svg>
          </button>
        </nav>

        {shown.length === 0 ? (
          <p className="empty">{products.length === 0 ? "NEW PIECES COMING SOON" : "NOTHING MATCHES THESE FILTERS"}</p>
        ) : (
          <div key={active} className="grid-products" style={{ "--cols": s.columns, "--gap": `${s.grid_gap}px` } as React.CSSProperties}>
            {shown.map((p, i) => {
              const blank = s.open_new_tab || p.open_new_tab;
              return (
                <a key={p.id} className="card" href={preview ? undefined : p.url} style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}
                  target={blank ? "_blank" : undefined} rel="noopener nofollow" title={p.description ?? undefined}>
                  <figure><img src={p.image_url} alt={[p.brand, p.name].filter(Boolean).join(" ")} loading={i < 5 ? "eager" : "lazy"} decoding="async" /></figure>
                  <h3>{p.name}</h3>
                  <p>{money(p.price, s.currency)}</p>
                </a>
              );
            })}
          </div>
        )}
      </div>

      {open && (
        <>
          <div className="veil" onClick={() => setOpen(false)} />
          <aside className="drawer" role="dialog" aria-label="Filters">
            <div style={{ display: "flex", justifyContent: "space-between", letterSpacing: ".16em" }}>
              <b>FILTER</b><button onClick={() => setOpen(false)}>CLOSE ✕</button>
            </div>
            <label htmlFor="f-cat">CATEGORY</label>
            <select id="f-cat" value={active} onChange={(e) => setCat(e.target.value)}>
              <option value="">All</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label htmlFor="f-brand">BRAND</label>
            <select id="f-brand" value={brand} onChange={(e) => setF({ ...f, brand: e.target.value })}>
              <option value="">All brands</option>
              {brands.map((b) => <option key={b}>{b}</option>)}
            </select>
            <label htmlFor="f-min">MIN PRICE</label>
            <input id="f-min" type="number" min="0" inputMode="decimal" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} />
            <label htmlFor="f-max">MAX PRICE</label>
            <input id="f-max" type="number" min="0" inputMode="decimal" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} />
            <label htmlFor="f-sort">SORT BY</label>
            <select id="f-sort" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as Sort | "" })}>
              <option value="">Featured</option>
              <option value="newest">Newest arrivals</option>
              <option value="low">Lowest price</option>
              <option value="high">Highest price</option>
            </select>
            <button className="solid" style={{ marginTop: 30 }} onClick={() => setOpen(false)}>SHOW {shown.length} ITEMS</button>
            <button className="solid ghost" onClick={reset}>RESET FILTERS</button>
          </aside>
        </>
      )}
    </div>
  );
}
