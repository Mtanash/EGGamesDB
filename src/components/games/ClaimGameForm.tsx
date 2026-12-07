"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import type { GameClaimStatus } from "@/types";

export interface ClaimableGame {
  id: string;
  slug: string;
  title: string;
  title_ar: string | null;
  developer_name: string;
}

export interface MyClaim {
  id: string;
  game_id: string;
  game_title: string;
  status: GameClaimStatus;
  review_note: string | null;
  created_at: string;
}

interface ClaimGameFormProps {
  games: ClaimableGame[];
  claims: MyClaim[];
  preselectedGameId: string | null;
  locale: string;
}

const ERROR_KEYS = ["studio_required", "already_yours", "already_pending", "too_many_open", "not_found", "invalid"] as const;

export function ClaimGameForm({ games, claims: initialClaims, preselectedGameId, locale }: ClaimGameFormProps) {
  const t = useTranslations("claim");
  const [claims, setClaims] = useState(initialClaims);
  const [gameId, setGameId] = useState<string | null>(preselectedGameId);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [proof, setProof] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);

  const titleOf = (game: ClaimableGame) => (locale === "ar" && game.title_ar ? game.title_ar : game.title);
  const selected = games.find((game) => game.id === gameId) ?? null;
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return games
      .filter((game) => game.title.toLowerCase().includes(q) || (game.title_ar ?? "").includes(q) || game.developer_name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [games, query]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) { toast.error(t("pick_game")); return; }
    if (role.trim().length < 2) { toast.error(t("role_required")); return; }
    if (proof.trim().length < 20) { toast.error(t("proof_too_short")); return; }
    setSubmitting(true);
    try {
      const res = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ game_id: selected.id, role_at_studio: role.trim(), proof: proof.trim() }),
      });
      const body = (await res.json().catch(() => ({}))) as { claim?: { id: string; created_at: string }; error?: string };
      if (!res.ok || !body.claim) {
        const key = ERROR_KEYS.find((k) => k === body.error);
        toast.error(key ? t(`errors.${key}`) : t("errors.failed"));
        return;
      }
      setClaims((prev) => [
        { id: body.claim!.id, game_id: selected.id, game_title: titleOf(selected), status: "pending", review_note: null, created_at: body.claim!.created_at },
        ...prev,
      ]);
      toast.success(t("sent"));
      setGameId(null);
      setRole("");
      setProof("");
    } catch {
      toast.error(t("errors.failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const withdraw = async (claim: MyClaim) => {
    if (!confirm(t("confirm_withdraw"))) return;
    setWithdrawing(claim.id);
    const { error } = await createClient().from("game_claims").delete().eq("id", claim.id).eq("status", "pending");
    setWithdrawing(null);
    if (error) { toast.error(t("errors.failed")); return; }
    setClaims((prev) => prev.filter((item) => item.id !== claim.id));
  };

  return (
    <div className="mt-6 space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4 border border-eg-border bg-eg-card p-4 sm:p-5">
        <div>
          <p className="mb-1.5 block text-xs font-medium text-eg-text-sub">{t("game")}</p>
          {selected ? (
            <div className="flex flex-wrap items-center gap-3 border border-eg-gold/40 bg-eg-gold/5 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-eg-heading">{titleOf(selected)}</p>
                <p className="truncate text-xs text-eg-muted">{selected.developer_name}</p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setGameId(null)}>{t("change")}</Button>
            </div>
          ) : (
            <>
              <Input
                aria-label={t("search_game")}
                placeholder={t("search_game")}
                prefix={<Search size={14} aria-hidden="true" />}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={100}
              />
              {query.trim() && (
                <ul className="mt-1 divide-y divide-eg-border border border-eg-border">
                  {matches.length === 0 ? (
                    <li className="p-3 text-xs text-eg-muted">{t("no_match")}</li>
                  ) : (
                    matches.map((game) => (
                      <li key={game.id}>
                        <button type="button" className="w-full p-3 text-start hover:bg-white/[0.04]" onClick={() => { setGameId(game.id); setQuery(""); }}>
                          <span className="block text-sm text-eg-heading">{titleOf(game)}</span>
                          <span className="block text-xs text-eg-muted">{game.developer_name}</span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </>
          )}
        </div>
        <Input id="claim-role" label={t("role")} placeholder={t("role_placeholder")} value={role} onChange={(event) => setRole(event.target.value)} maxLength={120} required />
        <Textarea id="claim-proof" label={t("proof")} placeholder={t("proof_placeholder")} rows={5} value={proof} onChange={(event) => setProof(event.target.value)} maxLength={2000} required />
        <p className="text-xs leading-5 text-eg-muted">{t("privacy_note")}</p>
        <Button type="submit" loading={submitting}>{t("send")}</Button>
      </form>

      <section className="border border-eg-border bg-eg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-eg-heading">{t("my_claims")}</h2>
        {claims.length === 0 ? (
          <p className="mt-3 text-xs text-eg-muted">{t("no_claims")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-eg-border">
            {claims.map((claim) => (
              <li key={claim.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-eg-heading">{claim.game_title}</p>
                  <p className="text-xs text-eg-muted">{formatDate(claim.created_at, locale)}</p>
                  {claim.status === "rejected" && claim.review_note && <p className="mt-1 text-xs text-red-300">{claim.review_note}</p>}
                </div>
                <Badge variant={claim.status === "approved" ? "green" : claim.status === "rejected" ? "red" : "gold"}>{t(`status.${claim.status}`)}</Badge>
                {claim.status === "pending" && (
                  <Button variant="ghost" size="sm" loading={withdrawing === claim.id} onClick={() => withdraw(claim)}>{t("withdraw")}</Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-eg-muted">
          {t("help_prefix")} <Link href="/contact" className="text-eg-gold hover:underline">{t("help_link")}</Link>
        </p>
      </section>
    </div>
  );
}
