"use client";
import { useEffect, useState } from "react";
import Dashboard from "@/components/Dashboard";
import Setup from "@/components/Setup";
import { configured } from "@/lib/env";
import { supabase } from "@/lib/supabase";

// Sends non-admins to the login page. The database rules are what actually protect the data.
export default function Admin() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (!configured) return;
    supabase().rpc("is_admin").then(({ data }) => {
      if (data === true) setAllowed(true);
      else window.location.replace("/admin/login");
    });
  }, []);
  if (!configured) return <Setup />;
  return allowed ? <Dashboard /> : <div className="admin" />;
}
