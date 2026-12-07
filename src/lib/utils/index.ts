import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatDate(date: string | Date, locale = "en"): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(date));
}

export function formatNumber(n: number, locale = "en"): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-US").format(n);
}

export function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function truncate(str: string, len: number): string {
  return str.length <= len ? str : str.slice(0, len).trimEnd() + "…";
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function extractSteamAppId(input: string): string | null {
  // Direct number
  if (/^\d+$/.test(input.trim())) return input.trim();
  // Steam URL patterns
  const match = input.match(/store\.steampowered\.com\/app\/(\d+)/);
  return match ? match[1] : null;
}

/**
 * Normalizes an itch.io game page to https://<creator>.itch.io/<game>, or null.
 * Only *.itch.io game pages are accepted (no custom domains, no other paths).
 */
export function normalizeItchUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase();
    if (!/^[a-z0-9-]+\.itch\.io$/.test(host) || host === "www.itch.io") return null;
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length !== 1 || !/^[A-Za-z0-9_-]+$/.test(segments[0])) return null;
    return `https://${host}/${segments[0]}`;
  } catch {
    return null;
  }
}

export function extractYoutubeId(url: string): string | null {
  const match = url.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export function extractVimeoId(url: string): string | null {
  const match = url.match(/(?:vimeo\.com\/(?:video\/)?)(\d+)/);
  return match ? match[1] : null;
}

/**
 * Turns Steam requirement HTML into plain text lines. Requirements are
 * stored and shown as text, so no markup from a store page is kept.
 */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(li|p|div|ul|ol|h\d)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .split("\n").map((line) => line.trim()).filter(Boolean).join("\n");
}

export function ratingToColor(rating: number): string {
  if (rating >= 8) return "text-green-400";
  if (rating >= 6) return "text-yellow-400";
  if (rating >= 4) return "text-orange-400";
  return "text-red-400";
}

export function ratingLabel(rating: number): string {
  if (rating >= 9) return "Outstanding";
  if (rating >= 8) return "Great";
  if (rating >= 7) return "Good";
  if (rating >= 6) return "Decent";
  if (rating >= 5) return "Average";
  if (rating >= 4) return "Below Average";
  return "Poor";
}
