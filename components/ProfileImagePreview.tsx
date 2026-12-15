"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { createProfileImage, type ProfileImageFormat, type ShareableProfile } from "@/lib/profileImage";
import type { PeopleCallerBucket } from "@/lib/inbound";

type Role = PeopleCallerBucket | null | undefined;
type PreviewSource = { profile: ShareableProfile; role: Role; format: ProfileImageFormat };

export default function ProfileImagePreview({ profile, role, recipients, onClose }: {
  profile: ShareableProfile;
  role: Role;
  recipients?: { id: string; label: string }[];
  onClose: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<ProfileImageFormat>("png");
  const [image, setImage] = useState<(PreviewSource & { url: string; width: number; height: number }) | null>(null);
  const [failure, setFailure] = useState<(PreviewSource & { message: string }) | null>(null);

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => { modal?.close(); };
  }, []);

  useEffect(() => {
    let active = true;
    let url: string | undefined;
    createProfileImage(profile, role, format).then(({ blob, width, height }) => {
      if (active) {
        url = URL.createObjectURL(blob);
        setImage({ url, width, height, profile, role, format });
        setFailure(null);
      }
    }).catch((error: unknown) => {
      if (active) setFailure({ profile, role, format, message: error instanceof Error ? error.message : "Could not prepare the image." });
    });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [profile, role, format]);

  const ready = image?.format === format && image.profile === profile && image.role === role ? image : null;
  const error = failure?.format === format && failure.profile === profile && failure.role === role ? failure.message : "";

  return <dialog ref={dialog} aria-labelledby={`${id}-title`} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-xl bg-white p-0 text-stone-900 shadow-xl backdrop:bg-black/40"
    onCancel={(event) => { event.preventDefault(); onClose(); }} onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-3 sm:px-5">
      <h3 id={`${id}-title`} className="text-base font-semibold">{recipients ? "Review profile and recipients" : "Profile image"}</h3>
      <button type="button" className="btn btn-ghost min-h-11" onClick={onClose} autoFocus>Close</button>
    </header>
    {recipients && <div className="border-b border-stone-200 px-4 py-3 sm:px-5">
      <p className="text-sm font-semibold">{recipients.length} {recipients.length === 1 ? "recipient" : "recipients"}</p>
      <ul className="mt-2 flex max-h-32 flex-wrap gap-2 overflow-y-auto" aria-label="Selected recipients">
        {recipients.map(({ id, label }) => <li key={id} className="chip bg-teal-50 text-teal-900">{label}</li>)}
      </ul>
    </div>}
    <div className="min-h-32 bg-stone-50 p-4 sm:p-5">
      {ready && <Image src={ready.url} width={ready.width} height={ready.height} unoptimized alt="Preview of the shareable profile" className="mx-auto h-auto w-full max-w-lg rounded-lg border border-stone-200" />}
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      {!ready && !error && <p className="py-6 text-center text-sm muted" role="status">Preparing image…</p>}
    </div>
    <footer className="sticky bottom-0 flex flex-wrap items-end justify-between gap-3 border-t border-stone-200 bg-white px-4 py-3 sm:px-5">
      <label className="text-xs muted">Image format
        <select className="field mt-1 block min-h-11" value={format} onChange={(event) => {
          setImage(null);
          setFailure(null);
          setFormat(event.target.value === "jpeg" ? "jpeg" : "png");
        }}>
          <option value="png">PNG</option>
          <option value="jpeg">JPG</option>
        </select>
      </label>
      {ready && <a className="btn btn-primary inline-flex min-h-11 items-center" href={ready.url} download={`profile-image.${format === "jpeg" ? "jpg" : "png"}`}>Download {format === "jpeg" ? "JPG" : "PNG"}</a>}
      {recipients && <p className="w-full text-xs muted">WhatsApp delivery setup pending</p>}
    </footer>
  </dialog>;
}
