"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { CheckCircle, Eye, Mail, Pencil, Search, Trash2, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Link } from "@/i18n/navigation";
import type { GamePlatform, GameStatus } from "@/types";

export interface AdminGameRow {
  id: string;
  slug: string;
  title: string;
  platform: GamePlatform;
  status: GameStatus;
  developer_name: string;
  header_image: string | null;
  capsule_image: string | null;
  coming_soon: boolean;
  /** An account owns the game, or a claimed studio page matches its developer name. */
  contactable: boolean;
  owned: boolean;
}

type Dialog =
  | { kind: "message"; game: AdminGameRow }
  | { kind: "unpublish"; game: AdminGameRow }
  | { kind: "delete"; game: AdminGameRow }
  | null;

const STATUS_VARIANT: Record<string, "green" | "gold" | "outline" | "default"> = {
  approved: "green",
  pending: "gold",
  rejected: "outline",
  draft: "default",
};

/** Every game on the site, with search and filters, for admins to manage. */
export function AllGamesAdminPanel({ games: initialGames, isSuperAdmin }: { games: AdminGameRow[]; isSuperAdmin: boolean }) {
  const t = useTranslations("admin");
  const [games, setGames] = useState(initialGames);
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<"all" | GamePlatform>("all");
  const [status, setStatus] = useState<"all" | GameStatus>("all");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return games.filter((game) =>
      (platform === "all" || game.platform === platform) &&
      (status === "all" || game.status === status) &&
      (!q || game.title.toLocaleLowerCase().includes(q) || game.developer_name.toLocaleLowerCase().includes(q)));
  }, [games, query, platform, status]);

  const closeDialog = () => { setDialog(null); setSubject(""); setMessage(""); setReason(""); setConfirmText(""); };

  const setGameStatus = async (game: AdminGameRow, next: "approved" | "rejected", note: string | null) => {
    setBusy(`status-${game.id}`);
    try {
      const res = await fetch(`/api/admin/games/${game.id}/review`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next, reason: note }),
      });
      if (!res.ok) { toast.error(t("review_failed")); return; }
      setGames((previous) => previous.map((item) => item.id === game.id ? { ...item, status: next } : item));
      toast.success(next === "approved" ? t("game_approved_toast") : t("game_unpublished_toast"));
      closeDialog();
    } catch { toast.error(t("review_failed")); }
    finally { setBusy(null); }
  };

  const sendMessage = async (game: AdminGameRow) => {
    setBusy(`message-${game.id}`);
    try {
      const res = await fetch(`/api/admin/games/${game.id}/message`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, message }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error === "no_recipient" ? t("message_no_recipient") : res.status === 400 ? t("message_invalid") : t("message_failed"));
        return;
      }
      toast.success(t("message_sent"));
      closeDialog();
    } catch { toast.error(t("message_failed")); }
    finally { setBusy(null); }
  };

  const deleteGame = async (game: AdminGameRow) => {
    setBusy(`delete-${game.id}`);
    try {
      const res = await fetch(`/api/admin/games/${game.id}`, { method: "DELETE" });
      if (!res.ok) { toast.error(t("delete_game_failed")); return; }
      setGames((previous) => previous.filter((item) => item.id !== game.id));
      toast.success(t("game_deleted"));
      closeDialog();
    } catch { toast.error(t("delete_game_failed")); }
    finally { setBusy(null); }
  };

  const selectClass = "h-9 rounded-sm border border-eg-border bg-eg-surface px-2 text-xs text-eg-text";

  return (
    <section className="border border-eg-border bg-eg-card p-4 sm:p-5" aria-labelledby="all-games-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-eg-border pb-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-eg-muted">{t("catalog_label")}</p>
          <h2 id="all-games-title" className="mt-1 font-bold text-eg-heading">{t("all_games_title")}</h2>
          <p className="mt-1 text-xs text-eg-muted">{t("all_games_desc")}</p>
        </div>
        <span className="text-xs text-eg-muted">{t("all_games_count", { shown: visible.length, total: games.length })}</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-eg-muted" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search_games")} aria-label={t("search_games")}
            className="h-9 w-full rounded-sm border border-eg-border bg-eg-surface ps-8 pe-2 text-xs text-eg-text placeholder:text-eg-muted" />
        </div>
        <select value={platform} onChange={(e) => setPlatform(e.target.value as typeof platform)} aria-label={t("filter_platform")} className={selectClass}>
          <option value="all">{t("all_platforms")}</option>
          <option value="steam">Steam</option>
          <option value="itch">itch.io</option>
          <option value="mobile">{t("platform_mobile")}</option>
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label={t("filter_status")} className={selectClass}>
          <option value="all">{t("all_statuses")}</option>
          {(["approved", "pending", "rejected", "draft"] as const).map((value) => <option key={value} value={value}>{t(`game_status.${value}`)}</option>)}
        </select>
      </div>

      {visible.length === 0 ? <p className="py-8 text-center text-sm text-eg-muted">{t("no_games_match")}</p> : (
        <ul className="mt-3 divide-y divide-eg-border">
          {visible.map((game) => {
            const image = game.capsule_image || game.header_image;
            return (
              <li key={game.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <span className="relative h-9 w-[76px] shrink-0 overflow-hidden bg-eg-surface">{image && <Image src={image} alt="" fill sizes="76px" className="object-cover" />}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-eg-heading">{game.title}</p>
                  <p className="truncate text-[11px] text-eg-muted">
                    {game.developer_name} · {game.platform === "itch" ? "itch.io" : game.platform === "mobile" ? t("platform_mobile") : "Steam"} · {game.owned ? t("has_owner") : t("no_owner")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={STATUS_VARIANT[game.status] ?? "default"}>{t(`game_status.${game.status}`)}</Badge>
                  {game.coming_soon && <Badge variant="outline">{t("coming_soon_badge")}</Badge>}
                  {game.status === "approved" && (
                    <Link href={`/games/${game.slug}`} target="_blank" className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs text-eg-text-sub hover:text-eg-heading" aria-label={t("view_game", { title: game.title })}>
                      <Eye size={13} aria-hidden="true" />{t("view")}
                    </Link>
                  )}
                  <Link href={`/admin/games/${game.id}/edit`} className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs text-eg-text-sub hover:text-eg-heading" aria-label={t("edit_game_named", { title: game.title })}>
                    <Pencil size={13} aria-hidden="true" />{t("edit")}
                  </Link>
                  <Button size="sm" variant="ghost" className="gap-1" disabled={!game.contactable} title={game.contactable ? undefined : t("message_no_recipient")}
                    onClick={() => setDialog({ kind: "message", game })}>
                    <Mail size={13} aria-hidden="true" />{t("message_developer")}
                  </Button>
                  {game.status === "approved" ? (
                    <Button size="sm" variant="ghost" className="gap-1 text-eg-gold" onClick={() => setDialog({ kind: "unpublish", game })}>
                      <XCircle size={13} aria-hidden="true" />{t("unpublish")}
                    </Button>
                  ) : game.status !== "draft" && (
                    <Button size="sm" variant="ghost" className="gap-1 text-eg-green" loading={busy === `status-${game.id}`} onClick={() => setGameStatus(game, "approved", null)}>
                      <CheckCircle size={13} aria-hidden="true" />{t("approve")}
                    </Button>
                  )}
                  {isSuperAdmin && (
                    <Button size="sm" variant="ghost" className="gap-1 text-red-400 hover:text-red-300" onClick={() => setDialog({ kind: "delete", game })}>
                      <Trash2 size={13} aria-hidden="true" />{t("delete")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={dialog?.kind === "message"} onClose={closeDialog} title={dialog ? t("message_title", { title: dialog.game.title }) : ""}>
        {dialog?.kind === "message" && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void sendMessage(dialog.game); }}>
            <p className="text-xs text-eg-muted">{t("message_hint")}</p>
            <Input label={t("message_subject")} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} required />
            <Textarea label={t("message_body")} rows={7} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={5000} required />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={closeDialog}>{t("cancel")}</Button>
              <Button type="submit" loading={busy === `message-${dialog.game.id}`} disabled={subject.trim().length < 3 || message.trim().length < 10} className="gap-1.5"><Mail size={14} aria-hidden="true" />{t("send")}</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={dialog?.kind === "unpublish"} onClose={closeDialog} title={dialog ? t("unpublish_title", { title: dialog.game.title }) : ""}>
        {dialog?.kind === "unpublish" && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void setGameStatus(dialog.game, "rejected", reason.trim()); }}>
            <p className="text-xs text-eg-muted">{t("unpublish_hint")}</p>
            <Textarea label={t("unpublish_reason")} rows={4} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} required />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={closeDialog}>{t("cancel")}</Button>
              <Button type="submit" loading={busy === `status-${dialog.game.id}`} disabled={!reason.trim()}>{t("unpublish")}</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={dialog?.kind === "delete"} onClose={closeDialog} title={dialog ? t("delete_game_title", { title: dialog.game.title }) : ""}>
        {dialog?.kind === "delete" && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void deleteGame(dialog.game); }}>
            <p className="text-sm text-eg-text-sub">{t("delete_game_warning")}</p>
            <Input label={t("delete_game_confirm", { title: dialog.game.title })} value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={closeDialog}>{t("cancel")}</Button>
              <Button type="submit" variant="danger" loading={busy === `delete-${dialog.game.id}`} disabled={confirmText.trim() !== dialog.game.title.trim()} className="gap-1.5"><Trash2 size={14} aria-hidden="true" />{t("delete_forever")}</Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
