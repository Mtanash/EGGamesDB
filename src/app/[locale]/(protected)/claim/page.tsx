import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { ClaimGameForm, type ClaimableGame, type MyClaim } from "@/components/games/ClaimGameForm";

interface ClaimPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ game?: string }>;
}

export async function generateMetadata({ params }: ClaimPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "claim" });
  return { title: t("title") };
}

export default async function ClaimPage({ params, searchParams }: ClaimPageProps) {
  const { locale } = await params;
  const { game: gameSlug } = await searchParams;
  const t = await getTranslations({ locale, namespace: "claim" });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/login`);

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const isStudio = !!profile && ["contributor", "admin", "super_admin"].includes(profile.role);

  const [{ data: gameRows }, { data: claimRows }] = await Promise.all([
    supabase.from("games").select("id, slug, title, title_ar, developer_name, developer_id").eq("status", "approved").order("title").limit(2000),
    supabase.from("game_claims").select("id, game_id, status, review_note, created_at").eq("claimant_id", user.id).order("created_at", { ascending: false }).limit(50),
  ]);

  const games = ((gameRows ?? []) as (ClaimableGame & { developer_id: string | null })[])
    .filter((game) => game.developer_id !== user.id)
    .map(({ id, slug, title, title_ar, developer_name }) => ({ id, slug, title, title_ar, developer_name }));
  const titles = new Map((gameRows ?? []).map((game) => [game.id, locale === "ar" && game.title_ar ? game.title_ar : game.title]));
  const claims: MyClaim[] = (claimRows ?? []).map((claim) => ({ ...claim, game_title: titles.get(claim.game_id) ?? "" }));
  const preselected = gameSlug ? games.find((game) => game.slug === gameSlug)?.id ?? null : null;

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-black text-eg-heading">{t("title")}</h1>
        <p className="mt-2 text-sm leading-6 text-eg-text-sub">{t("intro")}</p>
        {isStudio ? (
          <ClaimGameForm games={games} claims={claims} preselectedGameId={preselected} locale={locale} />
        ) : (
          <section className="mt-6 border border-eg-border bg-eg-card p-6">
            <h2 className="text-lg font-bold text-eg-heading">{t("studio_required_title")}</h2>
            <p className="mt-2 text-sm text-eg-text-sub">{t("studio_required_desc")}</p>
            <Link href="/profile" className="mt-5 inline-flex rounded bg-eg-gold px-4 py-2 font-semibold text-black">{t("go_profile")}</Link>
          </section>
        )}
      </div>
    </div>
  );
}
