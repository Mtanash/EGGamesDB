import { z } from "zod";
import { normalizeAppStoreUrl, normalizeGooglePlayUrl, normalizeItchUrl } from "@/lib/utils";

const optionalText = z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().optional());
/** Image hosts of the Google Play and App Store importers (migration 022). */
export const MOBILE_IMAGE_HOSTS = ["play-lh.googleusercontent.com", "is1-ssl.mzstatic.com", "is2-ssl.mzstatic.com", "is3-ssl.mzstatic.com", "is4-ssl.mzstatic.com", "is5-ssl.mzstatic.com"];
const IMAGE_HOSTS = ["cdn.akamai.steamstatic.com", "shared.akamai.steamstatic.com", "steamcdn-a.akamaihd.net", "store.steampowered.com", "img.itch.zone", ...MOBILE_IMAGE_HOSTS];
const VIDEO_HOSTS = ["video.akamai.steamstatic.com", "video.fastly.steamstatic.com", "cdn.akamai.steamstatic.com", "steamcdn-a.akamaihd.net"];
const THUMBNAIL_HOSTS = [...IMAGE_HOSTS, "i.ytimg.com", "img.youtube.com"];

function httpsUrlOn(hosts: string[], message: string) {
  return z.string().url().max(2048).refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && hosts.includes(url.hostname);
    } catch {
      return false;
    }
  }, message);
}

/** Images imported from Steam, itch.io, Google Play or the App Store. */
const gameImageUrl = httpsUrlOn(IMAGE_HOSTS, "Must be a secure Steam, itch.io, Google Play or App Store image URL");
const nullable = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((value) => value === "" || value === undefined ? null : value, schema.nullable());

const videoSchema = z.object({
  id: z.string().max(100),
  name: z.string().max(200),
  youtube_id: nullable(z.string().regex(/^[A-Za-z0-9_-]{11}$/)),
  vimeo_id: nullable(z.string().regex(/^\d{1,15}$/)),
  mp4_url: nullable(httpsUrlOn(VIDEO_HOSTS, "Must be a Steam video URL")),
  webm_url: nullable(httpsUrlOn(VIDEO_HOSTS, "Must be a Steam video URL")),
  hls_url: nullable(httpsUrlOn(VIDEO_HOSTS, "Must be a Steam video URL")),
  thumbnail: nullable(httpsUrlOn(THUMBNAIL_HOSTS, "Must be a Steam, itch.io, Google Play, App Store or YouTube image URL")),
});

const requirementText = z.preprocess((value) => value == null ? undefined : value, z.string().max(5000, "Keep requirements under 5000 characters").optional());
const requirementsSchema = z.object({ minimum: z.string().max(5000), recommended: z.string().max(5000).optional() });

export const gameSubmissionSchema = z.object({
  platform: z.enum(["steam", "itch", "mobile"]),
  itch_url: optionalText,
  google_play_url: optionalText,
  app_store_url: optionalText,
  title: z.string().min(1, "Title is required").max(200),
  title_ar: z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().max(200).optional()),
  short_description: z.string().min(10, "At least 10 characters").max(500),
  short_description_ar: z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().max(500).optional()),
  long_description: z.string().min(50, "At least 50 characters").max(100_000),
  long_description_ar: z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().max(100_000).optional()),
  steam_app_id: z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().regex(/^\d+$/, "Must be a valid Steam App ID").optional()),
  steam_url: z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().url("Invalid URL").optional()),
  tags: z.array(z.string()).max(20),
  genres: z.array(z.string()).max(10),
  release_date: optionalText,
  /** Released (false) or announced and not out yet (true). */
  coming_soon: z.boolean().default(false),
  developer_name: z.string().min(1).max(100),
  publisher: z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().max(100).optional()),
  is_free: z.boolean(),
  price_usd: z.preprocess((value) => (typeof value === "number" && Number.isNaN(value)) || value === "" || value == null ? undefined : value, z.number().min(0).optional()),
  header_image: z.preprocess((value) => value == null || value === "" ? undefined : value, gameImageUrl.optional()),
  capsule_image: z.preprocess((value) => value == null || value === "" ? undefined : value, gameImageUrl.optional()),
  screenshots: z.array(z.object({ id: z.string().optional(), path_thumbnail: gameImageUrl, path_full: gameImageUrl })).max(20).optional(),
  videos: z.array(videoSchema).max(10).optional(),
  /** Windows requirements as plain text, one item per line. */
  requirements_minimum: requirementText,
  requirements_recommended: requirementText,
  /** macOS and Linux requirements come only from a Steam import. */
  mac_requirements: requirementsSchema.nullable().optional(),
  linux_requirements: requirementsSchema.nullable().optional(),
}).superRefine((data, ctx) => {
  // Each catalog takes only its own store links (enforced again by migrations 017 and 022).
  if (data.platform === "itch") {
    if (!data.itch_url || !normalizeItchUrl(data.itch_url)) {
      ctx.addIssue({ code: "custom", path: ["itch_url"], message: "Enter the itch.io page, like https://creator.itch.io/game" });
    }
  } else if (data.itch_url) {
    ctx.addIssue({ code: "custom", path: ["itch_url"], message: "Only itch.io games take an itch.io link" });
  }

  if (data.platform === "mobile") {
    // A mobile game may be on Google Play only, the App Store only, or both.
    if (!data.google_play_url && !data.app_store_url) {
      ctx.addIssue({ code: "custom", path: ["google_play_url"], message: "Add a Google Play link, an App Store link, or both" });
    }
    if (data.google_play_url && !normalizeGooglePlayUrl(data.google_play_url)) {
      ctx.addIssue({ code: "custom", path: ["google_play_url"], message: "Enter the Google Play page, like https://play.google.com/store/apps/details?id=com.studio.game" });
    }
    if (data.app_store_url && !normalizeAppStoreUrl(data.app_store_url)) {
      ctx.addIssue({ code: "custom", path: ["app_store_url"], message: "Enter the App Store page, like https://apps.apple.com/app/id123456789" });
    }
  } else {
    if (data.google_play_url) ctx.addIssue({ code: "custom", path: ["google_play_url"], message: "Only mobile games take a Google Play link" });
    if (data.app_store_url) ctx.addIssue({ code: "custom", path: ["app_store_url"], message: "Only mobile games take an App Store link" });
  }
});

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(10),
});

export const reportSchema = z.object({
  target_type: z.enum(["game", "review", "user"]),
  target_id: z.string().uuid(),
  reason: z.string().min(5).max(200),
  details: z.string().max(1000).optional(),
});

export type GameSubmissionInput = z.infer<typeof gameSubmissionSchema>;
export type ReviewInput = z.infer<typeof reviewSchema>;
export type ReportInput = z.infer<typeof reportSchema>;
