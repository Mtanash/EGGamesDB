import "server-only";
import { sanitizeGameDescription } from "@/lib/security/sanitize-html";
import { normalizeItchUrl } from "@/lib/utils";
import type { Screenshot, Video } from "@/types";

/**
 * Reads a public itch.io game page and maps it to our game fields.
 *
 * itch.io has no official game-details API, so this combines the page's
 * `data.json` (title, cover, price, author, tags) with the HTML page
 * (description, full-size screenshots, genre, release date, YouTube trailer).
 * Only https://<creator>.itch.io/<game> URLs are fetched, and redirects are not
 * followed, so the importer cannot be pointed at other hosts.
 */

export interface ItchGameFields {
  title: string;
  short_description: string;
  long_description: string;
  itch_url: string;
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

interface ItchDataJson {
  title?: string;
  cover_image?: string;
  screenshots?: string[];
  price?: string;
  authors?: Array<{ name?: string }>;
  tags?: string[];
}

const FETCH_OPTIONS: RequestInit = {
  redirect: "manual",
  headers: { "User-Agent": "EGGameDB itch.io importer", Accept: "text/html,application/json" },
  next: { revalidate: 3600 },
} as RequestInit;

const ITCH_IMAGE = /^https:\/\/img\.itch\.zone\//;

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

function stripTags(value: string): string {
  return decodeHtml(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function metaContent(html: string, property: string): string | null {
  const pattern = new RegExp(`<meta[^>]+(?:property|name)="${property}"[^>]*>`, "i");
  const tag = html.match(pattern)?.[0];
  const content = tag?.match(/content="([^"]*)"/i)?.[1];
  return content ? decodeHtml(content) : null;
}

/** Inner HTML of the first <div> whose class list contains `className`, honouring nested divs. */
function divInnerHtml(html: string, className: string): string | null {
  const open = new RegExp(`<div[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>`, "i").exec(html);
  if (!open) return null;
  const start = open.index + open[0].length;
  const tags = /<div\b[^>]*>|<\/div>/gi;
  tags.lastIndex = start;
  let depth = 1;
  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(start, match.index);
  }
  return null;
}

/** Value cell of a row in the "More information" table, e.g. "Genre" or "Tags". */
function infoRow(html: string, label: string): string | null {
  const match = html.match(new RegExp(`<tr><td>${label}</td><td>([\\s\\S]*?)</td></tr>`, "i"));
  return match ? match[1] : null;
}

function parsePrice(price: string | undefined): { is_free: boolean; price_usd: number | null } {
  const value = price ? Number(price.replace(/[^0-9.]/g, "")) : NaN;
  if (!price || Number.isNaN(value)) return { is_free: true, price_usd: null };
  if (!price.trim().startsWith("$")) return { is_free: value === 0, price_usd: null };
  return value === 0 ? { is_free: true, price_usd: null } : { is_free: false, price_usd: value };
}

function parseReleaseDate(html: string): string | null {
  const cell = infoRow(html, "Release date") ?? infoRow(html, "Published");
  const title = cell?.match(/title="([^"]+)"/)?.[1];
  if (!title) return null;
  // e.g. "12 March 2024 @ 18:03 UTC"
  const parsed = new Date(`${title.replace(/\s*@.*$/, "")} UTC`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

export async function fetchItchGame(input: string): Promise<ItchGameFields | null> {
  const url = normalizeItchUrl(input);
  if (!url) return null;

  let data: ItchDataJson;
  let html: string;
  try {
    const [dataRes, pageRes] = await Promise.all([fetch(`${url}/data.json`, FETCH_OPTIONS), fetch(url, FETCH_OPTIONS)]);
    if (!dataRes.ok || !pageRes.ok) return null;
    data = (await dataRes.json()) as ItchDataJson;
    html = (await pageRes.text()).slice(0, 2_000_000);
  } catch {
    return null;
  }
  if (!data?.title) return null;

  const fullScreenshots = [
    ...(divInnerHtml(html, "screenshot_list") ?? "").matchAll(/<a href="(https:\/\/img\.itch\.zone\/[^"]+)"/g),
  ].map((match) => decodeHtml(match[1]));
  const thumbs = (data.screenshots ?? []).filter((src) => ITCH_IMAGE.test(src));
  const screenshots: Screenshot[] = (fullScreenshots.length ? fullScreenshots : thumbs)
    .slice(0, 20)
    .map((full, index) => ({ id: `itch-${index}`, path_full: full, path_thumbnail: thumbs[index] ?? full }));

  const ogImage = metaContent(html, "og:image");
  const cover = data.cover_image && ITCH_IMAGE.test(data.cover_image) ? data.cover_image : null;
  const header = ogImage && ITCH_IMAGE.test(ogImage) ? ogImage : cover;

  const youtubeId = html.match(/youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{11})/)?.[1] ?? null;
  const videos: Video[] = youtubeId
    ? [{ id: `yt-${youtubeId}`, name: "Trailer", youtube_id: youtubeId, vimeo_id: null, mp4_url: null, webm_url: null, thumbnail: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` }]
    : [];

  const genreCell = infoRow(html, "Genre");
  const genres = genreCell ? stripTags(genreCell).split(",").map((g) => g.trim()).filter(Boolean) : [];
  const tagCell = infoRow(html, "Tags");
  const tags = tagCell
    ? stripTags(tagCell).split(",").map((tag) => tag.trim()).filter(Boolean)
    : (data.tags ?? []).map((tag) => tag.replace(/-/g, " "));

  const description = divInnerHtml(html, "formatted_description") ?? "";
  const shortDescription = metaContent(html, "og:description") ?? stripTags(description).slice(0, 300);

  return {
    title: decodeHtml(data.title),
    short_description: shortDescription.slice(0, 500),
    long_description: sanitizeGameDescription(description),
    itch_url: url,
    header_image: header,
    capsule_image: cover ?? header,
    screenshots,
    videos,
    genres: genres.slice(0, 5),
    tags: tags.slice(0, 10),
    release_date: parseReleaseDate(html),
    developer_name: data.authors?.[0]?.name ?? "",
    ...parsePrice(data.price),
  };
}
