import { getTranslations } from "next-intl/server";
import { CatalogPage } from "@/components/games/CatalogPage";
import { buildAlternates } from "@/lib/site";

export const dynamic = "force-dynamic";

interface ItchGamesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string>>;
}

export async function generateMetadata({ params }: ItchGamesPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return {
    title: t("itch_title"),
    description: t("itch_description"),
    alternates: buildAlternates(locale, "/itch"),
  };
}

/** itch.io catalog, kept separate from the Steam catalog on /games. */
export default async function ItchGamesPage({ params, searchParams }: ItchGamesPageProps) {
  const { locale } = await params;
  return <CatalogPage locale={locale} sp={await searchParams} platform="itch" />;
}
