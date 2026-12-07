import type { Game, GameFilters } from "@/types";

/**
 * Safe, static demo catalog.
 *
 * These listings let visitors see the populated storefront design while
 * Supabase has no approved games or is unreachable. They are plain static
 * data: no runtime Steam API fetches, no database reads or writes.
 *
 * - IDs and slugs are prefixed with `demo-` so they can never be confused
 *   with real database rows (whose ids are UUIDs).
 * - `average_rating`, `rating_count`, and `view_count` below are illustrative
 *   sample figures for layout purposes only: they are NOT official Steam
 *   ratings and must never be presented as such.
 * - Media URLs and store links point at public Steam CDN/store pages.
 */

const KNIGHTSHeader = (path: string) => `https://shared.akamai.steamstatic.com${path}?t=1583011915`;

const knightsScreenshots = [
  "ss_2419deb2755cdf9cfaad0a0af178fabe42d81969",
  "ss_d489a75e962018c6c782fe65a6cb5ba45d04221b",
  "ss_2f71ab7fa9cd94fffc4d602cf79805e66af0fde1",
  "ss_f9d619a99e95afa4966bfcfc285e463d3bc234bb",
  "ss_043e0c4e3a8e6f96b9fae82e9f1d0597841d39df",
].map((hash, index) => ({
  id: `demo-knights-of-light-ss-${index}`,
  path_full: KNIGHTSHeader(`/store_item_assets/steam/apps/1159700/${hash}.1920x1080.jpg`),
  path_thumbnail: KNIGHTSHeader(`/store_item_assets/steam/apps/1159700/${hash}.600x338.jpg`),
}));

export const DEMO_GAMES: Game[] = [
  {
    id: "demo-knights-of-light-prologue",
    slug: "demo-knights-of-light-prologue",
    title: "Knights of Light: The Prologue",
    title_ar: "فرسان النور: المقدمة",
    short_description:
      "An action-adventure RPG set around the historic 7th-century Battle of al-Qadisiyyah. Play as two elite brothers, lead troops into large battles, and relive history with fast, tactical combat.",
    short_description_ar:
      "لعبة أكشن ومغامرات وتقمص أدوار تدور حول معركة القادسية التاريخية في القرن السابع. العب بأخوين من نخبة الجنود، وقُد القوات في معارك واسعة، وعِش التاريخ بقتال سريع وتكتيكي.",
    long_description: [
      "<p>Knights of Light: The Prologue by Rumbling Games Studio covers the events leading to the great Battle of al-Qadisiyyah in 7th-century Iraq: the decisive clash that brought down the Sassanian Empire. You play as two elite soldiers who also happen to be brothers, thrust into command when the army commander falls ill.</p>",
      "<p>Qaikaa is a heavy hitter who deals massive damage with brute force, while Aassem is quick and agile with swift attacks. Combat switches between single-character action and army control across wide battlefields, with regions to occupy, resources to manage, and fortifications to build.</p>",
      "<h2>Key features</h2>",
      "<ul><li>Two playable characters with distinct combat styles</li><li>Large-scale battles mixing solo combat and troop command</li><li>Historical 7th-century setting with Sassanian art and architecture</li><li>Region conquest, resource management, and fortifications</li><li>Multiple weapons with strengths against different enemies</li></ul>",
    ].join(""),
    long_description_ar: [
      "<p>فرسان النور: المقدمة من تطوير Rumbling Games Studio تروي الأحداث التي سبقت معركة القادسية الكبرى في العراق في القرن السابع: المعركة الحاسمة التي أسقطت الإمبراطورية الساسانية. تلعب بجنديين من النخبة وهما أخوان، يجدان نفسيهما في قيادة الجيش بعد مرض قائده.</p>",
      "<p>قعقاع مقاتل ثقيل يوجه ضربات مدمرة بقوة غاشمة، بينما عاصم سريع ورشيق بهجمات خاطفة. يتنقل القتال بين المواجهات الفردية وقيادة الجيوش في ساحات واسعة، مع مناطق يجب احتلالها وموارد يجب إدارتها وتحصينات يجب بناؤها.</p>",
      "<h2>أبرز المزايا</h2>",
      "<ul><li>شخصيتان قابلتان للعب بأسلوبي قتال مختلفين</li><li>معارك واسعة تمزج القتال الفردي بقيادة القوات</li><li>حقبة تاريخية من القرن السابع بفن وعمارة ساسانية</li><li>احتلال المناطق وإدارة الموارد وبناء التحصينات</li><li>أسلحة متعددة تتفوق على أنواع مختلفة من الأعداء</li></ul>",
    ].join(""),
    steam_app_id: "1159700",
    steam_url: "https://store.steampowered.com/app/1159700/Knights_of_Light_The_Prologue/",
    header_image: KNIGHTSHeader("/store_item_assets/steam/apps/1159700/header.jpg"),
    capsule_image: KNIGHTSHeader("/store_item_assets/steam/apps/1159700/capsule_616x353.jpg"),
    screenshots: knightsScreenshots,
    videos: [],
    tags: ["Single-player", "Historical", "War", "Story Rich", "Tactical", "Third-Person"],
    genres: ["Action", "Adventure", "RPG"],
    release_date: "2020-02-29",
    coming_soon: false,
    developer_id: "demo-developer",
    developer_name: "Rumbling Games Studio",
    publisher: "Rumbling Games Studio",
    status: "approved",
    rejection_reason: null,
    reviewed_by: null,
    reviewed_at: null,
    spotlight_at: null,
    windows_requirements: {
      minimum: "OS: Windows 7 / Processor: Intel Core i5 3570K / Memory: 8 GB RAM / Graphics: GTX 770 with 2 GB VRAM / Storage: 30 GB available space",
      recommended: "OS: Windows 10 64-bit / Processor: Intel Core i7 / Memory: 16 GB RAM / Graphics: GTX 1060 / Storage: 30 GB available space",
    },
    mac_requirements: null,
    linux_requirements: null,
    is_free: false,
    price_usd: 24.99,
    metacritic_score: null,
    // Sample figures for layout only: not official Steam ratings.
    rating_count: 97,
    average_rating: 8.9,
    view_count: 1275,
    created_at: "2024-06-11T12:00:00.000Z",
    updated_at: "2024-06-11T12:00:00.000Z",
  },
];

const DEMO_IDS = new Set(DEMO_GAMES.map((game) => game.id));
const DEMO_SLUGS = new Set(DEMO_GAMES.map((game) => game.slug));

/** True for demo listings (by id or slug): never true for real DB rows. */
export function isDemoGame(game: Pick<Game, "id" | "slug"> | string): boolean {
  if (typeof game === "string") return DEMO_IDS.has(game) || DEMO_SLUGS.has(game);
  return DEMO_IDS.has(game.id) || DEMO_SLUGS.has(game.slug);
}

/** Find a demo listing by slug. Real slugs never match. */
export function findDemoGame(slug: string): Game | undefined {
  return DEMO_GAMES.find((game) => game.slug === slug);
}

export interface DemoQuery {
  search?: string;
  genre?: string;
  tag?: string;
  sortBy?: GameFilters["sortBy"];
  sortOrder?: GameFilters["sortOrder"];
  page?: number;
  pageSize?: number;
}

function matchesSearch(game: Game, search: string): boolean {
  const haystack = [
    game.title,
    game.title_ar ?? "",
    game.developer_name,
    game.publisher ?? "",
    game.short_description,
    game.short_description_ar ?? "",
    ...game.genres,
    ...game.tags,
  ]
    .join(" ")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

/**
 * Apply the catalog controls (search, genre, tag, sort, pagination) to the
 * static demo list. Mirrors the server-side catalog semantics: newest first
 * by default, nulls last for ratings/release dates.
 */
export function queryDemoGames(query: DemoQuery): { games: Game[]; count: number } {
  const { search, genre, tag, sortBy = "created_at", sortOrder = "desc", page = 1, pageSize = 20 } = query;

  const filtered = DEMO_GAMES.filter(
    (game) =>
      (!search || matchesSearch(game, search)) &&
      (!genre || game.genres.includes(genre)) &&
      (!tag || game.tags.includes(tag))
  );

  const direction = sortOrder === "asc" ? 1 : -1;
  const sorted = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "title":
        return a.title.localeCompare(b.title) * direction;
      case "average_rating":
        return ((a.average_rating || -1) - (b.average_rating || -1)) * direction;
      case "view_count":
        return (a.view_count - b.view_count) * direction;
      case "release_date": {
        const aTime = a.release_date ? Date.parse(a.release_date) : -1;
        const bTime = b.release_date ? Date.parse(b.release_date) : -1;
        return (aTime - bTime) * direction;
      }
      case "created_at":
      default:
        return (Date.parse(a.created_at) - Date.parse(b.created_at)) * direction;
    }
  });

  const safePage = Math.max(1, page);
  return {
    games: sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    count: sorted.length,
  };
}
