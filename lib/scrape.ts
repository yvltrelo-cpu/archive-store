import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

export type Details = { name?: string; price?: number; currency?: string; brand?: string; description?: string; image?: string };

// The server must never be talked into fetching private or internal addresses.
const blocked = new BlockList();
for (const [a, p] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(a, p, "ipv4");

export function isPublicAddress(address: string) {
  if (isIP(address) === 4) return !blocked.check(address, "ipv4");
  // IPv6: global unicast only, without tunnel ranges that can wrap private IPv4.
  return isIP(address) === 6 && /^[23]/.test(address) && !/^(2001:0{0,4}:|2002:)/i.test(address);
}

export async function safeFetch(link: string, maxBytes: number) {
  let url = new URL(link);
  for (let hop = 0; hop < 5; hop++) {
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only web links work.");
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const found = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!found.length || !found.every((f) => isPublicAddress(f.address))) throw new Error("That address is not allowed.");
    const res = await fetch(url, {
      redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; ProductImport/1.0)", "accept-language": "en-US,en" },
    });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url); continue; }
    if (!res.ok || !res.body) throw new Error(`The site refused the request (${res.status}).`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maxBytes) throw new Error("That file is too large.");
      chunks.push(chunk);
    }
    return { body: Buffer.concat(chunks), type: (res.headers.get("content-type") ?? "").split(";")[0].trim(), url: url.href };
  }
  throw new Error("Too many redirects.");
}

const decode = (s: string) => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (all, e: string) => {
  if (e[0] !== "#") return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " } as Record<string, string>)[e.toLowerCase()];
  const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : all;
});
const clean = (v: unknown) => typeof v === "string" ? decode(v.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim() || undefined : undefined;
const first = (v: any): any => Array.isArray(v) ? v[0] : v;

function findProduct(node: any): any {
  if (!node || typeof node !== "object") return;
  if ([node["@type"]].flat().some((t) => t === "Product" || t === "ProductGroup")) return node;
  for (const child of Object.values(node)) { const hit = findProduct(child); if (hit) return hit; }
}

export function parseProduct(html: string, pageUrl: string): Details {
  let product: any;
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { product = findProduct(JSON.parse(m[1])); } catch { /* broken block */ }
    if (product) break;
  }
  const meta: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\s(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attr: Record<string, string> = {};
    for (const a of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attr[a[1].toLowerCase()] = a[2] ?? a[3];
    const key = (attr.property ?? attr.name ?? attr.itemprop)?.toLowerCase();
    if (key && attr.content && !(key in meta)) meta[key] = attr.content;
  }
  const offer = first(product?.offers ?? first(product?.hasVariant)?.offers);
  const rawPrice = offer?.price ?? offer?.lowPrice ?? first(offer?.priceSpecification)?.price
    ?? meta["product:price:amount"] ?? meta["og:price:amount"] ?? meta.price;
  const price = Number(String(rawPrice ?? "").replace(/,(?=\d{3}\b)/g, ""));
  let image = first(product?.image ?? first(product?.hasVariant)?.image);
  image = (typeof image === "object" ? image?.url ?? image?.contentUrl : image) ?? meta["og:image"] ?? meta["twitter:image"];
  let absolute: string | undefined;
  try { if (image) absolute = new URL(decode(image), pageUrl).href; } catch { /* unusable */ }
  const brand = first(product?.brand);
  return {
    name: clean(product?.name) ?? clean(meta["og:title"]) ?? clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]),
    price: price > 0 ? price : undefined,
    currency: clean(offer?.priceCurrency ?? meta["product:price:currency"] ?? meta["og:price:currency"])?.toUpperCase(),
    brand: clean(typeof brand === "object" ? brand?.name : brand),
    description: clean(product?.description ?? meta["og:description"] ?? meta.description)?.slice(0, 1000),
    image: absolute,
  };
}
