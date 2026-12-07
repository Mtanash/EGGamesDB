"use client";
import { useState } from "react";
import { useForm, type FieldErrors, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { Input, Textarea } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { extractSteamAppId, extractVimeoId, extractYoutubeId, htmlToText, normalizeAppStoreUrl, normalizeGooglePlayUrl, normalizeItchUrl } from "@/lib/utils";
import { gameSubmissionSchema, type GameSubmissionInput } from "@/lib/validators/game";
import { Sparkles, X, PlusCircle, Send, Save, PlayCircle, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import Image from "next/image";
import type { GamePlatform, Screenshot, SystemRequirements, Video } from "@/types";

interface GameSubmissionFormProps {
  /** Prefills "Developer name" with the account's studio name so the game links to its studio page. */
  defaultDeveloperName?: string;
  locale: string;
  /** Which catalog the game goes to. Steam, itch.io and mobile games are listed separately. */
  defaultPlatform?: GamePlatform;
  initialData?: Omit<Partial<GameSubmissionInput>, "mac_requirements" | "linux_requirements" | "videos" | "screenshots"> & { header_image?: string; capsule_image?: string; screenshots?: Screenshot[]; videos?: Video[]; mac_requirements?: SystemRequirements | null; linux_requirements?: SystemRequirements | null };
  gameId?: string;
  /** Admin editing an existing game: no draft button, back to the admin panel after saving. */
  adminEdit?: boolean;
}

const PLATFORMS = ["steam", "itch", "mobile"] as const;
const GENRES = ["Action", "Adventure", "RPG", "Strategy", "Puzzle", "Horror", "Simulation", "Sports", "Indie", "Casual", "Platformer", "Racing", "Fighting", "Educational"];

export function GameSubmissionForm({ locale, initialData, gameId, defaultDeveloperName, defaultPlatform = "steam", adminEdit = false }: GameSubmissionFormProps) {
  const t = useTranslations("submission");
  const router = useRouter();
  const [importInput, setImportInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [videos, setVideos] = useState<Video[]>(initialData?.videos ?? []);
  const [headerImage, setHeaderImage] = useState(initialData?.header_image ?? "");
  const [capsuleImage, setCapsuleImage] = useState(initialData?.capsule_image ?? "");
  const [screenshots, setScreenshots] = useState<Screenshot[]>(initialData?.screenshots ?? []);
  const [tagInput, setTagInput] = useState("");
  const [videoLink, setVideoLink] = useState("");
  // macOS and Linux requirements are only filled by a Steam import.
  const [macRequirements, setMacRequirements] = useState<SystemRequirements | null>(initialData?.mac_requirements ?? null);
  const [linuxRequirements, setLinuxRequirements] = useState<SystemRequirements | null>(initialData?.linux_requirements ?? null);
  const [submitting, setSubmitting] = useState(false);

  const { register, handleSubmit, setValue, setError, setFocus, watch, formState: { errors } } = useForm<GameSubmissionInput>({
    resolver: zodResolver(gameSubmissionSchema) as Resolver<GameSubmissionInput>,
    defaultValues: {
      platform: initialData?.platform ?? defaultPlatform, itch_url: initialData?.itch_url ?? "",
      google_play_url: initialData?.google_play_url ?? "", app_store_url: initialData?.app_store_url ?? "",
      title: initialData?.title ?? "", title_ar: initialData?.title_ar ?? "",
      short_description: initialData?.short_description ?? "", short_description_ar: initialData?.short_description_ar ?? "",
      long_description: initialData?.long_description ?? "", long_description_ar: initialData?.long_description_ar ?? "",
      steam_app_id: initialData?.steam_app_id ?? "", steam_url: initialData?.steam_url ?? "",
      tags: initialData?.tags ?? [], genres: initialData?.genres ?? [], developer_name: initialData?.developer_name ?? defaultDeveloperName ?? "",
      publisher: initialData?.publisher ?? "", release_date: initialData?.release_date ?? "",
      coming_soon: initialData?.coming_soon ?? false, is_free: initialData?.is_free ?? false, price_usd: initialData?.price_usd ?? undefined,
      requirements_minimum: initialData?.requirements_minimum ?? "", requirements_recommended: initialData?.requirements_recommended ?? "",
    },
  });

  const tags = watch("tags") ?? [];
  const genres = watch("genres") ?? [];
  const isFree = watch("is_free");
  const comingSoon = watch("coming_soon");
  const platform = watch("platform");
  const isItch = platform === "itch";
  const isMobile = platform === "mobile";
  // Translation keys of the import box for the chosen store.
  const importKeys = isMobile
    ? { title: "mobile_import", label: "mobile_url_label", placeholder: "mobile_url_placeholder", button: "fetch_mobile", invalid: "invalid_mobile", success: "mobile_import_success", error: "mobile_import_error" }
    : isItch
      ? { title: "itch_import", label: "itch_url_label", placeholder: "itch_url_placeholder", button: "fetch_itch", invalid: "invalid_itch", success: "itch_import_success", error: "itch_import_error" }
      : { title: "steam_import", label: "steam_id_label", placeholder: "steam_id_placeholder", button: "fetch_steam", invalid: "invalid_steam", success: "import_success", error: "import_error" };

  const choosePlatform = (next: GamePlatform) => {
    if (next === platform) return;
    setValue("platform", next, { shouldValidate: false });
    // Store links and imported media belong to one store; clear them on switch.
    setValue("steam_app_id", ""); setValue("steam_url", ""); setValue("itch_url", ""); setValue("google_play_url", ""); setValue("app_store_url", "");
    setHeaderImage(""); setCapsuleImage(""); setScreenshots([]); setVideos([]); setImportInput("");
    setMacRequirements(null); setLinuxRequirements(null);
  };
  const fieldError = (name: keyof GameSubmissionInput) => errors[name]?.message as string | undefined;

  const onInvalid = (invalid: FieldErrors<GameSubmissionInput>) => {
    toast.error(t("fix_fields"));
    const first = Object.keys(invalid)[0] as keyof GameSubmissionInput | undefined;
    if (first) {
      const field = document.querySelector<HTMLElement>(`[name="${String(first)}"]`);
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (field && first !== "genres" && first !== "tags") setFocus(first);
      else field?.focus();
    }
  };

  /** Fills the form from fields shared by the Steam, itch.io and mobile importers. */
  const applyImport = (d: Record<string, unknown> & { short_description: string }) => {
    setValue("title", String(d.title ?? "")); setValue("short_description", d.short_description.replace(/<[^>]+>/g, ""));
    setValue("long_description", String(d.long_description ?? ""));
    setValue("genres", ((d.genres as string[]) ?? []).slice(0, 5)); setValue("tags", ((d.tags as string[]) ?? []).slice(0, 10));
    setValue("developer_name", String(d.developer_name ?? "") || defaultDeveloperName || "");
    setValue("publisher", (d.publisher as string | null) ?? ""); setValue("is_free", Boolean(d.is_free));
    setValue("price_usd", !d.is_free && typeof d.price_usd === "number" ? d.price_usd : undefined);
    setValue("release_date", (d.release_date as string | null) ?? ""); setValue("coming_soon", Boolean(d.coming_soon));
    setHeaderImage((d.header_image as string | null) ?? ""); setCapsuleImage((d.capsule_image as string | null) ?? "");
    setScreenshots(((d.screenshots as Screenshot[]) ?? []).slice(0, 20));
    setVideos(((d.videos as Video[]) ?? []).slice(0, 10));
    const windows = d.windows_requirements as SystemRequirements | null | undefined;
    setValue("requirements_minimum", htmlToText(windows?.minimum)); setValue("requirements_recommended", htmlToText(windows?.recommended));
    setMacRequirements((d.mac_requirements as SystemRequirements | null) ?? null);
    setLinuxRequirements((d.linux_requirements as SystemRequirements | null) ?? null);
  };

  /** Adds a YouTube or Vimeo trailer by link. Videos are embedded, never uploaded. */
  const addVideoLink = () => {
    const link = videoLink.trim();
    if (!link) return;
    if (videos.length >= 10) { toast.error(t("video_limit")); return; }
    const youtubeId = extractYoutubeId(link);
    const vimeoId = youtubeId ? null : extractVimeoId(link);
    if (!youtubeId && !vimeoId) { toast.error(t("invalid_video")); return; }
    const id = youtubeId ? `yt-${youtubeId}` : `vimeo-${vimeoId}`;
    if (videos.some((video) => video.id === id)) { setVideoLink(""); return; }
    setVideos([...videos, {
      id, name: t("trailer_name", { index: videos.length + 1 }),
      youtube_id: youtubeId, vimeo_id: vimeoId, mp4_url: null, webm_url: null, hls_url: null,
      thumbnail: youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : null,
    }]);
    setVideoLink("");
  };
  const removeVideo = (id: string) => setVideos(videos.filter((video) => video.id !== id));

  const handleImport = async () => {
    let endpoint: string;
    if (isMobile) {
      const storeUrl = normalizeGooglePlayUrl(importInput) ?? normalizeAppStoreUrl(importInput);
      if (!storeUrl) { toast.error(t(importKeys.invalid)); return; }
      endpoint = `/api/mobile?url=${encodeURIComponent(storeUrl)}`;
    } else if (isItch) {
      const itchUrl = normalizeItchUrl(importInput);
      if (!itchUrl) { toast.error(t(importKeys.invalid)); return; }
      endpoint = `/api/itch?url=${encodeURIComponent(itchUrl)}`;
    } else {
      const appId = extractSteamAppId(importInput);
      if (!appId) { toast.error(t(importKeys.invalid)); return; }
      endpoint = `/api/steam?id=${appId}`;
    }
    setFetching(true);
    try {
      const res = await fetch(endpoint);
      const json = await res.json();
      if (!res.ok) {
        if (isMobile && json.code === "not_game") { toast.error(t("mobile_not_game")); return; }
        if (isMobile && json.code === "invalid_link") { toast.error(t(importKeys.invalid)); return; }
        toast.error(isMobile ? t(importKeys.error) : json.error ?? t(importKeys.error));
        return;
      }
      const d = json.data;
      applyImport(d);
      // itch.io authors are usernames and store developer names may differ from
      // the studio page; the account's studio name links the game to its studio page.
      if (isItch || isMobile) { if (defaultDeveloperName) setValue("developer_name", defaultDeveloperName); }
      if (isItch) setValue("itch_url", d.itch_url);
      // Keep the other store's link if the studio already entered it.
      else if (isMobile) { if (d.google_play_url) setValue("google_play_url", d.google_play_url); if (d.app_store_url) setValue("app_store_url", d.app_store_url); }
      else { setValue("steam_app_id", d.steam_app_id); setValue("steam_url", d.steam_url); }
      toast.success(t(importKeys.success));
    } catch { toast.error(t(importKeys.error)); }
    finally { setFetching(false); }
  };

  const addTag = (tag: string) => {
    const trimmed = tag.trim();
    if (trimmed && !tags.includes(trimmed) && tags.length < 20) { setValue("tags", [...tags, trimmed], { shouldValidate: true }); setTagInput(""); }
  };
  const removeTag = (tag: string) => setValue("tags", tags.filter((t) => t !== tag), { shouldValidate: true });
  const toggleGenre = (g: string) => setValue("genres", genres.includes(g) ? genres.filter((x) => x !== g) : genres.length < 10 ? [...genres, g] : genres, { shouldValidate: true });

  const onSubmit = async (data: GameSubmissionInput, draft = false) => {
    setSubmitting(true);
    try {
      const res = await fetch(gameId ? `/api/games/${gameId}` : "/api/games", {
        method: gameId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, header_image: headerImage || undefined, capsule_image: capsuleImage || undefined, screenshots, videos, mac_requirements: macRequirements, linux_requirements: linuxRequirements, draft }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) { toast.error(t("login_required")); router.push("/login"); return; }
        if (res.status === 403) { toast.error(t("developer_required")); return; }
        if (res.status === 409) { toast.error(t("already_listed")); return; }
        if (res.status === 429) { toast.error(t("rate_limited")); return; }
        if (res.status === 400 && json.error?.fieldErrors) {
          for (const [name, messages] of Object.entries(json.error.fieldErrors as Record<string, string[]>)) {
            if (messages?.[0]) setError(name as keyof GameSubmissionInput, { type: "server", message: messages[0] });
          }
          toast.error(t("fix_fields"));
          onInvalid(json.error.fieldErrors as FieldErrors<GameSubmissionInput>);
          return;
        }
        throw new Error(typeof json.error === "string" ? json.error : t("submit_error"));
      }
      if (adminEdit) { toast.success(t("admin_saved")); router.push("/admin"); router.refresh(); return; }
      toast.success(draft ? t("draft_saved") : t("submitted"));
      if (!draft) router.push("/dashboard");
    } catch (err) {
      toast.error(err instanceof TypeError ? t("network_error") : err instanceof Error ? err.message : t("submit_error"));
    } finally { setSubmitting(false); }
  };

  const errorsList = Object.entries(errors).filter(([key]) => key !== "root").map(([key, value]) => <li key={key}>{String(value?.message ?? "")}</li>);
  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="mb-8"><h1 className="text-3xl font-black text-eg-heading mb-2">{adminEdit ? t("admin_edit_title", { title: initialData?.title ?? "" }) : gameId ? t("edit_title", { title: initialData?.title ?? "" }) : t("title")}</h1><p className="text-eg-text-sub">{adminEdit ? t("admin_edit_intro") : gameId ? t("edit_intro") : t("intro")}</p></div>
      <fieldset className="mb-6">
        <legend className="block text-sm font-medium text-eg-text-sub mb-2">{t("platform")}</legend>
        <div role="radiogroup" aria-label={t("platform")} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PLATFORMS.map((option) => (
            <button key={option} type="button" role="radio" aria-checked={platform === option} onClick={() => choosePlatform(option)}
              className={`rounded-xl border px-4 py-3 text-start transition-colors ${platform === option ? "border-eg-gold bg-eg-gold/10" : "border-eg-border bg-eg-card hover:bg-black/5 dark:hover:bg-white/5"}`}>
              <span className="block font-semibold text-eg-heading">{t(`platform_${option}`)}</span>
              <span className="block text-xs text-eg-muted">{t(`platform_${option}_hint`)}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <motion.div initial={false} animate={{ opacity: 1, y: 0 }} className="border border-eg-border bg-eg-card rounded-2xl p-5 mb-8">
        <div className="flex items-center gap-2 mb-3"><Sparkles size={16} className="text-eg-gold" /><h2 className="font-semibold text-eg-heading">{t(importKeys.title)}</h2></div>
        <div className="flex gap-2"><Input value={importInput} onChange={(e) => setImportInput(e.target.value)} placeholder={t(importKeys.placeholder)} aria-label={t(importKeys.label)} className="flex-1" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void handleImport())} /><Button type="button" onClick={handleImport} loading={fetching} className="flex-shrink-0">{t(importKeys.button)}</Button></div>
        <p className="text-xs text-eg-muted mt-2">{t(importKeys.label)}</p>
      </motion.div>
      {headerImage && <div className="relative aspect-video rounded-xl overflow-hidden mb-6"><Image src={headerImage} alt={t("header_preview")} fill className="object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" /></div>}
      {capsuleImage && <div className="relative h-28 w-48 rounded-xl overflow-hidden mb-6"><Image src={capsuleImage} alt={t("capsule_preview")} fill className="object-cover" /></div>}
      {screenshots.length > 0 && <div className="flex gap-2 overflow-x-auto pb-2 mb-6">{screenshots.map((s, i) => <div key={s.id ?? i} className="relative w-32 h-20 flex-shrink-0 rounded-lg overflow-hidden"><Image src={s.path_thumbnail} alt={t("screenshot_preview", { index: i + 1 })} fill className="object-cover" /></div>)}</div>}
      <form onSubmit={handleSubmit((data) => onSubmit(data, false), onInvalid)} className="space-y-6">
        {errorsList.length > 0 && <div role="alert" className="border border-eg-red bg-eg-red/10 p-3 text-sm text-red-300"><ul className="list-disc ps-5">{errorsList}</ul></div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Input label={`${t("game_title")} (EN) *`} error={fieldError("title")} {...register("title")} /><Input label={`${t("game_title")} (AR)`} dir="rtl" error={fieldError("title_ar")} {...register("title_ar")} /></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Textarea label={`${t("short_desc")} (EN) *`} rows={3} error={fieldError("short_description")} {...register("short_description")} /><Textarea label={`${t("short_desc")} (AR)`} rows={3} dir="rtl" error={fieldError("short_description_ar")} {...register("short_description_ar")} /></div>
        <Textarea label={`${t("long_desc")} (EN) *`} rows={8} error={fieldError("long_description")} {...register("long_description")} /><p className="-mt-5 text-xs text-eg-muted">{t("long_desc_hint")}</p>
        <Textarea label={`${t("long_desc")} (AR)`} rows={6} dir="rtl" error={fieldError("long_description_ar")} {...register("long_description_ar")} />
        <div><label className="block text-sm font-medium text-eg-text-sub mb-2">{t("genres")}</label><div className="flex flex-wrap gap-2">{GENRES.map((g) => <button key={g} type="button" aria-pressed={genres.includes(g)} onClick={() => toggleGenre(g)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${genres.includes(g) ? "bg-eg-gold text-black" : "bg-eg-surface text-eg-text-sub hover:bg-black/5 dark:hover:bg-white/5"}`}>{g}</button>)}</div>{fieldError("genres") && <p className="mt-1 text-xs text-eg-red">{fieldError("genres")}</p>}</div>
        <div><label className="block text-sm font-medium text-eg-text-sub mb-2">{t("tags")}</label><div className="flex flex-wrap gap-2 mb-2">{tags.map((tag) => <button key={tag} type="button" onClick={() => removeTag(tag)}><Badge variant="gold" className="gap-1 cursor-pointer">{tag} <X size={10} /></Badge></button>)}</div><div className="flex gap-2"><Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder={t("tag_placeholder")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(tagInput); } }} className="flex-1" aria-label={t("tag_placeholder")} /><Button type="button" variant="secondary" size="sm" onClick={() => addTag(tagInput)} aria-label={t("add_tag")}><PlusCircle size={14} /></Button></div>{fieldError("tags") && <p className="mt-1 text-xs text-eg-red">{fieldError("tags")}</p>}</div>
        <fieldset>
          <legend className="block text-sm font-medium text-eg-text-sub mb-2">{t("release_status")}</legend>
          <div role="radiogroup" aria-label={t("release_status")} className="grid grid-cols-2 gap-2">
            {([false, true] as const).map((soon) => (
              <button key={String(soon)} type="button" role="radio" aria-checked={comingSoon === soon} onClick={() => setValue("coming_soon", soon, { shouldDirty: true })}
                className={`rounded-xl border px-4 py-3 text-start transition-colors ${comingSoon === soon ? "border-eg-gold bg-eg-gold/10" : "border-eg-border bg-eg-card hover:bg-black/5 dark:hover:bg-white/5"}`}>
                <span className="block font-semibold text-eg-heading">{t(soon ? "status_coming_soon" : "status_released")}</span>
                <span className="block text-xs text-eg-muted">{t(soon ? "status_coming_soon_hint" : "status_released_hint")}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4"><Input label={`${t("developer_name")} *`} error={fieldError("developer_name")} {...register("developer_name")} /><Input label={t("publisher")} error={fieldError("publisher")} {...register("publisher")} /><Input label={t(comingSoon ? "planned_release_date" : "release_date")} type="date" error={fieldError("release_date")} {...register("release_date")} /></div>
        {isMobile ? (
          <div>
            {/* A mobile game may be on one store or both; at least one link is required. */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Input label={t("google_play_url_label")} placeholder={t("google_play_url_placeholder")} type="url" error={fieldError("google_play_url")} {...register("google_play_url")} /><Input label={t("app_store_url_label")} placeholder={t("app_store_url_placeholder")} type="url" error={fieldError("app_store_url")} {...register("app_store_url")} /></div>
            <p className="mt-1 text-xs text-eg-muted">{t("mobile_links_hint")}</p>
          </div>
        ) : isItch ? (
          <Input label={`${t("itch_url_label")} *`} placeholder={t("itch_url_placeholder")} type="url" error={fieldError("itch_url")} {...register("itch_url")} />
        ) : (
          <div className="grid grid-cols-2 gap-4"><Input label={t("steam_id_label")} placeholder="1234567" error={fieldError("steam_app_id")} {...register("steam_app_id")} /><Input label={t("steam_url")} placeholder={t("steam_url_placeholder")} type="url" error={fieldError("steam_url")} {...register("steam_url")} /></div>
        )}
        <div>
          <label htmlFor="video-link" className="block text-sm font-medium text-eg-text-sub mb-2">{t("videos")}</label>
          {videos.length > 0 && <ul className="mb-2 space-y-1.5">{videos.map((video) => (
            <li key={video.id} className="flex items-center gap-2 border border-eg-border bg-eg-surface px-3 py-2 text-sm">
              <PlayCircle size={15} className="shrink-0 text-eg-gold" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-eg-text">{video.name}</span>
              <span className="shrink-0 text-xs text-eg-muted">{video.youtube_id ? "YouTube" : video.vimeo_id ? "Vimeo" : "Steam"}</span>
              <button type="button" onClick={() => removeVideo(video.id)} aria-label={t("remove_video", { name: video.name })} className="shrink-0 text-eg-muted hover:text-eg-red"><Trash2 size={14} /></button>
            </li>
          ))}</ul>}
          <div className="flex gap-2"><Input id="video-link" type="url" value={videoLink} onChange={(e) => setVideoLink(e.target.value)} placeholder={t("video_placeholder")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addVideoLink(); } }} className="flex-1" /><Button type="button" variant="secondary" size="sm" onClick={addVideoLink} aria-label={t("add_video")}><PlusCircle size={14} /></Button></div>
          <p className="mt-1 text-xs text-eg-muted">{t("video_hint")}</p>
        </div>
        {/* Mobile games have no PC system requirements. */}
        {!isMobile && <div>
          <p className="block text-sm font-medium text-eg-text-sub mb-2">{t("requirements")}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Textarea label={t("requirements_minimum")} rows={6} placeholder={t("requirements_placeholder")} error={fieldError("requirements_minimum")} {...register("requirements_minimum")} /><Textarea label={t("requirements_recommended")} rows={6} placeholder={t("requirements_placeholder")} error={fieldError("requirements_recommended")} {...register("requirements_recommended")} /></div>
          <p className="mt-1 text-xs text-eg-muted">{t("requirements_hint")}</p>
        </div>}
        <div className="flex items-center gap-6"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" className="w-4 h-4 accent-eg-gold" {...register("is_free")} /><span className="text-sm text-eg-text-sub">{t("is_free")}</span></label>{!isFree && <Input label={`${t("price")} (USD)`} type="number" step="0.01" min="0" className="max-w-32" error={fieldError("price_usd")} {...register("price_usd", { valueAsNumber: true })} />}</div>
        <div className="flex gap-3 pt-4 border-t border-eg-border">{!adminEdit && <Button type="button" variant="secondary" size="lg" loading={submitting} disabled={submitting} onClick={handleSubmit((d) => onSubmit(d, true), onInvalid)} className="gap-2"><Save size={16} /> {t("save_draft")}</Button>}<Button type="submit" loading={submitting} disabled={submitting} size="lg" className="flex-1 gap-2"><Send size={16} /> {adminEdit ? t("admin_save") : gameId ? t("update") : t("submit_review")}</Button></div>
      </form>
    </div>
  );
}
