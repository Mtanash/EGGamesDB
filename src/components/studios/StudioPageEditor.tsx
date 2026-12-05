"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { CheckCircle, Clock, ExternalLink, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/utils";
import { StudioFormFields, studioFormErrors, type StudioFormErrors } from "@/components/studios/StudioFormFields";
import {
  EMPTY_STUDIO_FORM,
  studioFormSchema,
  studioToForm,
  toStudioPayload,
  type StudioFormValues,
  type StudioRow,
} from "@/lib/validators/studio";

interface StudioPageEditorProps {
  ownerId: string;
  defaultName: string;
  initialStudio: StudioRow | null;
  /** False until migration 016 adds owner_id/status to public.studios. */
  available: boolean;
}

/**
 * Lets a studio account create and edit its public studio page.
 * New pages, renamed pages and fixed rejected pages wait for an admin;
 * the database trigger (migration 016) enforces that, not this component.
 */
export function StudioPageEditor({ ownerId, defaultName, initialStudio, available }: StudioPageEditorProps) {
  const t = useTranslations("studio_page");
  const ta = useTranslations("admin");
  const supabase = createClient();
  const [studio, setStudio] = useState<StudioRow | null>(initialStudio);
  const [form, setForm] = useState<StudioFormValues>(
    initialStudio ? studioToForm(initialStudio) : { ...EMPTY_STUDIO_FORM, name: defaultName, slug: slugify(defaultName) }
  );
  const [errors, setErrors] = useState<StudioFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  if (!available) {
    return <section className="mt-5 border border-eg-border bg-eg-card p-5 text-sm text-eg-text-sub">{t("unavailable")}</section>;
  }

  const setField = (key: keyof StudioFormValues, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "name" && !studio) next.slug = slugify(value);
      return next;
    });
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = studioFormSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(studioFormErrors(parsed.error.issues, ta("studios.field_invalid")));
      toast.error(ta("studios.form_invalid"));
      return;
    }
    const payload = toStudioPayload(parsed.data);
    setSaving(true);
    const { slug, ...editable } = payload;
    const query = studio
      ? supabase.from("studios").update(editable).eq("id", studio.id).select("*").single()
      : supabase.from("studios").insert({ ...payload, slug, owner_id: ownerId, status: "pending" }).select("*").single();
    const { data, error } = await query;
    setSaving(false);
    if (error) {
      if (error.code === "23505") {
        const message = /name/i.test(error.message) ? t("duplicate_name") : ta("studios.duplicate_slug");
        setErrors((prev) => ({ ...prev, [/name/i.test(error.message) ? "name" : "slug"]: message }));
        toast.error(message);
      } else {
        toast.error(error.message);
      }
      return;
    }
    const saved = data as StudioRow;
    setStudio(saved);
    setForm(studioToForm(saved));
    toast.success(saved.status === "approved" ? t("saved_live") : t("saved_pending"));
  };

  const status = studio?.status ?? null;

  return (
    <section className="mt-5 max-w-3xl space-y-5">
      <div className="border border-eg-border bg-eg-card p-4 sm:p-5">
        <p className="text-[11px] uppercase tracking-[0.14em] text-eg-muted">{t("label")}</p>
        <h2 className="mt-1 font-bold text-eg-heading">{t("title")}</h2>
        <p className="mt-1 text-xs leading-5 text-eg-muted">{t("desc")}</p>
        {status === "pending" && <p className="mt-4 inline-flex items-center gap-2 border border-eg-gold/40 bg-eg-gold/10 px-3 py-2 text-sm text-eg-gold"><Clock size={14} aria-hidden="true" />{t("status_pending")}</p>}
        {status === "approved" && studio && (
          <p className="mt-4 flex flex-wrap items-center gap-3 text-sm text-eg-green">
            <span className="inline-flex items-center gap-2"><CheckCircle size={14} aria-hidden="true" />{t("status_approved")}</span>
            <Link href={`/developers/studio/${studio.slug}`} className="inline-flex items-center gap-1 text-eg-gold hover:underline">{t("view_page")}<ExternalLink size={12} aria-hidden="true" /></Link>
          </p>
        )}
        {status === "rejected" && (
          <div className="mt-4 border border-eg-red/40 bg-eg-red/10 px-3 py-2 text-sm text-red-300">
            <p className="inline-flex items-center gap-2 font-semibold"><XCircle size={14} aria-hidden="true" />{t("status_rejected")}</p>
            {studio?.review_note && <p className="mt-1 text-xs leading-5">{studio.review_note}</p>}
          </div>
        )}
      </div>

      <form onSubmit={save} noValidate className="space-y-5 border border-eg-border bg-eg-card p-4 sm:p-5">
        <StudioFormFields
          form={form}
          errors={errors}
          setField={setField}
          logoFolder={ownerId}
          onUploadingChange={setUploading}
          slugMode={studio ? "readonly" : "edit"}
          allowLogoUrl={false}
        />
        <p className="text-[11px] leading-5 text-eg-muted">{t("review_hint")}</p>
        <Button type="submit" loading={saving} disabled={uploading}>{studio ? t("save") : t("submit")}</Button>
      </form>
    </section>
  );
}
