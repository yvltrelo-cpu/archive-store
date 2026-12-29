import { redirect } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import Setup from "@/components/Setup";
import { configured } from "@/lib/env";
import { serverClient } from "@/lib/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false } };

export default async function Admin() {
  if (!configured) return <Setup />;
  const db = await serverClient();
  if ((await db.rpc("is_admin")).data !== true) redirect("/admin/login");
  return <Dashboard />;
}
