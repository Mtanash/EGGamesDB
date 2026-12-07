import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { GameSubmissionForm } from "@/components/games/GameSubmissionForm";
import { formDataFromGame } from "@/lib/game-form-data";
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
          initialData={formDataFromGame(game)}
        />
      </div>
    </div>
  );
}
