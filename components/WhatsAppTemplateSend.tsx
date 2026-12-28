"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import type { SharedCard } from "@/components/WorkCards";
import WhatsAppJobCardUpload from "@/components/WhatsAppJobCardUpload";
import { messageJob, missingJobCity, missingJobRole, missingWorkerCity, missingWorkerSkill, missingWage } from "@/lib/matchMessage";
import { publicRole } from "@/lib/publicRole";

type Template = {
  name: string;
  body: string;
  header: string;
  footer: string;
  header_type: "NONE" | "TEXT" | "IMAGE";
  fields: string[];
  buttons: string[];
  callback_button?: boolean;
};

const employerTemplateName = "employer_profile_matches_hi";
const workerTemplateName = "worker_job_match";
const enquiryTemplate = "job_enquiry_status_update";
const employerFieldLabels = [
  "रोज़गार प्रदाता का नाम", "काम", "कितने कामगार चाहिए", "काम की जगह", "कितने कामगार मिले",
];
const workerFieldLabels = [
  "कामगार का नाम", "जहाँ काम ढूँढ रहे हैं", "किस तरह का काम ढूँढ रहे हैं", "काम", "काम की जगह", "मज़दूरी", "रोज़गार प्रदाता",
];
const templateChoices = [
  { name: employerTemplateName, label: "Employer", description: "Share worker profiles" },
  { name: workerTemplateName, label: "Worker", description: "Share a job match" },
  { name: enquiryTemplate, label: "Worker enquiry", description: "Company requested a call" },
];

function getFieldLabels(template: Template) {
  if (template.name === workerTemplateName) return workerFieldLabels;
  if (template.name === employerTemplateName) {
    if (template.fields.length === 6 && /आईडी\s*\{\{\s*2\s*\}\}/.test(template.body)) {
      return [employerFieldLabels[0], "अनुरोध की आईडी", ...employerFieldLabels.slice(1)];
    }
    if (template.fields.length === employerFieldLabels.length) return employerFieldLabels;
  }
  return [];
}

export default function WhatsAppTemplateSend({ profileId, profileName, onClose, match }: {
  profileId: string;
  profileName: string;
  onClose: () => void;
  match?: {
    openingKey?: string;
    sourceCard?: SharedCard | null; phone: string; recipientId: string; recipientLabel: string; role: "employer" | "employee";
    fields: string[]; onQueued: (advance: boolean) => void; remaining: number;
  };
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const callbackRequestId = useRef<string | null>(null);
  const [number, setNumber] = useState(match?.phone ?? "");
  const [templateName, setTemplateName] = useState("");
  const [template, setTemplate] = useState<Template | null>(null);
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [optedIn, setOptedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [sending, setSending] = useState(false);
  const [messageId, setMessageId] = useState("");
  const [sendUncertain, setSendUncertain] = useState(false);
  const [jobCardId, setJobCardId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => { modal?.close(); };
  }, []);

  const loadTemplate = async (name: string) => {
    setJobCardId(null);
    setTemplateName(name);
    setOptedIn(false);
    setTemplateError("");
    setError("");
    setTemplate(null);
    setVariables({});
    setLoading(true);
    try {
      const response = await fetch(`/api/whatsapp-template?name=${encodeURIComponent(name)}`, { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.template) throw new Error(data?.error || `Could not load the approved template (HTTP ${response.status}).`);
      const card = match?.sourceCard;
      if (name === enquiryTemplate && (data.template.header_type !== "IMAGE" || data.template.fields?.length !== 0 || !data.template.callback_button)) {
        throw new Error("Check the job enquiry image template and Call button.");
      }
      if (card && data.template.header_type !== "IMAGE") throw new Error("This template cannot include the selected profile card.");
      if (card) setJobCardId(card.id);
      setTemplate(data.template);
      const initial: Record<string, string> = {};
      if (match && name !== enquiryTemplate) {
        const defaults = [...match.fields];
        const facts = card?.facts;
        if (facts?.role === "employer" && name === workerTemplateName) {
          defaults.splice(3,3,...messageJob(facts));
        }
        if (name === employerTemplateName && data.template.fields.length === 6) defaults.splice(1, 0, "");
        if (defaults.length === data.template.fields.length) {
          defaults.forEach((value, i) => { initial[String(i + 1)] = value; });
        }
      }
      if (name === workerTemplateName) {
        initial["1"] = publicRole.employee;
        initial["2"] ||= missingWorkerCity;
        initial["3"] ||= missingWorkerSkill;
        initial["4"] ||= missingJobRole;
        initial["5"] ||= missingJobCity;
        initial["6"] ||= missingWage;
        initial["7"] = publicRole.employer;
      } else if (name === employerTemplateName) {
        initial["1"] = publicRole.employer;
        initial[data.template.fields.length === 6 ? "3" : "2"] ||= missingJobRole;
        initial[data.template.fields.length === 6 ? "5" : "4"] ||= missingJobCity;
      }
      setVariables(initial);
      if (data.template.header_type !== "IMAGE") setJobCardId(null);
    } catch (err) {
      setTemplateError(err instanceof Error ? err.message : "Could not load the approved template.");
    } finally {
      setLoading(false);
    }
  };

  const initialTemplate = useRef(match ? (match.role === "employee" ? workerTemplateName : employerTemplateName) : "");
  useEffect(() => {
    if (initialTemplate.current) {
      const name = initialTemplate.current;
      initialTemplate.current = "";
      void loadTemplate(name);
    }
    // Each reviewed pair mounts a fresh dialog. Never reset edits on re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!template || !optedIn || locked) return;
    if (template.header_type === "IMAGE" && !jobCardId) {
      setError("Upload or select a saved job card before sending.");
      return;
    }
    setError("");
    setSending(true);
    const uncertain = "The send could not be confirmed. Check the WhatsApp Stack inbox before sending again.";
    try {
      const callback = template.callback_button ? {
        other_profile_id: match?.recipientId,
        recipient_role: template.name === employerTemplateName ? "employer" : "worker",
        request_id: callbackRequestId.current ??= crypto.randomUUID(),
      } : undefined;
      const response = await fetch("/api/whatsapp-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile_id: profileId,
          recipient_profile_id: match?.recipientId,
          phone: number.trim(),
          template_name: template.name,
          job_card_id: template.header_type === "IMAGE" ? jobCardId : undefined,
          variables,
          recipient_opted_in: optedIn,
          callback,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.status !== "queued" || typeof data.message_id !== "string") {
        if (data?.uncertain === true || response.ok || (typeof data?.uncertain !== "boolean" && response.status >= 500)) {
          setSendUncertain(true);
        } else {
          callbackRequestId.current = null;
        }
        setError(typeof data?.error === "string" ? data.error : uncertain);
        return;
      }
      setMessageId(data.message_id);
    } catch {
      setSendUncertain(true);
      setError(uncertain);
    } finally {
      setSending(false);
    }
  };

  const locked = sending || Boolean(messageId) || sendUncertain;
  const closeReview = () => {
    if (sending) return;
    if (messageId && match) match.onQueued(false);
    else onClose();
  };
  const fieldLabels = template ? getFieldLabels(template) : [];
  const previewText = template?.body.replace(/\{\{\s*(\d+)\s*\}\}/g, (placeholder, field: string) => (
    variables[field]?.trim() || (fieldLabels[Number(field) - 1] ? `[${fieldLabels[Number(field) - 1]}]` : placeholder)
  ));
  const messagePreview = template && <div className="space-y-2 px-4 py-3">
    {template.header && <p className="text-sm font-semibold">{template.header}</p>}
    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{previewText}</p>
    {template.footer && <p className="text-xs text-stone-600">{template.footer}</p>}
    {template.buttons.map((button, index) => <p key={index} className="border-t border-stone-100 pt-2 text-sm font-medium text-teal-800">{button}</p>)}
  </div>;

  return <dialog ref={dialog} aria-labelledby={titleId}
    className="fixed inset-0 m-auto max-h-[94dvh] w-[calc(100%-1.5rem)] max-w-4xl overflow-hidden rounded-2xl bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-stone-950/50"
    onCancel={(event) => { event.preventDefault(); closeReview(); }}
    onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
    <form className="flex max-h-[94dvh] flex-col" onSubmit={send}>
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-200 px-5 py-4 sm:px-7">
        <div className="min-w-0">
          <h3 id={titleId} className="text-xl font-semibold sm:text-2xl">Send on WhatsApp</h3>
          {match ? <div className="mt-1 break-words text-sm">
            <p className="text-teal-900"><strong>To {match.role === "employee" ? "worker" : "employer"}</strong> · {match.recipientLabel}</p>
            <p><strong>{match.role === "employee" ? "Job details from" : "Worker profile for"}</strong> {profileName}</p>
          </div> : <p className="mt-1 truncate text-sm text-stone-600">{profileName}</p>}
        </div>
        <button type="button" className="btn btn-ghost min-h-11" disabled={sending} onClick={closeReview}>Close</button>
      </header>
      <div className="min-h-0 overflow-y-auto">
        {match && !messageId && <p className="bg-teal-50 px-5 py-3 text-sm text-teal-950 sm:px-7">
          Check the recipient and preview the message{template?.header_type === "IMAGE" ? " and attached card" : ""} below.
          {" "}Only {match.recipientLabel} will receive this message.
          {match.remaining > 0 && " You’ll review the remaining messages separately."}
        </p>}
        <div className="grid items-start gap-4 px-5 py-4 sm:px-7 md:grid-cols-[1.25fr_1fr]">
          {match?.role === "employer" ? <div className="text-sm">
            <span className="block text-stone-600">Message type</span>
            <strong className="mt-2 block">Worker profile for an employer</strong>
          </div> : <fieldset className="min-w-0" disabled={locked}>
            <legend className="mb-2 text-sm font-medium">Choose a template</legend>
            <div className="grid grid-cols-2 gap-2">
              {templateChoices.filter(choice => !match || choice.name !== employerTemplateName).map(choice => (
                <button key={choice.name} type="button" aria-pressed={templateName === choice.name} aria-disabled={loading}
                  className="btn btn-ghost flex min-h-16 min-w-0 flex-col justify-center gap-0.5 text-left aria-pressed:border-teal-700 aria-pressed:bg-teal-50 aria-pressed:text-teal-900"
                  onClick={() => { if (!loading && templateName !== choice.name) void loadTemplate(choice.name); }}>
                  <span className="font-semibold">{choice.label}</span>
                  <span className="text-xs text-stone-600">{choice.description}</span>
                </button>
              ))}
            </div>
          </fieldset>}
          <label className="block min-w-0 text-sm font-medium">Recipient WhatsApp number
            <input type="tel" autoComplete="off" className="field mt-1.5 block min-h-11 w-full" required disabled={locked} readOnly={!!match}
              placeholder="+91 98765 43210" value={number} maxLength={40} onChange={(event) => {
                setNumber(event.target.value);
                setOptedIn(false);
              }} />
          </label>
        </div>
        {loading && <p role="status" className="px-5 pb-4 text-sm text-stone-600 sm:px-7">Loading template…</p>}
        {templateError && <div className="flex flex-wrap items-center gap-2 px-5 pb-4 sm:px-7">
          <p role="alert" className="text-sm text-rose-700">{templateError}</p>
          <button className="btn btn-ghost min-h-10" type="button" disabled={locked || loading}
            onClick={() => { void loadTemplate(templateName); }}>Try again</button>
        </div>}
        <div className={template ? "grid border-t border-stone-200 md:grid-cols-[1.25fr_1fr]" : "hidden"}>
          <div className="min-w-0 px-5 py-4 sm:px-7">
            {template && template.fields.length > 0 && <fieldset disabled={locked} className="grid min-w-0 gap-x-3 gap-y-3 sm:grid-cols-2">
              <legend className="mb-3 text-sm font-semibold">Message details</legend>
              {template.fields.map((field) => <label key={field} className="block text-sm font-medium" lang={fieldLabels[Number(field) - 1] ? "hi" : undefined}>
                {fieldLabels[Number(field) - 1] ?? `Template field {{${field}}}`}
                <input className="field mt-1.5 block min-h-11 w-full" required maxLength={1024}
                  value={variables[field] ?? ""} onChange={(event) => setVariables((previous) => ({ ...previous, [field]: event.target.value }))} />
              </label>)}
            </fieldset>}
          </div>
          <div className="min-w-0 border-t border-stone-200 bg-stone-50 px-5 py-4 sm:px-7 md:border-t-0 md:border-l">
            {match?.sourceCard ? (
              <section aria-label="Message preview" className="rounded-xl bg-teal-50 p-3">
                <h4 className="mb-2 text-sm font-semibold">Sharing {profileName} with {match.recipientLabel}</h4>
                <Image unoptimized referrerPolicy="no-referrer" src={match.sourceCard.preview} width={1080} height={1350}
                  className="mx-auto h-auto w-full max-w-xs rounded-lg" alt="Attached profile card"/>
                <div className="rounded-xl bg-white shadow-sm">{messagePreview}</div>
              </section>
            ) : templateName && (!template || template.header_type === "IMAGE") ? (
              <WhatsAppJobCardUpload key={templateName} profileId={profileId} openingKey={match?.openingKey} onJobCardSelected={setJobCardId} disabled={locked || !template}
                recipientRole={templateName===employerTemplateName?"employer":"employee"}
                onFacts={f=>{
                  if(f.role!=="employer"||templateName!==workerTemplateName)return;
                  const [work,place,wage]=messageJob(f);
                  setVariables(old=>({...old,"4":work,"5":place,"6":wage}));
                }}
                messagePreview={messagePreview} />
            ) : template && (
              <section aria-label="Message preview">
                <h4 className="mb-3 text-sm font-semibold">Message preview</h4>
                <div className="rounded-xl bg-teal-50 p-3 sm:p-4">
                  <div className="rounded-xl bg-white shadow-sm">{messagePreview}</div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
      {template && <footer className="shrink-0 space-y-3 border-t border-stone-200 bg-white px-5 py-3 sm:px-7">
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          {messageId && <p role="status" className="mr-auto rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-900">
            Message queued for {number.trim()}. Reference {messageId}.
          </p>}
          {template && !messageId && <label className="mr-auto flex items-start gap-2.5 text-sm text-stone-700">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-teal-700" checked={optedIn} disabled={locked}
              onChange={(event) => setOptedIn(event.target.checked)} />
            {match ? match.recipientLabel + " agreed to receive WhatsApp messages." : "Recipient agreed to receive WhatsApp messages."}
            {templateName === enquiryTemplate && " I confirmed the employer requested a call."}
          </label>}
          {messageId ? <button className="btn btn-ghost min-h-11" type="button" onClick={() => match ? match.onQueued(true) : onClose()}>{match?.remaining ? "Review next" : "Done"}</button> : (
            <button className="min-h-11 w-full rounded-lg bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-600 sm:w-auto"
              type="submit" disabled={locked || !template || (template.header_type === "IMAGE" && !jobCardId) || !optedIn || !number.trim()}>
              {sending ? "Sending…" : match ? "Send to •••• " + match.phone.slice(-4) : "Send WhatsApp message"}
            </button>
          )}
        </div>
      </footer>}
    </form>
  </dialog>;
}
