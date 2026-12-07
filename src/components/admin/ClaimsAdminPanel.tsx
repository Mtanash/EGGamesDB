"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { CheckCircle, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/lib/utils";
import type { GameClaim } from "@/types";

export interface AdminClaimRow extends GameClaim {
  games: { title: string; slug: string; developer_name: string; developer_id: string | null } | null;
  claimant: { username: string; display_name: string | null } | null;
  owner: { username: string; display_name: string | null } | null;
}

interface ClaimsAdminPanelProps {
  initialClaims: AdminClaimRow[];
  tableMissing: boolean;
  locale: string;
}

export function ClaimsAdminPanel({ initialClaims, tableMissing, locale }: ClaimsAdminPanelProps) {
  const t = useTranslations("admin.claims");
  const [claims, setClaims] = useState(initialClaims);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<{ id: string; note: string } | null>(null);

  const review = async (claim: AdminClaimRow, status: "approved" | "rejected", note: string | null) => {
    setBusy(claim.id);
    try {
      const res = await fetch(`/api/admin/claims/${claim.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      const body = (await res.json().catch(() => ({}))) as { claim?: GameClaim; emailSent?: boolean; emailAttempted?: boolean; studioAssigned?: boolean; error?: string };
      if (!res.ok || !body.claim) { toast.error(body.error || t("failed")); return; }
      const reviewed = body.claim;
      setClaims((prev) =>
        prev.map((item) => {
          if (item.id === claim.id) return { ...item, ...reviewed };
          // Approving one claim rejects the other open claims for the same game.
          if (status === "approved" && item.game_id === claim.game_id && item.status === "pending") {
            return { ...item, status: "rejected", review_note: t("auto_rejected") };
          }
          return item;
        })
      );
      setRejecting(null);
      toast.success(status === "approved" ? (body.studioAssigned ? t("approved_with_studio") : t("approved")) : t("rejected"));
      if (body.emailAttempted) {
        if (body.emailSent) toast.success(t("email_sent"));
        else toast.error(t("email_failed"));
      }
    } catch {
      toast.error(t("failed"));
    } finally {
      setBusy(null);
    }
  };

  const name = (person: { username: string; display_name: string | null } | null) => (person ? person.display_name || person.username : null);
  const pending = claims.filter((claim) => claim.status === "pending");
  const done = claims.filter((claim) => claim.status !== "pending");

  if (tableMissing) {
    return <section className="border border-eg-border bg-eg-card p-4 text-sm text-eg-muted sm:p-5">{t("table_missing")}</section>;
  }

  return (
    <div className="space-y-5">
      <section className="border border-eg-gold/40 bg-eg-card p-4 sm:p-5">
        <p className="text-[11px] uppercase tracking-[0.14em] text-eg-gold">{t("label")}</p>
        <h2 className="mt-1 font-bold text-eg-heading">{t("title")}</h2>
        <p className="mt-1 text-xs text-eg-muted">{t("desc")}</p>
        {pending.length === 0 ? (
          <p className="py-8 text-center text-sm text-eg-muted">{t("none")}</p>
        ) : (
          <div className="mt-4 divide-y divide-eg-border">
            {pending.map((claim) => (
              <article key={claim.id} className="space-y-2 py-4 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  {claim.games ? (
                    <Link href={`/games/${claim.games.slug}`} className="text-sm font-semibold text-eg-gold hover:underline">{claim.games.title}</Link>
                  ) : (
                    <span className="text-sm text-eg-muted">{t("game_removed")}</span>
                  )}
                  {claim.games && <span className="text-xs text-eg-muted">{claim.games.developer_name}</span>}
                  <span className="ms-auto text-xs text-eg-muted">{formatDate(claim.created_at, locale)}</span>
                </div>
                <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[140px_1fr]">
                  <dt className="text-eg-muted">{t("claimant")}</dt>
                  <dd className="text-eg-text">{name(claim.claimant) ?? t("unknown")} {claim.claimant && <span className="text-eg-muted">@{claim.claimant.username}</span>}</dd>
                  <dt className="text-eg-muted">{t("email")}</dt>
                  <dd className="text-eg-text" dir="ltr">{claim.contact_email ? <a href={`mailto:${claim.contact_email}`} className="text-eg-blue hover:underline">{claim.contact_email}</a> : "-"}</dd>
                  <dt className="text-eg-muted">{t("role")}</dt>
                  <dd className="text-eg-text">{claim.role_at_studio}</dd>
                  <dt className="text-eg-muted">{t("current_owner")}</dt>
                  <dd className="text-eg-text">{name(claim.owner) ?? t("no_owner")}</dd>
                </dl>
                <p className="whitespace-pre-wrap break-words border border-eg-border bg-eg-darker p-3 text-xs leading-5 text-eg-text-sub">{claim.proof}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="success" size="sm" className="gap-1" loading={busy === claim.id && rejecting?.id !== claim.id} disabled={!claim.games} onClick={() => review(claim, "approved", null)}>
                    <CheckCircle size={13} aria-hidden="true" />{t("approve")}
                  </Button>
                  <Button variant="danger" size="sm" className="gap-1" onClick={() => setRejecting({ id: claim.id, note: "" })}>
                    <XCircle size={13} aria-hidden="true" />{t("reject")}
                  </Button>
                </div>
                {rejecting?.id === claim.id && (
                  <div className="space-y-2 border border-eg-red/40 p-3">
                    <Textarea label={t("reject_note")} rows={3} maxLength={1000} value={rejecting.note} onChange={(event) => setRejecting({ id: claim.id, note: event.target.value })} />
                    <div className="flex flex-wrap gap-2">
                      <Button variant="danger" size="sm" loading={busy === claim.id} onClick={() => { if (!rejecting.note.trim()) { toast.error(t("reason_required")); return; } void review(claim, "rejected", rejecting.note.trim()); }}>{t("reject_send")}</Button>
                      <Button variant="ghost" size="sm" onClick={() => setRejecting(null)}>{t("cancel")}</Button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {done.length > 0 && (
        <section className="border border-eg-border bg-eg-card p-4 sm:p-5">
          <h2 className="font-bold text-eg-heading">{t("history")}</h2>
          <ul className="mt-3 divide-y divide-eg-border">
            {done.map((claim) => (
              <li key={claim.id} className="flex flex-wrap items-center gap-2 py-2.5 text-xs">
                <Badge variant={claim.status === "approved" ? "green" : "red"}>{t(`status.${claim.status}`)}</Badge>
                <span className="text-eg-heading">{claim.games?.title ?? t("game_removed")}</span>
                <span className="text-eg-muted">{name(claim.claimant) ?? t("unknown")}</span>
                {claim.review_note && <span className="text-eg-muted">· {claim.review_note}</span>}
                <span className="ms-auto text-eg-muted">{formatDate(claim.reviewed_at ?? claim.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
