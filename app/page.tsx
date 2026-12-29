import Live from "@/components/Live";
import Setup from "@/components/Setup";
import { loadSite } from "@/lib/data";
import { configured } from "@/lib/env";
import { serverClient } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!configured) return <Setup />;
  const initial = await loadSite(await serverClient()).catch(() => null);
  return <Live initial={initial} />;
}
