"use client";

import Image from "next/image";
import WorkCards from "@/components/WorkCards";
import type { CardFacts } from "@/lib/workCard";
import { useEffect, useState, type ReactNode } from "react";

const MAX_BYTES = 4_000_000;

type SavedJobCard = { id: string; filename: string; created_at: string };

export default function WhatsAppJobCardUpload({ profileId, openingKey, onJobCardSelected, disabled, messagePreview, recipientRole, onFacts }: {
  openingKey?: string;
  recipientRole: "employee" | "employer";
  onFacts: (f: CardFacts) => void;
  profileId: string;
  onJobCardSelected: (id: string | null) => void;
  disabled: boolean;
  messagePreview: ReactNode;
}) {
  const [card, setCard] = useState<{ file: File; preview: string } | null>(null);
  const [selected, setSelected] = useState<{ id: string; preview?: string } | null>(null);
  const [saved, setSaved] = useState<SavedJobCard[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [loadingCards, setLoadingCards] = useState(true);
  const [openingCard, setOpeningCard] = useState(false);
  const [listError, setListError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const preview = card?.preview;
  const displayedPreview = preview || selected?.preview;
  const busy = uploading || openingCard || disabled;
  const cardsUrl = `/api/whatsapp-job-card?profile=${encodeURIComponent(profileId)}`;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(cardsUrl, { signal: controller.signal }).then(async (response) => {
      const data = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(data?.job_cards)) {
        throw new Error(data?.error || `Could not load saved job cards (HTTP ${response.status}).`);
      }
      setSaved(data.job_cards);
      setNextPage(data.has_more ? 2 : null);
    }).catch((err) => {
      if (!controller.signal.aborted) setListError(err instanceof Error ? err.message : "Could not load saved job cards.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingCards(false);
    });
    return () => controller.abort();
  }, [cardsUrl]);

  const loadMore = async () => {
    if (!nextPage || loadingCards || busy) return;
    setLoadingCards(true);
    setListError("");
    try {
      const response = await fetch(`${cardsUrl}&page=${nextPage}`);
      const data = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(data?.job_cards)) {
        throw new Error(data?.error || `Could not load saved job cards (HTTP ${response.status}).`);
      }
      const cards: SavedJobCard[] = data.job_cards;
      setSaved(previous => [...previous, ...cards.filter(item => !previous.some(existing => existing.id === item.id))]);
      setNextPage(data.has_more ? nextPage + 1 : null);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Could not load saved job cards.");
    } finally {
      setLoadingCards(false);
    }
  };

  const openSavedCard = async (id: string) => {
    if (busy) return;
    setOpeningCard(true);
    setError("");
    setSelected(null);
    setCard(null);
    onJobCardSelected(null);
    try {
      const response = await fetch(`${cardsUrl}&card=${encodeURIComponent(id)}`);
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.image_url !== "string") throw new Error(data?.error || "Could not open this job card.");
      setSelected({ id, preview: data.image_url });
      onJobCardSelected(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this job card.");
    } finally {
      setOpeningCard(false);
    }
  };

  const upload = async () => {
    if (!card || busy || loadingCards) return;
    setUploading(true);
    setError("");
    setSelected(null);
    onJobCardSelected(null);
    try {
      const form = new FormData();
      form.set("profile_id", profileId);
      form.set("image", card.file);
      const response = await fetch("/api/whatsapp-job-card", { method: "POST", body: form });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not upload the job card.");
      const savedCard: SavedJobCard = data?.job_card;
      if (typeof savedCard?.id !== "string") throw new Error("The upload did not return a saved job card.");
      setSaved(previous => [savedCard, ...previous.filter(item => item.id !== savedCard.id)]);
      setSelected({ id: savedCard.id });
      onJobCardSelected(savedCard.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the job card.");
    } finally {
      setUploading(false);
    }
  };

  return <div className="space-y-5">
    <WorkCards key={profileId} profileId={profileId} selectedId={selected?.id} disabled={busy||loadingCards}
      recipientRole={recipientRole} openingKey={openingKey}
      reset={()=>{setSelected(null);onJobCardSelected(null);}}
      onUseCard={(id,preview,facts)=>{
        setError("");setCard(null);setSelected({id,preview});onFacts(facts);onJobCardSelected(id);
      }}/>
    {!openingKey && <details><summary className="cursor-pointer text-sm text-teal-800">Use a manually uploaded card instead</summary>
    <section aria-label="Job card image" className="space-y-3 rounded-xl border border-stone-200 bg-white p-3 sm:p-4">
      <h4 className="text-sm font-semibold">Job card image</h4>
      <label className="flex cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-dashed border-teal-700/35 bg-teal-50/40 px-3 py-2.5 focus-within:ring-2 focus-within:ring-teal-700 hover:bg-teal-50 has-disabled:pointer-events-none has-disabled:opacity-60">
        <span className="text-sm font-semibold text-teal-800">{card && !selected ? "Change image" : "Choose image"}</span>
        <span className="block text-xs text-stone-600">JPG or PNG, up to 4 MB</span>
        <input className="sr-only" type="file" accept="image/jpeg,image/png" disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            setSelected(null);
            onJobCardSelected(null);
            if (!["image/jpeg", "image/png"].includes(file.type) || !file.size || file.size > MAX_BYTES) {
              setCard(null);
              setError("Choose a JPG or PNG up to 4 MB.");
              return;
            }
            setError("");
            setCard({ file, preview: URL.createObjectURL(file) });
          }} />
      </label>
      {card && !selected && <div className="flex flex-wrap items-center gap-2">
        <Image src={card.preview} alt="Image awaiting upload" width={40} height={40} unoptimized
          className="size-10 rounded-md bg-stone-100 object-contain" />
        <span className="min-w-0 flex-1 truncate text-sm text-stone-600">{card.file.name}</span>
        <button type="button" className="btn btn-ghost min-h-11" disabled={busy || loadingCards} onClick={() => { void upload(); }}>
          {uploading ? "Uploading…" : "Upload and use"}
        </button>
      </div>}
      {saved.length > 0 && <div className="space-y-2 border-t border-stone-100 pt-3">
        <p className="text-xs font-semibold text-stone-600">Saved job cards</p>
        <ul className="max-h-32 space-y-1 overflow-y-auto">
          {saved.map(item => <li key={item.id}>
            <button type="button" className="btn btn-ghost flex min-h-10 w-full items-center gap-2 text-left aria-pressed:border-teal-700 aria-pressed:bg-teal-50" disabled={busy}
              aria-pressed={item.id === selected?.id} onClick={() => { void openSavedCard(item.id); }}>
              <span className="truncate">{item.filename}</span>
              <span className="ml-auto shrink-0 text-xs text-stone-600">
                {item.id === selected?.id ? "Selected" : new Date(item.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}
              </span>
            </button>
          </li>)}
        </ul>
        {nextPage && <button type="button" className="btn btn-ghost" disabled={busy || loadingCards} onClick={() => { void loadMore(); }}>
          Load more cards
        </button>}
      </div>}
      {(loadingCards || openingCard) && <p role="status" className="text-sm muted">{openingCard ? "Opening job card…" : "Loading saved cards…"}</p>}
      {listError && <p role="alert" className="text-sm text-rose-700">{listError}</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </section>
    </details>}
    {messagePreview && <section aria-label="Message preview">
      <h4 className="mb-3 text-sm font-semibold">Message preview</h4>
      <div className="rounded-xl bg-teal-50 p-3 sm:p-4">
        <div className="overflow-hidden rounded-xl bg-white shadow-sm">
          {selected && displayedPreview ? (
            <Image src={displayedPreview} alt="Selected job card" width={640} height={480} unoptimized
              referrerPolicy="no-referrer" className="h-auto max-h-80 w-full bg-stone-50 object-contain" />
          ) : (
            <p className="mx-3 mt-3 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-4 text-center text-xs text-stone-600">
              Select or upload a job card to preview it here.
            </p>
          )}
          {messagePreview}
        </div>
      </div>
    </section>}
  </div>;
}
