import "server-only";
import { sanitizeGameDescription } from "@/lib/security/sanitize-html";
import { containsHtml, htmlToText, normalizeAppStoreUrl, normalizeGooglePlayUrl, normalizeItchUrl, plainTextToHtml } from "@/lib/utils";
import type { GameSubmissionInput } from "@/lib/validators/game";

/**
 * Whitelisted game columns built from a validated submission. Shared by
 * POST /api/games and PATCH /api/games/:id so both store the same fields.
 * Store links follow the platform: each game carries only its own store's
 * links (enforced again by migrations 017 and 022). Mobile links are stored
 * normalized so the unique indexes catch duplicates.
 */
export function gameFieldsFromSubmission(data: GameSubmissionInput) {
  const steam = data.platform === "steam";
  const itch = data.platform === "itch";
  const mobile = data.platform === "mobile";
  return {
    platform: data.platform,
    title: data.title,
    title_ar: data.title_ar,
    short_description: data.short_description,
    short_description_ar: data.short_description_ar,
    long_description: descriptionHtml(data.long_description),
    long_description_ar: descriptionHtml(data.long_description_ar),
    steam_app_id: steam ? data.steam_app_id || null : null,
    steam_url: steam ? data.steam_url || null : null,
    itch_url: itch && data.itch_url ? normalizeItchUrl(data.itch_url) : null,
    google_play_url: mobile && data.google_play_url ? normalizeGooglePlayUrl(data.google_play_url) : null,
    app_store_url: mobile && data.app_store_url ? normalizeAppStoreUrl(data.app_store_url) : null,
    tags: data.tags,
    genres: data.genres,
    release_date: data.release_date || null,
    coming_soon: data.coming_soon,
    developer_name: data.developer_name,
    publisher: data.publisher || null,
    is_free: data.is_free,
    price_usd: data.is_free ? null : data.price_usd ?? null,
    header_image: data.header_image ?? null,
    capsule_image: data.capsule_image ?? null,
    screenshots: data.screenshots ?? [],
    videos: data.videos ?? [],
    // Mobile games have no PC system requirements.
    windows_requirements: mobile ? null : requirements(data.requirements_minimum, data.requirements_recommended),
    mac_requirements: mobile ? null : requirements(data.mac_requirements?.minimum, data.mac_requirements?.recommended),
    linux_requirements: mobile ? null : requirements(data.linux_requirements?.minimum, data.linux_requirements?.recommended),
  };
}

/**
 * Descriptions are stored and shown as HTML. Steam and itch.io imports are
 * already HTML; plain text (typed by hand or imported from a mobile store)
 * becomes paragraphs so its line breaks survive.
 */
function descriptionHtml(value: string | null | undefined) {
  if (!value) return sanitizeGameDescription(value);
  return sanitizeGameDescription(containsHtml(value) ? value : plainTextToHtml(value));
}

/** Requirements are kept as plain text; null when nothing was entered. */
function requirements(minimum?: string | null, recommended?: string | null) {
  const min = stripHeading(htmlToText(minimum));
  const rec = stripHeading(htmlToText(recommended));
  if (!min && !rec) return null;
  return { minimum: min, recommended: rec };
}

/** Steam starts each block with "Minimum:" / "Recommended:"; the page already shows that heading. */
function stripHeading(text: string) {
  return text.replace(/^(minimum|recommended)\s*:?\s*(\n|$)/i, "").trim();
}
