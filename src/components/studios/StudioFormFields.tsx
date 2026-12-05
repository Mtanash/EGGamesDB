"use client";

import { useState, type ChangeEvent } from "react";
import { useTranslations } from "next-intl";
import { Upload } from "lucide-react";
import toast from "react-hot-toast";
import { Input, Textarea } from "@/components/ui/Input";
import { StudioLogo } from "@/components/studios/StudioLogo";
import { createClient } from "@/lib/supabase/client";
import {
  STUDIO_LINK_KEYS,
  STUDIO_LOGO_MAX_BYTES,
  STUDIO_LOGO_MIME_TYPES,
  type StudioFormValues,
} from "@/lib/validators/studio";

export const STUDIO_LOGO_BUCKET = "studio-logos";
export const STUDIO_LOGO_STORAGE_MARKER = `/storage/v1/object/public/${STUDIO_LOGO_BUCKET}/`;
const LOGO_EXTENSIONS: Record<(typeof STUDIO_LOGO_MIME_TYPES)[number], string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export type StudioFormErrors = Partial<Record<keyof StudioFormValues, string>>;

interface StudioFormFieldsProps {
  form: StudioFormValues;
  errors: StudioFormErrors;
  setField: (key: keyof StudioFormValues, value: string) => void;
  /** Storage folder for logo uploads: the slug for admins, the user id for studio owners. Null blocks uploads. */
  logoFolder: string | null;
  onUploadingChange: (uploading: boolean) => void;
  /** Slug input: editable for admins, read-only or hidden for owners. */
  slugMode: "edit" | "readonly" | "hidden";
  onSlugEdit?: (value: string) => void;
  /** Admins may paste any logo URL; owners only upload. */
  allowLogoUrl: boolean;
}

/** The studio fields shared by Admin > Studios and the studio owner's "Studio page" tab. */
export function StudioFormFields({ form, errors, setField, logoFolder, onUploadingChange, slugMode, onSlugEdit, allowLogoUrl }: StudioFormFieldsProps) {
  const t = useTranslations("admin");
  const supabase = createClient();
  const [uploading, setUploading] = useState(false);
  const sectionTitleClass = "mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-eg-muted";

  const fieldProps = (key: keyof StudioFormValues) => ({
    id: `studio-${key}`,
    value: form[key],
    error: errors[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setField(key, event.target.value),
  });

  const handleLogoFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!(STUDIO_LOGO_MIME_TYPES as readonly string[]).includes(file.type)) { toast.error(t("studios.logo_type_error")); return; }
    if (file.size > STUDIO_LOGO_MAX_BYTES) { toast.error(t("studios.logo_size_error")); return; }
    if (!logoFolder) { toast.error(t("studios.logo_slug_error")); return; }

    const extension = LOGO_EXTENSIONS[file.type as keyof typeof LOGO_EXTENSIONS];
    const path = `${logoFolder}/${Date.now()}.${extension}`;
    setUploading(true);
    onUploadingChange(true);
    const { error } = await supabase.storage.from(STUDIO_LOGO_BUCKET).upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });
    setUploading(false);
    onUploadingChange(false);
    if (error) { toast.error(t("studios.logo_upload_failed", { message: error.message })); return; }
    const { data } = supabase.storage.from(STUDIO_LOGO_BUCKET).getPublicUrl(path);
    setField("logo_url", data.publicUrl);
  };

  return (
    <>
      <div>
        <p className={sectionTitleClass}>{t("studios.section_identity")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label={t("studios.fields.name")} maxLength={120} {...fieldProps("name")} />
          <Input label={t("studios.fields.name_ar")} maxLength={120} dir="rtl" {...fieldProps("name_ar")} />
          {slugMode !== "hidden" && (
            <div>
              <Input
                label={t("studios.fields.slug")}
                maxLength={80}
                dir="ltr"
                readOnly={slugMode === "readonly"}
                {...fieldProps("slug")}
                onChange={(event) => (onSlugEdit ? onSlugEdit(event.target.value) : setField("slug", event.target.value))}
              />
              {!errors.slug && <p className="mt-1 text-[11px] text-eg-muted">{slugMode === "readonly" ? t("studios.slug_locked_hint") : t("studios.slug_hint")}</p>}
            </div>
          )}
          <Input label={t("studios.fields.city")} maxLength={80} {...fieldProps("city")} />
          <Input label={t("studios.fields.founded_year")} inputMode="numeric" maxLength={4} placeholder="2018" dir="ltr" {...fieldProps("founded_year")} />
        </div>
      </div>

      <div>
        <p className={sectionTitleClass}>{t("studios.section_logo")}</p>
        <div className="flex flex-wrap items-start gap-4">
          <StudioLogo name={form.name || form.slug || "?"} logoUrl={form.logo_url || null} className="h-24 w-24 shrink-0" sizes="96px" />
          <div className="min-w-0 flex-1 space-y-2">
            <label className={`inline-flex h-9 cursor-pointer items-center gap-2 border border-eg-border bg-eg-surface px-3 text-[13px] text-eg-text transition-colors hover:border-eg-border-strong ${uploading ? "opacity-60" : ""}`}>
              <Upload size={14} aria-hidden="true" />
              {uploading ? t("studios.uploading") : t("studios.upload_logo")}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={uploading} onChange={handleLogoFile} />
            </label>
            <p className="text-[11px] text-eg-muted">{t("studios.logo_hint")}</p>
            {allowLogoUrl && <Input label={t("studios.fields.logo_url")} dir="ltr" placeholder="https://… or /studios/slug.png" {...fieldProps("logo_url")} />}
            {form.logo_url && <button type="button" onClick={() => setField("logo_url", "")} className="text-xs text-red-400 hover:text-red-300">{t("studios.remove_logo")}</button>}
          </div>
        </div>
      </div>

      <div>
        <p className={sectionTitleClass}>{t("studios.section_about")}</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <Textarea label={t("studios.fields.about")} rows={5} maxLength={3000} {...fieldProps("about")} />
          <Textarea label={t("studios.fields.about_ar")} rows={5} maxLength={3000} dir="rtl" {...fieldProps("about_ar")} />
        </div>
      </div>

      <div>
        <p className={sectionTitleClass}>{t("studios.section_links")}</p>
        <p className="mb-3 text-[11px] text-eg-muted">{t("studios.https_hint")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {STUDIO_LINK_KEYS.map((key) => (
            <Input key={key} label={t(`studios.fields.${key}`)} type="url" inputMode="url" dir="ltr" placeholder="https://" {...fieldProps(key)} />
          ))}
        </div>
      </div>
    </>
  );
}

/** Turns zod issues into per-field messages. */
export function studioFormErrors(issues: { path: PropertyKey[] }[], message: string): StudioFormErrors {
  const next: StudioFormErrors = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !next[key as keyof StudioFormValues]) next[key as keyof StudioFormValues] = message;
  }
  return next;
}
