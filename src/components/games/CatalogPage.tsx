import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createPublicClient } from "@/lib/supabase/server";
import { GamesGrid } from "@/components/games/GamesGrid";
import { GameFiltersBar } from "@/components/games/GameFiltersBar";
import { SpotlightBanner } from "@/components/games/SpotlightBanner";
import { DemoNotice } from "@/components/games/DemoNotice";
import { DEMO_GAMES, queryDemoGames } from "@/lib/demo-games";
import type { Game, GameFilters, GamePlatform } from "@/types";
import { SITE_URL } from "@/lib/site";

/**
 * Shared catalog for /games (Steam), /itch (itch.io) and /mobile (Google Play
 * and App Store). The stores are kept apart: every query is filtered by
 * games.platform (migrations 017 and 022).
 */

const PAGE_SIZE = 20;
const SORT_COLUMNS = ["created_at", "title", "average_rating", "view_count", "release_date"] as const satisfies readonly NonNullable<GameFilters["sortBy"]>[];

interface CatalogPageProps {
  locale: string;
  sp: Record<string, string>;
  platform: GamePlatform;
}

export async function CatalogPage({ locale, sp, platform }: CatalogPageProps) {
  const t = await getTranslations({ locale, namespace: "games" });
  // Steam has demo listings and the main store copy; itch.io and mobile have
  // their own titles, a call to action for studios, and an empty state.
  const steam = platform === "steam";
  const copy = platform === "steam" ? null : {
    title: t(`${platform}_title`),
    subtitle: t(`${platform}_subtitle`),
    ctaText: t(`${platform}_cta_text`),
    ctaButton: t(`${platform}_cta_button`),
    devsLink: t(`${platform}_devs_link`),
    empty: t(`${platform}_empty`),
  };

  // URL values are untrusted: sort only by known columns and cap lengths and pages.
  const sortBy = SORT_COLUMNS.find((column) => column === sp.sort) ?? "created_at";
  const text = (value: string | undefined) => value?.trim().slice(0, 64) || undefined;
  const filters: GameFilters = {
    search: text(sp.search),
    genre: text(sp.genre),
    tag: text(sp.tag),
    sortBy,
    sortOrder: "desc",
    page: Math.min(Math.max(Math.trunc(Number(sp.page)) || 1, 1), 500),
    pageSize: PAGE_SIZE,
  };

  // Whether the database holds ANY approved game, independent of the active
  // search/filter. Demo data is used only when the approved catalog is
  // globally empty or unavailable — never to pad filtered-out results.
  let usingDemo = false;
  let spotlightGame: Game | null = null;
  let games: Game[] = [];
  let count = 0;

  try {
    const client = createPublicClient();
    const { count: approvedCount, error } = await client
      .from("games")
      .select("id", { count: "exact", head: true })
      .eq("status", "approved")
      .eq("platform", platform);
    if (error || (approvedCount ?? 0) === 0) {
      // The itch.io and mobile catalogs never show Steam demo listings; they show their empty state instead.
      usingDemo = steam;
    } else {
      try {
        const [{ data: spotlight }, { data: rows, count: total }] = await Promise.all([
          client
            .from("games")
            .select("*")
            .eq("status", "approved")
            .eq("platform", platform)
            .not("spotlight_at", "is", null)
            .order("spotlight_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          (() => {
            let query = client.from("games").select("*", { count: "exact" }).eq("status", "approved").eq("platform", platform);

            if (filters.search) {
              query = query.textSearch("search_vector", filters.search, { type: "websearch" });
            }
            if (filters.genre) {
              query = query.contains("genres", [filters.genre]);
            }
            if (filters.tag) {
              query = query.contains("tags", [filters.tag]);
            }

            return query
              .order(filters.sortBy ?? "created_at", { ascending: filters.sortOrder === "asc" })
              .order(filters.sortBy === "average_rating" ? "rating_count" : "created_at", { ascending: false })
              .order("title", { ascending: true })
              .range(
                ((filters.page ?? 1) - 1) * PAGE_SIZE,
                ((filters.page ?? 1) - 1) * PAGE_SIZE + PAGE_SIZE - 1
              );
          })(),
        ]);
        spotlightGame = (spotlight as Game | null) ?? null;
        games = (rows ?? []) as Game[];
        count = total ?? 0;
      } catch {
        // Supabase became unreachable mid-request: fall back to demos.
        usingDemo = steam;
      }
    }
  } catch {
    usingDemo = steam;
  }

  if (usingDemo) {
    const result = queryDemoGames({
      search: filters.search,
      genre: filters.genre,
      tag: filters.tag,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      page: filters.page,
      pageSize: PAGE_SIZE,
    });
    games = result.games;
    count = result.count;
    if (
      filters.page === 1 &&
      !filters.search &&
      !filters.genre &&
      !filters.tag
    ) {
      spotlightGame = DEMO_GAMES[0];
    }
  }

  const showSpotlight =
    Boolean(spotlightGame) &&
    filters.page === 1 &&
    !filters.search &&
    !filters.genre &&
    !filters.tag;

  const itemListSchema = { "@context": "https://schema.org", "@type": "ItemList", itemListElement: games.filter((game) => !game.slug.startsWith("demo-")).map((game, index) => ({ "@type": "ListItem", position: index + 1, url: `${SITE_URL}/${locale}/games/${game.slug}`, name: locale === "ar" && game.title_ar ? game.title_ar : game.title })) };

  return (
    <div className="pb-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema).replace(/</g, "\\u003c") }} />
      <div className="store-container pt-5">
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[11px] text-eg-muted">
          <Link href="/" className="transition-colors hover:text-eg-blue">
            EGGameDB
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-eg-text-sub">{copy ? copy.title : t("store")}</span>
        </nav>

        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-eg-border pb-3">
          <h1 className="text-xl font-semibold text-eg-heading">{copy ? copy.title : t("explore_title")}</h1>
          <p className="text-xs text-eg-muted">{copy ? copy.subtitle : t("explore_subtitle")}</p>
        </div>

        {copy && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-eg-border bg-eg-surface px-3 py-2.5">
            <p className="text-xs text-eg-text-sub">{copy.ctaText}</p>
            <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/developers#${platform}-developers`}
              className="inline-flex h-8 items-center rounded-sm border border-eg-border px-3 text-xs font-medium text-eg-text transition-colors hover:border-eg-border-strong hover:text-eg-heading"
            >
              {copy.devsLink}
            </Link>
            <Link
              href={`/submit?platform=${platform}`}
              className="inline-flex h-8 items-center rounded-sm bg-eg-blue px-3 text-xs font-medium text-eg-darker transition-colors hover:bg-eg-accent-hover"
            >
              {copy.ctaButton}
            </Link>
            </div>
          </div>
        )}

        {usingDemo && <DemoNotice className="mb-4" />}

        {showSpotlight && <SpotlightBanner game={spotlightGame as Game} locale={locale} />}

        <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-[200px_minmax(0,1fr)]">
          <GameFiltersBar currentFilters={filters} totalCount={count ?? 0} locale={locale} />
          <GamesGrid
            games={(games ?? []) as Game[]}
            locale={locale}
            totalCount={count ?? 0}
            currentPage={filters.page ?? 1}
            pageSize={PAGE_SIZE}
            filters={filters}
            emptyMessage={copy?.empty}
          />
        </div>
      </div>
    </div>
  );
}
