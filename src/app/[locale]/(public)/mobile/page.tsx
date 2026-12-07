import { getTranslations } from "next-intl/server";
import { CatalogPage } from "@/components/games/CatalogPage";
import { buildAlternates } from "@/lib/site";

export const dynamic = "force-dynamic";

interface MobileGamesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string>>;
}

export async function generateMetadata({ params }: MobileGamesPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return {
    title: t("mobile_title"),
    description: t("mobile_description"),
    alternates: buildAlternates(locale, "/mobile"),
  };
}

/** Mobile catalog (Google Play and App Store), kept separate from Steam (/games) and itch.io (/itch). */
export default async function MobileGamesPage({ params, searchParams }: MobileGamesPageProps) {
  const { locale } = await params;
  return <CatalogPage locale={locale} sp={await searchParams} platform="mobile" />;
}
