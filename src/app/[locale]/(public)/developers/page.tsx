import { getTranslations } from "next-intl/server";
import { createPublicClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { StudioLogo } from "@/components/studios/StudioLogo";
import Image from "next/image";
import { buildAlternates } from "@/lib/site";
import { getStudioCatalog, type StudioEntry } from "@/lib/studios";
import type { Game, Profile } from "@/types";

export const dynamic = "force-dynamic";

interface DevelopersPageProps { params: Promise<{ locale: string }> }
type Contributor = Profile & { games: Game[] };

export async function generateMetadata({ params }: DevelopersPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return { title: t("developers_title"), description: t("developers_description"), alternates: buildAlternates(locale, "/developers") };
}

export default async function DevelopersPage({ params }: DevelopersPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "developers" });
  const catalog = await getStudioCatalog();
  const approvedGames: Game[] = catalog.games;

  let profiles: Profile[] = [];
  try {
    const { data } = await createPublicClient().from("profiles").select("*").eq("role", "contributor");
    profiles = (data ?? []) as Profile[];
  } catch {
    profiles = [];
  }

  // Contributor profiles whose display name matches a studio are shown as a badge on
  // that studio card. Other contributors get their own card. Admins never appear here.
  const studioByName = new Map<string, StudioEntry>(catalog.studios.map((studio) => [studio.name.trim().toLocaleLowerCase(), studio]));
  const studioProfile = new Map<string, Profile>();
  const contributors: Contributor[] = profiles.flatMap((profile) => {
    const games = approvedGames.filter((game) => game.developer_id === profile.id);
    if (!games.length) return [];
    // Matches by the account's name, or by the developer name on its games.
    const names = [profile.display_name, ...games.map((game) => game.developer_name)];
    const matchingStudio = names.map((name) => studioByName.get((name || "").trim().toLocaleLowerCase())).find(Boolean);
    if (matchingStudio) {
      studioProfile.set(matchingStudio.slug, profile);
      return [];
    }
    return [{ ...profile, games }];
  });
  contributors.sort((a, b) => b.games.length - a.games.length || (a.display_name || a.username).localeCompare(b.display_name || b.username));

  // Steam studios and itch.io creators are listed apart. A developer with any
  // Steam game belongs to the Steam list; studios with no games yet stay there too.
  const onItchOnly = (games: Game[]) => games.length > 0 && games.every((game) => game.platform === "itch");
  const steamStudios = catalog.studios.filter((studio) => !onItchOnly(studio.games));
  const itchStudios = catalog.studios.filter((studio) => onItchOnly(studio.games));
  const steamContributors = contributors.filter((contributor) => !onItchOnly(contributor.games));
  const itchContributors = contributors.filter((contributor) => onItchOnly(contributor.games));
  const steamCount = steamStudios.length + steamContributors.length;
  const itchCount = itchStudios.length + itchContributors.length;

  const capsuleRow = (games: Game[]) => games.length > 0 && <div className="mt-3 grid grid-cols-3 gap-1.5">{games.slice(0, 3).map((game) => {
    const image = game.capsule_image || game.header_image;
    return <div key={game.id} className="relative aspect-[460/215] overflow-hidden bg-eg-surface">{image && <Image src={image} alt="" fill sizes="120px" className="object-cover" />}</div>;
  })}</div>;

  const studioCard = (studio: StudioEntry) => {
    const displayName = locale === "ar" && studio.name_ar ? studio.name_ar : studio.name;
    const meta = [studio.city, studio.founded_year ? t("founded", { year: studio.founded_year }) : null].filter(Boolean).join(" · ");
    const profile = studioProfile.get(studio.slug);
    return <li key={studio.slug}><Link href={`/developers/studio/${studio.slug}`} className="group flex h-full flex-col border border-eg-border bg-eg-card p-3 transition-colors hover:border-eg-border-strong">
      <div className="flex items-start gap-3">
        <StudioLogo name={studio.name} logoUrl={studio.logo_url} className="h-16 w-16 shrink-0 sm:h-20 sm:w-20" sizes="80px" />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="truncate text-[13px] font-semibold text-eg-heading group-hover:text-eg-gold">{displayName}</p>
          {meta && <p className="mt-0.5 truncate text-[11px] text-eg-text-sub">{meta}</p>}
          <p className="mt-0.5 text-[11px] text-eg-muted">{t("games_count", { count: studio.games.length })}</p>
          {profile && <span className="mt-1 inline-block truncate text-[11px] text-eg-blue">{t("contributor_profile", { name: profile.display_name || profile.username })}</span>}
        </div>
      </div>
      {capsuleRow(studio.games)}
    </Link></li>;
  };

  // Accounts without a studio page get the same card as a studio.
  const contributorCard = (contributor: Contributor) => {
    const name = contributor.display_name || contributor.username;
    return <li key={contributor.id}><Link href={`/developers/${contributor.username}`} className="group flex h-full flex-col border border-eg-border bg-eg-card p-3 transition-colors hover:border-eg-border-strong">
      <div className="flex items-start gap-3">
        <StudioLogo name={name} logoUrl={contributor.avatar_url} className="h-16 w-16 shrink-0 sm:h-20 sm:w-20" sizes="80px" />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="truncate text-[13px] font-semibold text-eg-heading group-hover:text-eg-gold">{name}</p>
          <p className="mt-0.5 truncate text-[11px] text-eg-text-sub">@{contributor.username}</p>
          <p className="mt-0.5 text-[11px] text-eg-muted">{t("games_count", { count: contributor.games.length })}</p>
        </div>
      </div>
      {capsuleRow(contributor.games)}
    </Link></li>;
  };

  const section = (id: string, title: string, hint: string, count: number, studios: StudioEntry[], people: Contributor[]) => <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <div><h2 id={`${id}-title`} className="store-title">{title}</h2><p className="mt-0.5 text-[11px] text-eg-muted">{hint}</p></div>
      <span className="shrink-0 text-[11px] text-eg-muted">{t("developers_count", { count })}</span>
    </div>
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{studios.map(studioCard)}{people.map(contributorCard)}</ul>
  </section>;

  return <div className="pb-4"><div className="store-container pt-5">
    <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[11px] text-eg-muted"><Link href="/" className="transition-colors hover:text-eg-blue">EGGameDB</Link><span aria-hidden="true">/</span><span className="text-eg-text-sub">{t("title")}</span></nav>
    <div className="mb-5 border-b border-eg-border pb-3"><h1 className="text-xl font-semibold text-eg-heading">{t("title")}</h1><p className="mt-1 text-xs text-eg-muted">{t("subtitle")}</p></div>
    {steamCount || itchCount ? <>
      {steamCount > 0 && itchCount > 0 && <nav aria-label={t("jump_label")} className="mb-5 flex flex-wrap gap-2">
        <a href="#steam-developers" className="inline-flex h-8 items-center gap-2 rounded-sm border border-eg-border bg-eg-card px-3 text-xs text-eg-text transition-colors hover:border-eg-border-strong hover:text-eg-heading">{t("steam_title")}<span className="text-eg-muted">{steamCount}</span></a>
        <a href="#itch-developers" className="inline-flex h-8 items-center gap-2 rounded-sm border border-eg-border bg-eg-card px-3 text-xs text-eg-text transition-colors hover:border-eg-border-strong hover:text-eg-heading">{t("itch_title")}<span className="text-eg-muted">{itchCount}</span></a>
      </nav>}
      {steamCount > 0 && section("steam-developers", t("steam_title"), t("steam_hint"), steamCount, steamStudios, steamContributors)}
      {steamCount > 0 && itchCount > 0 && <hr className="my-8 border-eg-border" />}
      {itchCount > 0 && section("itch-developers", t("itch_title"), t("itch_hint"), itchCount, itchStudios, itchContributors)}
    </> : <p className="border border-eg-border bg-eg-card px-4 py-8 text-center text-xs text-eg-muted">{t("empty")}</p>}
  </div></div>;
}
