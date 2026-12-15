export type ShareableProfile = {
  name?: unknown;
  phone_number?: unknown;
  attributes?: Record<string, unknown> | null;
  source_attributes?: Record<string, unknown> | null;
  specific_details?: Record<string, unknown> | null;
};

export type ProfileImageFormat = "png" | "jpeg";
type CallerRole = PeopleCallerBucket | null | undefined;
type CardField = { label: string; value: string };
type CardSection = { title?: string; fields: CardField[] };

const WIDTH = 960;
const PADDING = 60;
const FONT = '"Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", Mangal, Arial, sans-serif';
const PHONE = /(?:\+?[\p{Nd}][\p{Nd}\s().-]{8,}[\p{Nd}])/gu;

function record(value: unknown): Record<string, unknown> {
  if (typeof value === "string" && value.trimStart().startsWith("{")) {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function textValue(value: unknown): string {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value !== "string") return "";
  const text = value.trim();
  return text.startsWith("{") || text.startsWith("[") ? "" : text;
}

export function profileImageData(profile: ShareableProfile, role: CallerRole) {
  const sources = [record(profile.attributes), record(profile.source_attributes), record(profile.specific_details)];
  const phone = textValue(profile.phone_number).replace(/\D/g, "");
  const safeText = (value: unknown): string => {
    const text = Array.isArray(value) ? value.map(textValue).filter(Boolean).join(", ") : textValue(value);
    const redacted = text.replace(PHONE, (match) => {
      const digits = match.match(/\p{Nd}/gu)?.length ?? 0;
      return digits >= 10 ? "" : match;
    });
    return (phone.length >= 7 ? redacted.replaceAll(phone, "") : redacted).replace(/\s+/g, " ").trim();
  };
  const find = (keys: string[]) => {
    for (const source of sources) {
      for (const key of keys) {
        const value = safeText(source[key]);
        if (value) return value;
      }
    }
    return "";
  };
  const combine = (...values: unknown[]) => Array.from(new Set(values.map(safeText).filter(Boolean))).join(", ");
  const demand = sources.map((source) => record(source.employer_demand)).find((value) => Object.keys(value).length) ?? {};
  const openings = Array.isArray(demand.openings) ? demand.openings.map(record) : [];
  const hiring = role === "employer" || role === "ustad" || (role == null && openings.length > 0);
  const status = hiring ? "Hiring profile" : "Work profile";
  const sections: CardSection[] = hiring ? openings.map((opening, index) => ({
    title: openings.length > 1 ? `Opening ${index + 1}` : undefined,
    fields: [
      { label: "Work needed", value: safeText(opening.role) || (openings.length === 1 ? find(["work_needed", "role", "work_type"]) : "") },
      { label: "Location", value: combine(opening.area, opening.city) || (openings.length === 1 ? find(["city", "location", "base_location"]) : "") },
      { label: "From when", value: safeText(opening.start_date_or_urgency) || (openings.length === 1 ? find(["start_date_or_urgency", "available_from"]) : "") },
    ],
  })) : [];

  if (!sections.some(({ fields }) => fields.some(({ value }) => value))) {
    sections.splice(0, sections.length, { fields: [
      { label: hiring ? "Work needed" : "Work wanted", value: find(hiring ? ["work_needed", "role", "work_type", "work_types"] : ["work_wanted", "work_type", "work_types", "sector", "factory_role"]) },
      ...(!hiring ? [{ label: "Skills", value: find(["skills", "skills_list"]) }] : []),
      { label: "Location", value: find(hiring ? ["city", "area", "location", "base_location", "primary_location"] : ["work_location", "city", "location", "home_village", "home_village_district", "base_location", "primary_location"]) },
      { label: "From when", value: find(["availability_date", "available_from", "availability", "start_date_or_urgency"]) },
    ] });
  }

  return {
    title: status,
    name: safeText(profile.name) || (hiring ? safeText(record(demand.employer).name) : "") || "Name not recorded",
    sections: sections.map(({ title, fields }) => ({ title, fields: fields.filter(({ value }) => value) }))
      .filter(({ fields }) => fields.length > 0),
  };
}

function wrapText(ctx: CanvasRenderingContext2D, value: string, width: number, limit: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  lines.push(line);
  return lines.length <= limit ? lines : [...lines.slice(0, limit - 1), `${lines[limit - 1]}…`];
}

export async function createProfileImage(profile: ShareableProfile, role: CallerRole, format: ProfileImageFormat) {
  const data = profileImageData(profile, role);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image preview is unavailable in this browser.");
  await document.fonts.ready;

  ctx.font = `700 54px ${FONT}`;
  const nameLines = wrapText(ctx, data.name, WIDTH - 2 * PADDING, 2);
  const headerHeight = 134 + nameLines.length * 72;
  const bodySections: CardSection[] = data.sections.length ? data.sections : [{ fields: [{ label: "Work details", value: "No work details recorded" }] }];
  ctx.font = `500 38px ${FONT}`;
  const sections = bodySections.map((section) => ({ ...section, fields: section.fields.map((field) => ({
    ...field, lines: wrapText(ctx, field.value, WIDTH - 2 * PADDING, 4),
  })) }));
  canvas.height = headerHeight + 2 * PADDING + sections.reduce((total, section) => total
    + (section.title ? 48 : 0) + section.fields.reduce((sum, field) => sum + 45 + 52 * field.lines.length, 0), 0);

  ctx.fillStyle = "#f7faf8";
  ctx.fillRect(0, 0, WIDTH, canvas.height);
  ctx.fillStyle = "#123c36";
  ctx.fillRect(0, 0, WIDTH, headerHeight);
  ctx.textBaseline = "top";
  ctx.font = `600 30px ${FONT}`;
  ctx.fillStyle = "#b6dfd1";
  ctx.fillText(data.title, PADDING, 55);
  ctx.font = `700 54px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  nameLines.forEach((line, index) => ctx.fillText(line, PADDING, 100 + index * 72, WIDTH - 2 * PADDING));

  let top = headerHeight + PADDING;
  for (const section of sections) {
    if (section.title) {
      ctx.font = `700 30px ${FONT}`;
      ctx.fillStyle = "#15594b";
      ctx.fillText(section.title, PADDING, top);
      top += 48;
    }
    for (const field of section.fields) {
      ctx.font = `600 26px ${FONT}`;
      ctx.fillStyle = "#42605a";
      ctx.fillText(field.label, PADDING, top);
      top += 36;
      ctx.font = `500 38px ${FONT}`;
      ctx.fillStyle = "#182e29";
      for (const line of field.lines) {
        ctx.fillText(line, PADDING, top, WIDTH - 2 * PADDING);
        top += 52;
      }
      top += 9;
    }
  }

  const mime = `image/${format}`;
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value && value.type === mime ? resolve(value) : reject(new Error("Could not create the profile image.")), mime, 0.88);
  });
  if (blob.size > 5_000_000) throw new Error("The image exceeds WhatsApp’s 5 MB limit. Try JPG or a shorter profile.");
  return { blob, width: WIDTH, height: canvas.height };
}
import type { PeopleCallerBucket } from "@/lib/inbound";

