"use client";

import { useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { Heart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { GameCard } from "@/components/games/GameCard";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/utils";
import type { Game } from "@/types";

export interface WishlistItem {
  added_at: string;
  game: Game;
}

interface WishlistSectionProps {
  profileId: string;
  items: WishlistItem[];
  onItemsChange: (items: WishlistItem[]) => void;
  /** False until migration 009 (wishlists table) is applied. */
  available: boolean;
  locale: string;
}

/** Wishlist tab body, shared by player and studio profiles. */
export function WishlistSection({ profileId, items, onItemsChange, available, locale }: WishlistSectionProps) {
  const tw = useTranslations("wishlist");
  const supabase = createClient();
  const titleOf = (game: Pick<Game, "title" | "title_ar">) =>
    locale === "ar" && game.title_ar ? game.title_ar : game.title;

  const removeFromWishlist = async (gameId: string) => {
    const previous = items;
    onItemsChange(items.filter((item) => item.game.id !== gameId));
    const { error } = await supabase
      .from("wishlists")
      .delete()
      .eq("user_id", profileId)
      .eq("game_id", gameId);
    if (error) {
      onItemsChange(previous);
      toast.error(tw("error"));
      return;
    }
    toast.success(tw("removed_toast"));
  };

  return (
    <section className="mt-5">
      <div className="mb-4">
        <p className="text-[11px] uppercase tracking-[0.14em] text-eg-muted">{tw("section_label")}</p>
        <h2 className="mt-1 font-bold text-eg-heading">{tw("section_title")}</h2>
      </div>

      {!available ? (
        <div className="flex flex-col items-center border border-eg-border px-4 py-12 text-center">
          <Heart size={32} className="mb-3 text-eg-muted" aria-hidden="true" />
          <p className="font-semibold text-eg-heading">{tw("coming_soon_title")}</p>
          <p className="mt-2 max-w-sm text-xs leading-5 text-eg-muted">{tw("coming_soon_desc")}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center border border-eg-border px-4 py-12 text-center">
          <Heart size={32} className="mb-3 text-eg-muted" aria-hidden="true" />
          <p className="font-semibold text-eg-heading">{tw("empty_title")}</p>
          <p className="mt-2 max-w-sm text-xs leading-5 text-eg-muted">{tw("empty_desc")}</p>
          <Link href="/store" className="mt-5">
            <Button size="sm">{tw("browse_store")}</Button>
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.game.id} className="relative">
              <GameCard game={item.game} locale={locale} />
              <button
                type="button"
                onClick={() => removeFromWishlist(item.game.id)}
                aria-label={tw("remove_label", { title: titleOf(item.game) })}
                className="absolute end-2 top-2 z-10 inline-flex min-h-8 items-center gap-1 border border-eg-border bg-eg-darker/90 px-2 text-[11px] text-eg-text-sub transition-colors hover:border-red-400/60 hover:text-red-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-eg-gold"
              >
                <Trash2 size={12} aria-hidden="true" />
                {tw("remove")}
              </button>
              <p className="mt-1 text-[11px] text-eg-muted">
                {tw("added_on", { date: formatDate(item.added_at, locale) })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
