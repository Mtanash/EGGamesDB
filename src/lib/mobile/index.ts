import "server-only";
import { sanitizeGameDescription } from "@/lib/security/sanitize-html";
import { appStoreId, normalizeAppStoreUrl, normalizeGooglePlayUrl } from "@/lib/utils";
import type { Screenshot, Video } from "@/types";

/**
 * Reads a public Google Play or App Store game page and maps it to our game
 * fields (migration 022, issue #9).
 *
 * - App Store: Apple's official iTunes Lookup API (JSON). Prices come from the
 *   US storefront so they are in USD; if the game is not sold there, the
 *   Egyptian storefront is used and the price is left for the studio to fill.
 * - Google Play: there is no public API, so the page's schema.org JSON-LD
 *   (title, icon, category, developer, price) is combined with the HTML
 *   (full description, screenshots, trailer). Best effort: if Google changes
 *   the page, the import fails and the studio fills the form by hand.
 *
 * Only normalized store URLs are fetched, and redirects are not followed, so
 * the importer cannot be pointed at other hosts.
 */

export type MobileStore = "google_play" | "app_store";

export interface MobileGameFields {
  store: MobileStore;
  title: string;
  short_description: string;
  long_description: string;
  google_play_url: string | null;
  app_store_url: string | null;
  header_image: string | null;
  capsule_image: string | null;
  screenshots: Screenshot[];
  videos: Video[];
  genres: string[];
  tags: string[];
  release_date: string | null;
  developer_name: string;
  is_free: boolean;
  price_usd: number | null;
}

/** "not_found": no such page. "not_game": the page is an app, not a game. */
export type MobileImportResult = { data: MobileGameFields } | { error: "not_found" | "not_game" };

const FETCH_OPTIONS: RequestInit = {
  redirect: "manual",
  headers: { "User-Agent": "EGGameDB mobile importer", Accept: "text/html,application/json", "Accept-Language": "en" },
  next: { revalidate: 3600 },
} as RequestInit;

const MAX_HTML = 3_000_000;

function decodeHtml(value: string): string {
  return value
    .replace(/&#x([\da-f]{1,6});/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d{1,7});/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plain store text (paragraphs split by blank lines) to safe description HTML. */
function textToHtml(text: string): string {
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`);
  return sanitizeGameDescription(paragraphs.join(""));
}

/** First sentence or line, cut to fit the 500-character short description. */
function shortFrom(text: string): string {
  const firstParagraph = text.replace(/\r\n?/g, "\n").split(/\n+/).map((line) => line.trim()).find(Boolean) ?? "";
  return firstParagraph.length <= 300 ? firstParagraph : `${firstParagraph.slice(0, 297).trimEnd()}...`;
}

function youtubeVideos(html: string): Video[] {
  const id = html.match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{11})/)?.[1];
  return id
    ? [{ id: `yt-${id}`, name: "Trailer", youtube_id: id, vimeo_id: null, mp4_url: null, webm_url: null, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }]
    : [];
}

// ---------------------------------------------------------------- App Store

interface ItunesResult {
  kind?: string;
  trackName?: string;
  artistName?: string;
  description?: string;
  genres?: string[];
  primaryGenreId?: number;
  genreIds?: string[];
  price?: number;
  currency?: string;
  releaseDate?: string;
  artworkUrl512?: string;
  screenshotUrls?: string[];
  ipadScreenshotUrls?: string[];
}

const APPLE_IMAGE = /^https:\/\/is[1-5]-ssl\.mzstatic\.com\//;
/** Apple's genre id for Games. */
const APPLE_GAMES_GENRE = 6014;

/** Apple image URLs end in a size like /392x696bb.jpg; swap it for another size. */
function appleImage(url: string, size: string): string {
  return url.replace(/\/\d+x\d+[a-z]*\.(jpg|png|webp)$/i, `/${size}.$1`);
}

function appleIsLandscape(url: string): boolean {
  const match = url.match(/\/(\d+)x(\d+)[a-z]*\.(?:jpg|png|webp)$/i);
  return Boolean(match && Number(match[1]) > Number(match[2]));
}

async function lookupItunes(id: string, country: string): Promise<ItunesResult | null> {
  const res = await fetch(`https://itunes.apple.com/lookup?id=${id}&country=${country}&entity=software`, FETCH_OPTIONS);
  if (!res.ok) return null;
  const json = (await res.json()) as { results?: ItunesResult[] };
  return json.results?.find((result) => result.kind === "software") ?? null;
}

export async function fetchAppStoreGame(input: string): Promise<MobileImportResult> {
  const url = normalizeAppStoreUrl(input);
  const id = appStoreId(input);
  if (!url || !id) return { error: "not_found" };

  let app: ItunesResult | null = null;
  let usd = true;
  try {
    app = await lookupItunes(id, "us");
    if (!app) { app = await lookupItunes(id, "eg"); usd = false; }
  } catch {
    return { error: "not_found" };
  }
  if (!app?.trackName) return { error: "not_found" };

  const isGame = app.primaryGenreId === APPLE_GAMES_GENRE || (app.genreIds ?? []).includes(String(APPLE_GAMES_GENRE));
  if (!isGame) return { error: "not_game" };

  const shots = [...(app.screenshotUrls ?? []), ...(app.ipadScreenshotUrls ?? [])].filter((src) => APPLE_IMAGE.test(src));
  const screenshots: Screenshot[] = shots.slice(0, 20).map((src, index) => ({
    id: `appstore-${index}`,
    path_full: src,
    path_thumbnail: appleImage(src, appleIsLandscape(src) ? "600x338bb" : "338x600bb"),
  }));
  const icon = app.artworkUrl512 && APPLE_IMAGE.test(app.artworkUrl512) ? app.artworkUrl512 : null;
  // Cards and the game page header are landscape; prefer a landscape screenshot.
  const header = shots.find(appleIsLandscape) ?? shots[0] ?? icon;
  const description = app.description ?? "";
  const price = typeof app.price === "number" ? app.price : null;

  return {
    data: {
      store: "app_store",
      title: app.trackName,
      short_description: shortFrom(description),
      long_description: textToHtml(description),
      google_play_url: null,
      app_store_url: url,
      header_image: header,
      capsule_image: header,
      screenshots,
      videos: [],
      genres: (app.genres ?? []).filter((genre) => genre !== "Games" && genre !== "Entertainment").slice(0, 5),
      tags: [],
      release_date: app.releaseDate ? app.releaseDate.slice(0, 10) : null,
      developer_name: app.artistName ?? "",
      is_free: price === 0,
      // Only a US-storefront price is in USD.
      price_usd: usd && price ? price : null,
    },
  };
}

// -------------------------------------------------------------- Google Play

interface PlayJsonLd {
  "@type"?: string;
  name?: string;
  description?: string;
  image?: string;
  applicationCategory?: string;
  author?: { name?: string };
  offers?: Array<{ price?: string; priceCurrency?: string }>;
}

const PLAY_IMAGE = /^https:\/\/play-lh\.googleusercontent\.com\/[A-Za-z0-9_-]+/;

/** Play image URLs end in a size like =w526-h296; swap it for another size. */
function playImage(url: string, size: string): string {
  return `${url.replace(/=[a-z0-9-]+$/i, "")}=${size}`;
}

function playIsLandscape(url: string): boolean {
  const match = url.match(/=w(\d+)-h(\d+)/);
  return Boolean(match && Number(match[1]) > Number(match[2]));
}

/** GAME_STRATEGY -> Strategy, GAME_ROLE_PLAYING -> Role Playing. */
function playGenre(category: string | undefined): string | null {
  if (!category?.startsWith("GAME_")) return null;
  return category.slice(5).toLowerCase().split("_").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
}

function playJsonLd(html: string): PlayJsonLd | null {
  for (const match of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(match[1]) as PlayJsonLd;
      if (data["@type"] === "SoftwareApplication") return data;
    } catch {
      // Not the block we want; keep looking.
    }
  }
  return null;
}

export async function fetchGooglePlayGame(input: string): Promise<MobileImportResult> {
  const url = normalizeGooglePlayUrl(input);
  if (!url) return { error: "not_found" };

  let html: string;
  try {
    const res = await fetch(`${url}&hl=en&gl=us`, FETCH_OPTIONS);
    if (!res.ok) return { error: "not_found" };
    html = (await res.text()).slice(0, MAX_HTML);
  } catch {
    return { error: "not_found" };
  }

  const app = playJsonLd(html);
  if (!app?.name) return { error: "not_found" };
  if (!app.applicationCategory?.startsWith("GAME")) return { error: "not_game" };

  const shots = [...html.matchAll(/<img[^>]*\bsrc="(https:\/\/play-lh\.googleusercontent\.com\/[^"]+)"[^>]*alt="Screenshot \d+ of \d+"/g)]
    .map((match) => decodeHtml(match[1]))
    .filter((src) => PLAY_IMAGE.test(src));
  const screenshots: Screenshot[] = shots.slice(0, 20).map((src, index) => ({
    id: `play-${index}`,
    path_full: playImage(src, playIsLandscape(src) ? "w1920" : "h1920"),
    path_thumbnail: playImage(src, playIsLandscape(src) ? "w600" : "h600"),
  }));
  const icon = app.image && PLAY_IMAGE.test(app.image) ? playImage(app.image, "s512") : null;
  const landscape = shots.find(playIsLandscape);
  const header = landscape ? playImage(landscape, "w1920") : screenshots[0]?.path_full ?? icon;

  const descriptionHtml = html.match(/<div[^>]*data-g-id="description"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "";
  const description = decodeHtml(descriptionHtml.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));
  const price = Number(app.offers?.[0]?.price ?? NaN);
  const inUsd = app.offers?.[0]?.priceCurrency === "USD";
  const genre = playGenre(app.applicationCategory);

  return {
    data: {
      store: "google_play",
      title: decodeHtml(app.name),
      short_description: (app.description ? decodeHtml(app.description) : shortFrom(description)).slice(0, 500),
      long_description: textToHtml(description || app.description || ""),
      google_play_url: url,
      app_store_url: null,
      header_image: header,
      capsule_image: header,
      screenshots,
      videos: youtubeVideos(html),
      genres: genre ? [genre] : [],
      tags: [],
      // The Play page shows only the last update date, not the release date.
      release_date: null,
      developer_name: app.author?.name ? decodeHtml(app.author.name) : "",
      is_free: price === 0,
      price_usd: inUsd && price > 0 ? price : null,
    },
  };
}

/** Imports from whichever store the link points to. */
export async function fetchMobileGame(input: string): Promise<MobileImportResult | null> {
  if (normalizeGooglePlayUrl(input)) return fetchGooglePlayGame(input);
  if (normalizeAppStoreUrl(input)) return fetchAppStoreGame(input);
  return null;
}
