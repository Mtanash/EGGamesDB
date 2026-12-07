import "server-only";
import { sanitizeGameDescription } from "@/lib/security/sanitize-html";
import { htmlToText, normalizeItchUrl } from "@/lib/utils";
import type { GameSubmissionInput } from "@/lib/validators/game";

/**
 * Whitelisted game columns built from a validated submission. Shared by
 * POST /api/games and PATCH /api/games/:id so both store the same fields.
 * Store links follow the platform: itch.io games never carry Steam ids and
 * Steam games never carry an itch.io link (enforced again by migration 017).
 */
export function gameFieldsFromSubmission(data: GameSubmissionInput) {
  const itch = data.platform === "itch";
  return {
    platform: data.platform,
    title: data.title,
    title_ar: data.title_ar,
    short_description: data.short_description,
    short_description_ar: data.short_description_ar,
    long_description: sanitizeGameDescription(data.long_description),
    long_description_ar: sanitizeGameDescription(data.long_description_ar),
    steam_app_id: itch ? null : data.steam_app_id || null,
    steam_url: itch ? null : data.steam_url || null,
    itch_url: itch && data.itch_url ? normalizeItchUrl(data.itch_url) : null,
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
    windows_requirements: requirements(data.requirements_minimum, data.requirements_recommended),
    mac_requirements: requirements(data.mac_requirements?.minimum, data.mac_requirements?.recommended),
    linux_requirements: requirements(data.linux_requirements?.minimum, data.linux_requirements?.recommended),
  };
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
