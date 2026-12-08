"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) { setError(j.error || `Login failed (${r.status})`); setPin(""); setBusy(false); return; }
      router.replace("/"); router.refresh();
    } catch { setError("Could not reach the server"); setBusy(false); }
  }

  return (
    <div className="max-w-sm mx-auto mt-24 panel p-6">
      <h1 className="text-lg font-semibold tracking-tight">sarvam-inbound</h1>
      <p className="text-sm muted mt-1">Enter the 6-digit PIN to open the dashboard.</p>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <input
          autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full border border-stone-300 rounded-md px-3 py-2 text-center text-xl tracking-[0.5em] mono" aria-label="PIN" placeholder="······"
        />
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button type="submit" disabled={busy || pin.length !== 6} className="btn btn-primary w-full justify-center">{busy ? "Checking…" : "Open dashboard"}</button>
      </form>
    </div>
  );
}
