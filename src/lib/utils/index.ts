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

function parseUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

/** Android package name, e.g. com.studio.game (at least two dot-separated parts). */
const ANDROID_PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;

/**
 * Normalizes a Google Play game page to
 * https://play.google.com/store/apps/details?id=<package>, or null.
 * Accepts a bare package name too. Language and country params are dropped.
 * The same form is enforced by migration 022.
 */
export function normalizeGooglePlayUrl(input: string): string | null {
  const trimmed = input.trim();
  if (ANDROID_PACKAGE.test(trimmed) && trimmed.length <= 200) {
    return `https://play.google.com/store/apps/details?id=${trimmed}`;
  }
  const url = parseUrl(trimmed);
  if (!url || url.hostname.toLowerCase() !== "play.google.com") return null;
  if (url.pathname.replace(/\/+$/, "") !== "/store/apps/details") return null;
  const id = url.searchParams.get("id");
  if (!id || id.length > 200 || !ANDROID_PACKAGE.test(id)) return null;
  return `https://play.google.com/store/apps/details?id=${id}`;
}

/**
 * Normalizes an App Store app page to https://apps.apple.com/app/id<digits>, or
 * null. Country and app-name segments are dropped, e.g.
 * https://apps.apple.com/eg/app/some-game/id123 -> https://apps.apple.com/app/id123.
 * The same form is enforced by migration 022.
 */
export function normalizeAppStoreUrl(input: string): string | null {
  const url = parseUrl(input);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (host !== "apps.apple.com" && host !== "itunes.apple.com") return null;
  const match = url.pathname.match(/^\/(?:[a-z]{2}\/)?app\/(?:[^/]+\/)?id(\d{1,15})\/?$/i);
  return match ? `https://apps.apple.com/app/id${match[1]}` : null;
}

/** The numeric App Store id from a normalized or raw App Store URL. */
export function appStoreId(input: string): string | null {
  return normalizeAppStoreUrl(input)?.match(/id(\d+)$/)?.[1] ?? null;
}

/**
 * A safe page to return to after signing in: an internal path like
 * "/submit?platform=mobile", without the locale prefix. Anything else (full
 * URLs, "//host", backslashes) returns null, so the login page cannot be used
 * as an open redirect.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || value.length > 500) return null;
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\s]/.test(value)) return null;
  if (/^\/(login|register)(\/|\?|$)/.test(value)) return null;
  return value;
}

/** True when the text has at least one HTML tag, e.g. a Steam or itch.io description. */
export function containsHtml(value: string): boolean {
  return /<\/?[a-z][a-z0-9]*\b[^>]*>/i.test(value);
}

/**
 * Plain text (as typed in the form or imported from a mobile store) to
 * description HTML: blank lines split paragraphs, single newlines become <br>.
 * Game pages render descriptions as HTML, where raw newlines would collapse.
 */
export function plainTextToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${paragraph.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/**
 * The reverse of plainTextToHtml, for editing: description HTML made only of
 * <p> and <br> goes back to plain text. Returns null for richer HTML (Steam
 * lists, images, headings), which the form keeps as HTML.
 */
export function simpleHtmlToText(html: string): string | null {
  const tags = html.match(/<[^>]+>/g) ?? [];
  if (!tags.every((tag) => /^<\/?(p|br)\s*\/?>$/i.test(tag))) return null;
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<\/?p>/gi, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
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
