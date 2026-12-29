"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { configured } from "@/lib/env";
import Setup from "@/components/Setup";

export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!configured) return <Setup />;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true); setError("");
    const db = supabase();
    const { error } = await db.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
    if (error) { setError(error.message); setBusy(false); return; }
    if ((await db.rpc("is_admin")).data !== true) {
      await db.auth.signOut();
      setError("This account is not an admin."); setBusy(false); return;
    }
    window.location.assign("/admin");
  }

  return (
    <div className="admin grid place-items-center p-4">
      <form onSubmit={submit} className="panel w-full max-w-sm">
        <h1 className="mb-6 text-center font-mono text-xs tracking-[.3em]">ADMIN ACCESS</h1>
        <label className="field"><span>Email</span><input className="input" name="email" type="email" autoComplete="username" required /></label>
        <label className="field"><span>Password</span><input className="input" name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="mb-3 text-red-400">{error}</p>}
        <button className="btn primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
