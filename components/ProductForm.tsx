"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { removeImage, uploadImage } from "@/lib/images";
import type { Category, Product } from "@/lib/types";

export default function ProductForm({ product, categories, currency, onClose, onSaved }: {
  product: Product | null; categories: Category[]; currency: string;
  onClose: () => void; onSaved: (name: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState(product?.image_url ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filling, setFilling] = useState(false);
  const [note, setNote] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  async function autofill() {
    const field = (k: string) => formRef.current!.elements.namedItem(k) as HTMLInputElement;
    const url = field("url").value.trim();
    if (!url) return setNote("Paste a product link first.");
    setFilling(true); setNote("Reading the page…"); setError("");
    try {
      const { data: auth } = await supabase().auth.getSession();
      const headers = { authorization: `Bearer ${auth.session?.access_token ?? ""}` };
      const res = await fetch("/api/import", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ url }) });
      const d = await res.json().catch(() => ({ error: "Auto-fill failed." }));
      if (!res.ok) throw new Error(d.error);
      const got: string[] = [], notes: string[] = [];
      // Only fill empty boxes, so nothing you typed gets replaced.
      const fill = (key: string, value: unknown) => {
        if (value && !field(key).value) { field(key).value = String(value); got.push(key); }
      };
      fill("name", d.name); fill("brand", d.brand); fill("description", d.description);
      if (d.currency && d.currency !== currency) notes.push(`Price is listed as ${d.price ?? "?"} ${d.currency}; enter it in ${currency}.`);
      else fill("price", d.price);
      if (d.image && !preview) {
        const img = await fetch(`/api/import?image=${encodeURIComponent(d.image)}`, { headers });
        if (img.ok) {
          const blob = await img.blob();
          setFile(new File([blob], "imported", { type: blob.type }));
          got.push("photo");
        } else notes.push("Could not get the photo; upload it yourself.");
      }
      setNote([got.length ? `Filled: ${got.join(", ")}. Check them before saving.` : "Nothing new found on that page.", ...notes].join(" "));
    } catch (e) {
      setNote(`${(e as Error).message} Fill in the details yourself.`);
    }
    setFilling(false);
  }

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (k: string) => String(form.get(k) ?? "").trim();
    setError("");

    let url: URL;
    try { url = new URL(text("url")); } catch { return setError("Enter a full product link, starting with https://"); }
    if (!["http:", "https:"].includes(url.protocol)) return setError("The link must start with http:// or https://");
    if (!file && !product) return setError("Choose a product image.");
    if (!text("name")) return setError("Enter a product name.");

    setBusy(true);
    let uploaded: { path: string; url: string } | null = null;
    try {
      if (file) uploaded = await uploadImage(file, "products");
      const row = {
        name: text("name"), price: Number(text("price")), category_id: text("category") || null,
        description: text("description") || null, brand: text("brand") || null,
        tags: text("tags").split(",").map((t) => t.trim()).filter(Boolean),
        url: text("url"), // stored exactly as pasted
        featured: form.has("featured"), open_new_tab: form.has("newtab"),
        ...(uploaded && { image_url: uploaded.url, image_path: uploaded.path }),
      };
      const table = supabase().from("products");
      const { error } = product
        ? await table.update(row).eq("id", product.id).select("id").single()
        : await table.insert(row).select("id").single();
      if (error) throw new Error(error.message);
      if (uploaded && product) await removeImage(product.image_path);
      onSaved(row.name);
    } catch (err) {
      if (uploaded) await removeImage(uploaded.path); // no orphaned uploads
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal">
      <form ref={formRef} onSubmit={save} className="panel" role="dialog" aria-label={product ? "Edit product" : "Add product"}>
        <h2 className="mb-5 font-mono text-xs tracking-[.25em]">{product ? "EDIT PRODUCT" : "ADD PRODUCT"}</h2>
        <label className="field"><span>Product link</span><input className="input" name="url" type="url" placeholder="https://…" defaultValue={product?.url} required /></label>
        <div className="mb-4">
          <button type="button" className="btn" onClick={autofill} disabled={filling || busy}>{filling ? "Reading…" : "Auto-fill from link"}</button>
          {note && <p role="status" className="mt-2 text-neutral-400">{note}</p>}
        </div>
        <div className="mb-4 flex items-center gap-4">
          <div className="h-32 w-24 overflow-hidden rounded bg-neutral-900">{preview && <img src={preview} alt="Preview" className="h-full w-full object-cover" />}</div>
          <label className="btn">{preview ? "Replace image" : "Upload image"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        <label className="field"><span>Name</span><input className="input" name="name" defaultValue={product?.name} required /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field"><span>Price ({currency})</span><input className="input" name="price" type="number" step="0.01" min="0" defaultValue={product?.price} required /></label>
          <label className="field"><span>Category</span>
            <select className="input" name="category" defaultValue={product?.category_id ?? ""} required={!product}>
              <option value="">{product ? "Uncategorised" : "Choose…"}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span>Brand (optional)</span><input className="input" name="brand" defaultValue={product?.brand ?? ""} /></label>
        <label className="field"><span>Tags (optional, comma separated)</span><input className="input" name="tags" defaultValue={product?.tags.join(", ")} /></label>
        <label className="field"><span>Description (optional)</span><textarea className="input" name="description" rows={3} defaultValue={product?.description ?? ""} /></label>
        <label className="mb-2 flex gap-2"><input type="checkbox" name="featured" defaultChecked={product?.featured} /> Featured on homepage</label>
        <label className="mb-4 flex gap-2"><input type="checkbox" name="newtab" defaultChecked={product?.open_new_tab} /> Open link in a new tab</label>
        {error && <p role="alert" className="mb-3 text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn primary" disabled={busy || filling}>{busy ? "Saving…" : "Save product"}</button>
        </div>
      </form>
    </div>
  );
}
