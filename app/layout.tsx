import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/700.css";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "@fontsource/rock-salt/400.css";
import "./globals.css";
import { configured } from "@/lib/env";
import { serverClient } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  if (!configured) return { title: "Setup required" };
  const { data } = await (await serverClient()).from("site_settings").select("site_name").eq("id", 1).maybeSingle();
  return { title: data?.site_name ?? "ARCHIVE" };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
