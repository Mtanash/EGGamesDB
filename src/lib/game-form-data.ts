import { htmlToText, simpleHtmlToText } from "@/lib/utils";
import type { Game } from "@/types";

/**
 * A saved game as the submit form's initial values. Shared by the admin edit
 * page and the owner's /submit?edit=<slug>.
 */
export function formDataFromGame(game: Game) {
  return {
    platform: game.platform ?? "steam",
    itch_url: game.itch_url ?? "",
    google_play_url: game.google_play_url ?? "",
    app_store_url: game.app_store_url ?? "",
    title: game.title,
    title_ar: game.title_ar ?? "",
    short_description: game.short_description ?? "",
    short_description_ar: game.short_description_ar ?? "",
    // Descriptions saved from plain text are edited as plain text again.
    long_description: simpleHtmlToText(game.long_description ?? "") ?? game.long_description ?? "",
    long_description_ar: simpleHtmlToText(game.long_description_ar ?? "") ?? game.long_description_ar ?? "",
    steam_app_id: game.steam_app_id ?? "",
    steam_url: game.steam_url ?? "",
    tags: game.tags ?? [],
    genres: game.genres ?? [],
    developer_name: game.developer_name,
    publisher: game.publisher ?? "",
    release_date: game.release_date ?? "",
    coming_soon: game.coming_soon ?? false,
    is_free: game.is_free,
    price_usd: game.price_usd ?? undefined,
    header_image: game.header_image ?? undefined,
    capsule_image: game.capsule_image ?? undefined,
    screenshots: game.screenshots ?? [],
    videos: game.videos ?? [],
    requirements_minimum: htmlToText(game.windows_requirements?.minimum),
    requirements_recommended: htmlToText(game.windows_requirements?.recommended),
    mac_requirements: game.mac_requirements,
    linux_requirements: game.linux_requirements,
  };
}
