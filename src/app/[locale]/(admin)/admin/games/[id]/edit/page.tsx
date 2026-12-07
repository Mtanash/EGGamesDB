import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { GameSubmissionForm } from "@/components/games/GameSubmissionForm";
import { htmlToText } from "@/lib/utils";
import type { Game } from "@/types";

interface AdminEditGamePageProps {
  params: Promise<{ locale: string; id: string }>;
}

export async function generateMetadata({ params }: AdminEditGamePageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin" });
  return { title: t("edit_game") };
}

/** Admins edit any game, whatever its status or owner. Saving keeps its status. */
export default async function AdminEditGamePage({ params }: AdminEditGamePageProps) {
  const { locale, id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/login`);
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["admin", "super_admin"].includes(profile.role)) redirect(`/${locale}`);

  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await supabase.from("games").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const game = data as Game;
  const t = await getTranslations({ locale, namespace: "admin" });

  return (
    <div className="min-h-screen">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <Link href="/admin" className="mb-4 inline-block text-xs text-eg-muted hover:text-eg-gold">← {t("back_to_admin")}</Link>
        <GameSubmissionForm
          locale={locale}
          gameId={game.id}
          adminEdit
          defaultPlatform={game.platform ?? "steam"}
          initialData={{
            platform: game.platform ?? "steam",
            itch_url: game.itch_url ?? "",
            google_play_url: game.google_play_url ?? "",
            app_store_url: game.app_store_url ?? "",
            title: game.title,
            title_ar: game.title_ar ?? "",
            short_description: game.short_description ?? "",
            short_description_ar: game.short_description_ar ?? "",
            long_description: game.long_description ?? "",
            long_description_ar: game.long_description_ar ?? "",
            steam_app_id: game.steam_app_id ?? "",
            steam_url: game.steam_url ?? "",
            tags: game.tags ?? [],
            genres: game.genres ?? [],
            developer_name: game.developer_name,
            publisher: game.publisher ?? "",
            release_date: game.release_date ?? "",
            coming_soon: game.coming_soon ?? false,
            is_free: game.is_free,
            price_usd: game.price_usd ?? undefined,
            header_image: game.header_image ?? undefined,
            capsule_image: game.capsule_image ?? undefined,
            screenshots: game.screenshots ?? [],
            videos: game.videos ?? [],
            requirements_minimum: htmlToText(game.windows_requirements?.minimum),
            requirements_recommended: htmlToText(game.windows_requirements?.recommended),
            mac_requirements: game.mac_requirements,
            linux_requirements: game.linux_requirements,
          }}
        />
      </div>
    </div>
  );
}
