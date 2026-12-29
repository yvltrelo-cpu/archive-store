// Only runs for addresses that are not static files: the auto-fill endpoint.
import { parseProduct, safeFetch } from "../lib/scrape";

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; ASSETS: { fetch(r: Request): Promise<Response> } };

const fail = (error: string, status = 400) => Response.json({ error }, { status });

async function isAdmin(request: Request, env: Env) {
  const authorization = request.headers.get("authorization");
  if (!authorization) return false;
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: "POST", body: "{}",
    headers: { apikey: env.SUPABASE_KEY, authorization, "content-type": "application/json" },
  });
  return res.ok && (await res.json()) === true;
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/import") return env.ASSETS.fetch(request);
    try {
      if (!(await isAdmin(request, env))) return fail("Sign in again.", 401);
      if (request.method === "POST") {
        const { url: link } = (await request.json()) as { url: string };
        const page = await safeFetch(String(link), 2_000_000);
        return Response.json(parseProduct(new TextDecoder().decode(page.body), page.url));
      }
      const image = await safeFetch(url.searchParams.get("image") ?? "", 5_500_000);
      if (!["image/png", "image/jpeg", "image/webp"].includes(image.type)) return fail("The photo is not a PNG, JPG or WEBP.");
      return new Response(image.body, { headers: { "content-type": image.type, "cache-control": "no-store" } });
    } catch (e) {
      return fail((e as Error).message);
    }
  },
};
