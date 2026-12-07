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
import { extractSteamAppId, normalizeItchUrl } from "@/lib/utils";
import { gameSubmissionSchema, type GameSubmissionInput } from "@/lib/validators/game";
import { Sparkles, X, PlusCircle, Send, Save, PlayCircle } from "lucide-react";
import toast from "react-hot-toast";
import Image from "next/image";
import type { GamePlatform, Screenshot, Video } from "@/types";

interface GameSubmissionFormProps {
  /** Prefills "Developer name" with the account's studio name so the game links to its studio page. */
  defaultDeveloperName?: string;
  locale: string;
  /** Which catalog the game goes to. Steam and itch.io games are listed separately. */
  defaultPlatform?: GamePlatform;
  initialData?: Partial<GameSubmissionInput> & { header_image?: string; capsule_image?: string; screenshots?: Screenshot[]; videos?: Video[] };
  gameId?: string;
}

const GENRES = ["Action", "Adventure", "RPG", "Strategy", "Puzzle", "Horror", "Simulation", "Sports", "Indie", "Casual", "Platformer", "Racing", "Fighting", "Educational"];

export function GameSubmissionForm({ locale, initialData, gameId, defaultDeveloperName, defaultPlatform = "steam" }: GameSubmissionFormProps) {
  const t = useTranslations("submission");
  const router = useRouter();
  const [importInput, setImportInput] = useState("");
  const [fetching, setFetching] = useState(false);
  const [videos, setVideos] = useState<Video[]>(initialData?.videos ?? []);
  const [headerImage, setHeaderImage] = useState(initialData?.header_image ?? "");
  const [capsuleImage, setCapsuleImage] = useState(initialData?.capsule_image ?? "");
  const [screenshots, setScreenshots] = useState<Screenshot[]>(initialData?.screenshots ?? []);
  const [tagInput, setTagInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { register, handleSubmit, setValue, setError, setFocus, watch, formState: { errors } } = useForm<GameSubmissionInput>({
    resolver: zodResolver(gameSubmissionSchema) as Resolver<GameSubmissionInput>,
    defaultValues: {
      platform: initialData?.platform ?? defaultPlatform, itch_url: initialData?.itch_url ?? "",
      title: initialData?.title ?? "", title_ar: initialData?.title_ar ?? "",
      short_description: initialData?.short_description ?? "", short_description_ar: initialData?.short_description_ar ?? "",
      long_description: initialData?.long_description ?? "", long_description_ar: initialData?.long_description_ar ?? "",
      steam_app_id: initialData?.steam_app_id ?? "", steam_url: initialData?.steam_url ?? "",
      tags: initialData?.tags ?? [], genres: initialData?.genres ?? [], developer_name: initialData?.developer_name ?? defaultDeveloperName ?? "",
      publisher: initialData?.publisher ?? "", release_date: initialData?.release_date ?? "",
      is_free: initialData?.is_free ?? false, price_usd: initialData?.price_usd ?? undefined,
    },
  });

  const tags = watch("tags") ?? [];
  const genres = watch("genres") ?? [];
  const isFree = watch("is_free");
  const platform = watch("platform");
  const isItch = platform === "itch";

  const choosePlatform = (next: GamePlatform) => {
    if (next === platform) return;
    setValue("platform", next, { shouldValidate: false });
    // Store links and imported media belong to one store; clear them on switch.
    setValue("steam_app_id", ""); setValue("steam_url", ""); setValue("itch_url", "");
    setHeaderImage(""); setCapsuleImage(""); setScreenshots([]); setVideos([]); setImportInput("");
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

  /** Fills the form from fields shared by the Steam and itch.io importers. */
  const applyImport = (d: Record<string, unknown> & { short_description: string }) => {
    setValue("title", String(d.title ?? "")); setValue("short_description", d.short_description.replace(/<[^>]+>/g, ""));
    setValue("long_description", String(d.long_description ?? ""));
    setValue("genres", ((d.genres as string[]) ?? []).slice(0, 5)); setValue("tags", ((d.tags as string[]) ?? []).slice(0, 10));
    setValue("developer_name", String(d.developer_name ?? "") || defaultDeveloperName || "");
    setValue("publisher", (d.publisher as string | null) ?? ""); setValue("is_free", Boolean(d.is_free));
    setValue("price_usd", !d.is_free && typeof d.price_usd === "number" ? d.price_usd : undefined);
    setValue("release_date", (d.release_date as string | null) ?? "");
    setHeaderImage((d.header_image as string | null) ?? ""); setCapsuleImage((d.capsule_image as string | null) ?? "");
    setScreenshots(((d.screenshots as Screenshot[]) ?? []).slice(0, 20));
    setVideos(((d.videos as Video[]) ?? []).slice(0, 10));
  };

  const handleImport = async () => {
    let endpoint: string;
    if (isItch) {
      const itchUrl = normalizeItchUrl(importInput);
      if (!itchUrl) { toast.error(t("invalid_itch")); return; }
      endpoint = `/api/itch?url=${encodeURIComponent(itchUrl)}`;
    } else {
      const appId = extractSteamAppId(importInput);
      if (!appId) { toast.error(t("invalid_steam")); return; }
      endpoint = `/api/steam?id=${appId}`;
    }
    setFetching(true);
    try {
      const res = await fetch(endpoint);
      const json = await res.json();
      if (!res.ok) { toast.error(json.error ?? t(isItch ? "itch_import_error" : "import_error")); return; }
      const d = json.data;
      applyImport(d);
      // An itch.io author is a username; the account's studio name links the game to its studio page.
      if (isItch) { setValue("itch_url", d.itch_url); if (defaultDeveloperName) setValue("developer_name", defaultDeveloperName); }
      else { setValue("steam_app_id", d.steam_app_id); setValue("steam_url", d.steam_url); }
      toast.success(t(isItch ? "itch_import_success" : "import_success"));
    } catch { toast.error(t(isItch ? "itch_import_error" : "import_error")); }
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
        body: JSON.stringify({ ...data, header_image: headerImage || undefined, capsule_image: capsuleImage || undefined, screenshots, videos, draft }),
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
      toast.success(draft ? t("draft_saved") : t("submitted"));
      if (!draft) router.push("/dashboard");
    } catch (err) {
      toast.error(err instanceof TypeError ? t("network_error") : err instanceof Error ? err.message : t("submit_error"));
    } finally { setSubmitting(false); }
  };

  const errorsList = Object.entries(errors).filter(([key]) => key !== "root").map(([key, value]) => <li key={key}>{String(value?.message ?? "")}</li>);
  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="mb-8"><h1 className="text-3xl font-black text-eg-heading mb-2">{t("title")}</h1><p className="text-eg-text-sub">{t("intro")}</p></div>
      <fieldset className="mb-6">
        <legend className="block text-sm font-medium text-eg-text-sub mb-2">{t("platform")}</legend>
        <div role="radiogroup" aria-label={t("platform")} className="grid grid-cols-2 gap-2">
          {(["steam", "itch"] as const).map((option) => (
            <button key={option} type="button" role="radio" aria-checked={platform === option} onClick={() => choosePlatform(option)}
              className={`rounded-xl border px-4 py-3 text-start transition-colors ${platform === option ? "border-eg-gold bg-eg-gold/10" : "border-eg-border bg-eg-card hover:bg-black/5 dark:hover:bg-white/5"}`}>
              <span className="block font-semibold text-eg-heading">{t(option === "steam" ? "platform_steam" : "platform_itch")}</span>
              <span className="block text-xs text-eg-muted">{t(option === "steam" ? "platform_steam_hint" : "platform_itch_hint")}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <motion.div initial={false} animate={{ opacity: 1, y: 0 }} className="border border-eg-border bg-eg-card rounded-2xl p-5 mb-8">
        <div className="flex items-center gap-2 mb-3"><Sparkles size={16} className="text-eg-gold" /><h2 className="font-semibold text-eg-heading">{t(isItch ? "itch_import" : "steam_import")}</h2></div>
        <div className="flex gap-2"><Input value={importInput} onChange={(e) => setImportInput(e.target.value)} placeholder={t(isItch ? "itch_url_placeholder" : "steam_id_placeholder")} aria-label={t(isItch ? "itch_url_label" : "steam_id_label")} className="flex-1" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void handleImport())} /><Button type="button" onClick={handleImport} loading={fetching} className="flex-shrink-0">{t(isItch ? "fetch_itch" : "fetch_steam")}</Button></div>
        <p className="text-xs text-eg-muted mt-2">{t(isItch ? "itch_url_label" : "steam_id_label")}</p>
      </motion.div>
      {headerImage && <div className="relative aspect-video rounded-xl overflow-hidden mb-6"><Image src={headerImage} alt={t("header_preview")} fill className="object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" /></div>}
      {capsuleImage && <div className="relative h-28 w-48 rounded-xl overflow-hidden mb-6"><Image src={capsuleImage} alt={t("capsule_preview")} fill className="object-cover" /></div>}
      {videos.length > 0 && <p className="mb-6 flex items-center gap-2 text-sm text-eg-text-sub"><PlayCircle size={16} className="text-eg-gold" aria-hidden="true" />{t("videos_imported", { count: videos.length })}</p>}
      {screenshots.length > 0 && <div className="flex gap-2 overflow-x-auto pb-2 mb-6">{screenshots.map((s, i) => <div key={s.id ?? i} className="relative w-32 h-20 flex-shrink-0 rounded-lg overflow-hidden"><Image src={s.path_thumbnail} alt={t("screenshot_preview", { index: i + 1 })} fill className="object-cover" /></div>)}</div>}
      <form onSubmit={handleSubmit((data) => onSubmit(data, false), onInvalid)} className="space-y-6">
        {errorsList.length > 0 && <div role="alert" className="border border-eg-red bg-eg-red/10 p-3 text-sm text-red-300"><ul className="list-disc ps-5">{errorsList}</ul></div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Input label={`${t("game_title")} (EN) *`} error={fieldError("title")} {...register("title")} /><Input label={`${t("game_title")} (AR)`} dir="rtl" error={fieldError("title_ar")} {...register("title_ar")} /></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Textarea label={`${t("short_desc")} (EN) *`} rows={3} error={fieldError("short_description")} {...register("short_description")} /><Textarea label={`${t("short_desc")} (AR)`} rows={3} dir="rtl" error={fieldError("short_description_ar")} {...register("short_description_ar")} /></div>
        <Textarea label={`${t("long_desc")} (EN) *`} rows={8} error={fieldError("long_description")} {...register("long_description")} /><p className="-mt-5 text-xs text-eg-muted">{t("long_desc_hint")}</p>
        <Textarea label={`${t("long_desc")} (AR)`} rows={6} dir="rtl" error={fieldError("long_description_ar")} {...register("long_description_ar")} />
        <div><label className="block text-sm font-medium text-eg-text-sub mb-2">{t("genres")}</label><div className="flex flex-wrap gap-2">{GENRES.map((g) => <button key={g} type="button" aria-pressed={genres.includes(g)} onClick={() => toggleGenre(g)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${genres.includes(g) ? "bg-eg-gold text-black" : "bg-eg-surface text-eg-text-sub hover:bg-black/5 dark:hover:bg-white/5"}`}>{g}</button>)}</div>{fieldError("genres") && <p className="mt-1 text-xs text-eg-red">{fieldError("genres")}</p>}</div>
        <div><label className="block text-sm font-medium text-eg-text-sub mb-2">{t("tags")}</label><div className="flex flex-wrap gap-2 mb-2">{tags.map((tag) => <button key={tag} type="button" onClick={() => removeTag(tag)}><Badge variant="gold" className="gap-1 cursor-pointer">{tag} <X size={10} /></Badge></button>)}</div><div className="flex gap-2"><Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder={t("tag_placeholder")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(tagInput); } }} className="flex-1" aria-label={t("tag_placeholder")} /><Button type="button" variant="secondary" size="sm" onClick={() => addTag(tagInput)} aria-label={t("add_tag")}><PlusCircle size={14} /></Button></div>{fieldError("tags") && <p className="mt-1 text-xs text-eg-red">{fieldError("tags")}</p>}</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4"><Input label={`${t("developer_name")} *`} error={fieldError("developer_name")} {...register("developer_name")} /><Input label={t("publisher")} error={fieldError("publisher")} {...register("publisher")} /><Input label={t("release_date")} type="date" error={fieldError("release_date")} {...register("release_date")} /></div>
        {isItch ? (
          <Input label={`${t("itch_url_label")} *`} placeholder={t("itch_url_placeholder")} type="url" error={fieldError("itch_url")} {...register("itch_url")} />
        ) : (
          <div className="grid grid-cols-2 gap-4"><Input label={t("steam_id_label")} placeholder="1234567" error={fieldError("steam_app_id")} {...register("steam_app_id")} /><Input label={t("steam_url")} placeholder={t("steam_url_placeholder")} type="url" error={fieldError("steam_url")} {...register("steam_url")} /></div>
        )}
        <div className="flex items-center gap-6"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" className="w-4 h-4 accent-eg-gold" {...register("is_free")} /><span className="text-sm text-eg-text-sub">{t("is_free")}</span></label>{!isFree && <Input label={`${t("price")} (USD)`} type="number" step="0.01" min="0" className="max-w-32" error={fieldError("price_usd")} {...register("price_usd", { valueAsNumber: true })} />}</div>
        <div className="flex gap-3 pt-4 border-t border-eg-border"><Button type="button" variant="secondary" loading={submitting} disabled={submitting} onClick={handleSubmit((d) => onSubmit(d, true), onInvalid)} className="gap-2"><Save size={16} /> {t("save_draft")}</Button><Button type="submit" loading={submitting} disabled={submitting} size="lg" className="flex-1 gap-2"><Send size={16} /> {gameId ? t("update") : t("submit_review")}</Button></div>
      </form>
    </div>
  );
}
