"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle, Eye, Pencil, Plus, Trash2, X, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { StudioFormFields, studioFormErrors, STUDIO_LOGO_BUCKET, STUDIO_LOGO_STORAGE_MARKER, type StudioFormErrors } from "@/components/studios/StudioFormFields";
import { StudioLogo } from "@/components/studios/StudioLogo";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/utils";
import {
  EMPTY_STUDIO_FORM,
  studioFormSchema,
  studioKey,
  studioToForm,
  toStudioPayload,
  type StudioFormValues,
  type StudioRow,
} from "@/lib/validators/studio";

const LOGO_BUCKET = STUDIO_LOGO_BUCKET;
const STORAGE_MARKER = STUDIO_LOGO_STORAGE_MARKER;
type FormErrors = StudioFormErrors;
type EditState = { mode: "new" } | { mode: "edit"; row: StudioRow } | null;

interface StudiosAdminPanelProps {
  initialStudios: StudioRow[];
  tableMissing: boolean;
  initialGameCounts: Record<string, number>;
  initialSuggestions: string[];
  locale: string;
}

export function StudiosAdminPanel({ initialStudios, tableMissing, initialGameCounts, initialSuggestions, locale }: StudiosAdminPanelProps) {
  const t = useTranslations("admin");
  const supabase = createClient();
  const [studios, setStudios] = useState<StudioRow[]>(initialStudios);
  const [gameCounts] = useState<Record<string, number>>(initialGameCounts);
  const [suggestions, setSuggestions] = useState<string[]>(initialSuggestions);
  const [editing, setEditing] = useState<EditState>(null);
  const [form, setForm] = useState<StudioFormValues>(EMPTY_STUDIO_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<{ row: StudioRow; note: string } | null>(null);

  if (tableMissing) {
    return (
      <section className="border border-eg-gold/40 bg-eg-card p-4 sm:p-5">
        <p className="text-[11px] uppercase tracking-[0.14em] text-eg-gold">{t("studios.title")}</p>
        <h2 className="mt-1 font-bold text-eg-heading">{t("studios.table_missing_title")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-eg-text-sub">{t("studios.table_missing_desc")}</p>
      </section>
    );
  }

  const openNew = (prefill = "") => {
    setEditing({ mode: "new" });
    setForm({ ...EMPTY_STUDIO_FORM, name: prefill, slug: prefill ? slugify(prefill) : "" });
    setSlugTouched(false);
    setErrors({});
  };

  const openEdit = (row: StudioRow) => {
    setEditing({ mode: "edit", row });
    setForm(studioToForm(row));
    setSlugTouched(true);
    setErrors({});
  };

  const closeForm = () => {
    setEditing(null);
    setErrors({});
  };

  const setField = (key: keyof StudioFormValues, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "name" && !slugTouched && editing?.mode === "new") next.slug = slugify(value);
      return next;
    });
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const parsed = studioFormSchema.safeParse(form);
    if (!parsed.success) {
      const next: FormErrors = studioFormErrors(parsed.error.issues, t("studios.field_invalid"));
      setErrors(next);
      toast.error(t("studios.form_invalid"));
      return;
    }

    const payload = toStudioPayload(parsed.data);
    setSaving(true);
    const query = editing.mode === "new"
      ? supabase.from("studios").insert(payload).select("*").single()
      : supabase.from("studios").update(payload).eq("id", editing.row.id).select("*").single();
    const { data, error } = await query;
    setSaving(false);

    if (error) {
      if (error.code === "23505") {
        setErrors((prev) => ({ ...prev, slug: t("studios.duplicate_slug") }));
        toast.error(t("studios.duplicate_slug"));
      } else {
        toast.error(error.message);
      }
      return;
    }

    const saved = data as StudioRow;
    if (editing.mode === "edit") {
      const previous = editing.row.logo_url;
      if (previous && previous !== saved.logo_url && previous.includes(STORAGE_MARKER)) {
        // Best effort: remove the replaced upload from the bucket.
        const oldPath = decodeURIComponent(previous.split(STORAGE_MARKER)[1] ?? "");
        if (oldPath) void supabase.storage.from(LOGO_BUCKET).remove([oldPath]);
      }
      setStudios((prev) => prev.map((row) => (row.id === saved.id ? saved : row)).sort((a, b) => a.name.localeCompare(b.name)));
    } else {
      setStudios((prev) => [...prev, saved].sort((a, b) => a.name.localeCompare(b.name)));
      setSuggestions((prev) => prev.filter((name) => studioKey(name) !== studioKey(saved.name)));
    }
    toast.success(t("studios.saved"));
    closeForm();
  };

  const review = async (row: StudioRow, status: "approved" | "rejected", note: string | null) => {
    setReviewingId(row.id);
    let body: { studio?: StudioRow; emailSent?: boolean; emailAttempted?: boolean; error?: string } = {};
    try {
      const res = await fetch(`/api/admin/studios/${row.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      body = await res.json().catch(() => ({}));
      if (!res.ok || !body.studio) throw new Error(body.error || t("studios.review_failed"));
    } catch (error) {
      setReviewingId(null);
      toast.error(error instanceof Error ? error.message : t("studios.review_failed"));
      return;
    }
    setReviewingId(null);
    const saved = body.studio;
    setStudios((prev) => prev.map((item) => (item.id === row.id ? saved : item)));
    setRejecting(null);
    toast.success(status === "approved" ? t("studios.approved_toast") : t("studios.rejected_toast"));
    if (body.emailAttempted) {
      if (body.emailSent) toast.success(t("studios.email_sent"));
      else toast.error(t("studios.email_failed"));
    }
  };

  const handleDelete = async (row: StudioRow) => {
    if (!confirm(t("studios.confirm_delete"))) return;
    setDeletingId(row.id);
    const { error } = await supabase.from("studios").delete().eq("id", row.id);
    setDeletingId(null);
    if (error) { toast.error(error.message); return; }
    setStudios((prev) => prev.filter((item) => item.id !== row.id));
    if (editing?.mode === "edit" && editing.row.id === row.id) closeForm();
    toast.success(t("studios.deleted"));
  };

  const sectionClass = "border border-eg-border bg-eg-card p-4 sm:p-5";

  return (
    <div className="space-y-5">
      {studios.some((row) => row.status === "pending") && (
        <section className="border border-eg-gold/40 bg-eg-card p-4 sm:p-5">
          <p className="text-[11px] uppercase tracking-[0.14em] text-eg-gold">{t("studios.review_label")}</p>
          <h2 className="mt-1 font-bold text-eg-heading">{t("studios.review_title")}</h2>
          <p className="mt-1 text-xs text-eg-muted">{t("studios.review_desc")}</p>
          <div className="mt-4 divide-y divide-eg-border">
            {studios.filter((row) => row.status === "pending").map((row) => (
              <article key={row.id} className="py-3 first:pt-0">
                <div className="flex flex-wrap items-center gap-3">
                  <StudioLogo name={row.name} logoUrl={row.logo_url} className="h-12 w-12 shrink-0" sizes="48px" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-eg-heading">{row.name}{row.name_ar ? ` · ${row.name_ar}` : ""}</p>
                    <p className="truncate text-xs text-eg-muted" dir="ltr">/{row.slug}{row.city ? ` · ${row.city}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" className="gap-1" onClick={() => openEdit(row)}><Eye size={13} aria-hidden="true" />{t("studios.inspect")}</Button>
                    <Button variant="success" size="sm" className="gap-1" loading={reviewingId === row.id} onClick={() => review(row, "approved", null)}><CheckCircle size={13} aria-hidden="true" />{t("approve")}</Button>
                    <Button variant="danger" size="sm" className="gap-1" onClick={() => setRejecting({ row, note: "" })}><XCircle size={13} aria-hidden="true" />{t("reject")}</Button>
                  </div>
                </div>
                {row.about && <p className="mt-2 line-clamp-3 text-xs leading-5 text-eg-text-sub">{row.about}</p>}
                {rejecting?.row.id === row.id && (
                  <div className="mt-3 space-y-2 border border-eg-red/40 p-3">
                    <Textarea label={t("studios.reject_note")} rows={3} maxLength={1000} value={rejecting.note} onChange={(event) => setRejecting({ row, note: event.target.value })} />
                    <div className="flex flex-wrap gap-2">
                      <Button variant="danger" size="sm" loading={reviewingId === row.id} onClick={() => { if (!rejecting.note.trim()) { toast.error(t("reason_required")); return; } void review(row, "rejected", rejecting.note.trim()); }}>{t("studios.reject_send")}</Button>
                      <Button variant="ghost" size="sm" onClick={() => setRejecting(null)}>{t("studios.cancel")}</Button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className={sectionClass}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-eg-border pb-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-eg-muted">{t("studios.title")}</p>
            <h2 className="mt-1 font-bold text-eg-heading">{t("studios.title")}</h2>
            <p className="mt-1 text-xs text-eg-muted">{t("studios.desc")}</p>
          </div>
          {!editing && <Button size="sm" variant="secondary" className="gap-1" onClick={() => openNew()}><Plus size={14} aria-hidden="true" />{t("studios.add")}</Button>}
        </div>

        {editing && (
          <form onSubmit={handleSave} noValidate className="mt-4 space-y-5 border border-eg-gold/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold text-eg-heading">{editing.mode === "new" ? t("studios.creating") : t("studios.editing", { name: editing.row.name })}</h3>
              <button type="button" onClick={closeForm} className="text-eg-muted hover:text-eg-heading" aria-label={t("studios.cancel")}><X size={16} aria-hidden="true" /></button>
            </div>

            <StudioFormFields
              form={form}
              errors={errors}
              setField={setField}
              logoFolder={studioFormSchema.shape.slug.safeParse(form.slug).success ? form.slug : null}
              onUploadingChange={setUploading}
              slugMode="edit"
              onSlugEdit={(value) => { setSlugTouched(true); setField("slug", value); }}
              allowLogoUrl
            />

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={closeForm}>{t("studios.cancel")}</Button>
              <Button type="submit" loading={saving} disabled={uploading}>{t("studios.save")}</Button>
            </div>
          </form>
        )}

        <div className="mt-4 divide-y divide-eg-border">
          {studios.length === 0 && <p className="py-8 text-center text-sm text-eg-muted">{t("studios.empty")}</p>}
          {studios.map((row) => {
            const count = gameCounts[studioKey(row.name)] ?? 0;
            return (
              <div key={row.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                <StudioLogo name={row.name} logoUrl={row.logo_url} className="h-12 w-12 shrink-0" sizes="48px" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-eg-heading"><span className="truncate">{locale === "ar" && row.name_ar ? row.name_ar : row.name}</span>{row.status && row.status !== "approved" && <Badge variant={row.status === "pending" ? "gold" : "red"}>{t(`studios.status.${row.status}`)}</Badge>}{row.owner_id && <Badge variant="outline">{t("studios.owned")}</Badge>}</p>
                  <p className="truncate text-xs text-eg-muted" dir="ltr">/{row.slug} · {t("studios.games_count", { count })}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/developers/studio/${row.slug}`}><Button variant="ghost" size="sm" className="gap-1"><Eye size={13} aria-hidden="true" />{t("studios.view")}</Button></Link>
                  <Button variant="secondary" size="sm" className="gap-1" onClick={() => openEdit(row)}><Pencil size={13} aria-hidden="true" />{t("studios.edit")}</Button>
                  <Button variant="ghost" size="sm" className="gap-1 text-red-400 hover:text-red-300" loading={deletingId === row.id} onClick={() => handleDelete(row)}><Trash2 size={13} aria-hidden="true" />{t("studios.delete")}</Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className={sectionClass}>
        <p className="text-[11px] uppercase tracking-[0.14em] text-eg-muted">{t("studios.suggestions_title")}</p>
        <p className="mt-1 text-xs text-eg-muted">{t("studios.suggestions_desc")}</p>
        {suggestions.length === 0 ? <p className="py-5 text-sm text-eg-muted">{t("studios.no_suggestions")}</p> : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((name) => (
              <li key={name}>
                <button type="button" onClick={() => openNew(name)} className="inline-flex h-8 items-center gap-1.5 border border-eg-border bg-eg-surface px-2.5 text-xs text-eg-text transition-colors hover:border-eg-gold/50 hover:text-eg-heading">
                  <Plus size={12} aria-hidden="true" />
                  <span>{name}</span>
                  <span className="text-eg-gold">{t("studios.suggestion_add")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
