import { z } from "zod";
import { normalizeItchUrl } from "@/lib/utils";

const optionalText = z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().optional());
const IMAGE_HOSTS = ["cdn.akamai.steamstatic.com", "shared.akamai.steamstatic.com", "steamcdn-a.akamaihd.net", "store.steampowered.com", "img.itch.zone"];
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

/** Images imported from Steam or itch.io. */
const gameImageUrl = httpsUrlOn(IMAGE_HOSTS, "Must be a secure Steam or itch.io image URL");
const nullable = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((value) => value === "" || value === undefined ? null : value, schema.nullable());

const videoSchema = z.object({
  id: z.string().max(100),
  name: z.string().max(200),
  youtube_id: nullable(z.string().regex(/^[A-Za-z0-9_-]{11}$/)),
  vimeo_id: nullable(z.string().regex(/^\d{1,15}$/)),
  mp4_url: nullable(httpsUrlOn(VIDEO_HOSTS, "Must be a Steam video URL")),
  webm_url: nullable(httpsUrlOn(VIDEO_HOSTS, "Must be a Steam video URL")),
  hls_url: nullable(httpsUrlOn(VIDEO_HOSTS, "Must be a Steam video URL")),
  thumbnail: nullable(httpsUrlOn(THUMBNAIL_HOSTS, "Must be a Steam, itch.io or YouTube image URL")),
});

const requirementText = z.preprocess((value) => value == null ? undefined : value, z.string().max(5000, "Keep requirements under 5000 characters").optional());
const requirementsSchema = z.object({ minimum: z.string().max(5000), recommended: z.string().max(5000).optional() });

export const gameSubmissionSchema = z.object({
  platform: z.enum(["steam", "itch"]),
  itch_url: z.preprocess((value) => value == null || value === "" ? undefined : value, z.string().optional()),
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
  // Steam and itch.io games live in separate catalogs, so each needs its own store link.
  if (data.platform === "itch") {
    if (!data.itch_url || !normalizeItchUrl(data.itch_url)) {
      ctx.addIssue({ code: "custom", path: ["itch_url"], message: "Enter the itch.io page, like https://creator.itch.io/game" });
    }
  } else if (data.itch_url) {
    ctx.addIssue({ code: "custom", path: ["itch_url"], message: "Steam games do not take an itch.io link" });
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
