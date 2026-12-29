import { NextResponse, type NextRequest } from "next/server";
import { parseProduct, safeFetch } from "@/lib/scrape";
import { serverClient } from "@/lib/server";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isAdmin = async () => (await (await serverClient()).rpc("is_admin")).data === true;

/** Reads the product details from a page. Admins only. */
export async function POST(request: NextRequest) {
  if (!(await isAdmin())) return fail("Sign in again.", 401);
  try {
    const { url } = await request.json();
    const page = await safeFetch(String(url), 4_000_000);
    return NextResponse.json(parseProduct(page.body.toString("utf8"), page.url));
  } catch (e) {
    return fail((e as Error).message);
  }
}

/** Passes the product photo through so the browser can resize and upload it. Admins only. */
export async function GET(request: NextRequest) {
  if (!(await isAdmin())) return fail("Sign in again.", 401);
  try {
    const image = await safeFetch(request.nextUrl.searchParams.get("image") ?? "", 5_500_000);
    if (!["image/png", "image/jpeg", "image/webp"].includes(image.type)) return fail("The photo is not a PNG, JPG or WEBP.");
    return new NextResponse(new Uint8Array(image.body), { headers: { "content-type": image.type, "cache-control": "no-store" } });
  } catch (e) {
    return fail((e as Error).message);
  }
}
