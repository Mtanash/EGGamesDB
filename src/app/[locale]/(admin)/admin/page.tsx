import { createClient } from "@/lib/supabase/server";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { redirect } from "next/navigation";
import { studioKey, type StudioRow } from "@/lib/validators/studio";
import type { AdminClaimRow } from "@/components/admin/ClaimsAdminPanel";
import type { AdminGameRow } from "@/components/admin/AllGamesAdminPanel";

interface AdminPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminPage({ params }: AdminPageProps) {
  const { locale } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/login`);

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["admin", "super_admin"].includes(profile.role)) redirect(`/${locale}`);

  const [
    { count: totalGames },
    { count: pendingGames },
    { count: approvedGames },
    { count: totalUsers },
    { count: totalReviews },
    { count: openReports },
    { data: pendingGamesList },
    { data: recentUsers },
    { data: approvedGamesList },
    { data: spotlightGame },
    { data: contactMessages },
    { data: allReviews },
  ] = await Promise.all([
    supabase.from("games").select("*", { count: "exact", head: true }),
    supabase.from("games").select("*", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("games").select("*", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("profiles").select("*", { count: "exact", head: true }),
    supabase.from("game_reviews").select("*", { count: "exact", head: true }),
    supabase.from("reports").select("*", { count: "exact", head: true }).eq("status", "open"),
    supabase.from("games").select("*, profiles!games_developer_id_fkey(username, display_name)").eq("status", "pending").order("created_at", { ascending: false }).limit(10),
    supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(10),
    supabase.from("games").select("*").eq("status", "approved").order("created_at", { ascending: false }).limit(50),
    supabase.from("games").select("*").eq("status", "approved").not("spotlight_at", "is", null).order("spotlight_at", { ascending: false }).limit(1).single(),
    supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(50),
    supabase.from("game_reviews").select("*, profiles!game_reviews_user_id_fkey(username, display_name), games!game_reviews_game_id_fkey(title, slug)").order("created_at", { ascending: false }).limit(50),
  ]);

  const { data: reportRows, error: reportsError } = await supabase
    .from("reports")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  const reportUsers = [...new Set((reportRows ?? []).map((report) => report.reporter_id))];
  const reportGameIds = [...new Set((reportRows ?? []).filter((report) => report.target_type === "game").map((report) => report.target_id))];
  const [{ data: reporterProfiles }, { data: reportGames }] = await Promise.all([
    reportUsers.length ? supabase.from("profiles").select("id, username, display_name").in("id", reportUsers) : Promise.resolve({ data: [] }),
    reportGameIds.length ? supabase.from("games").select("id, slug, title, title_ar").in("id", reportGameIds) : Promise.resolve({ data: [] }),
  ]);
  const reportersById = new Map((reporterProfiles ?? []).map((reporter) => [reporter.id, reporter]));
  const gamesById = new Map((reportGames ?? []).map((game) => [game.id, game]));
  const reports = (reportRows ?? []).map((report) => ({
    ...report,
    profiles: reportersById.get(report.reporter_id),
    games: gamesById.get(report.target_id) ?? null,
  }));

  // Studios (migration 008). A missing table is reported as a notice in the panel.
  const { data: studioRows, error: studioError } = await supabase.from("studios").select("*").order("name");
  const { data: approvedDevelopers } = await supabase.from("games").select("developer_name").eq("status", "approved");
  const registeredKeys = new Set(((studioRows ?? []) as StudioRow[]).map((row) => studioKey(row.name)));
  const studioGameCounts: Record<string, number> = {};
  const unregistered = new Map<string, { name: string; count: number }>();
  for (const game of (approvedDevelopers ?? []) as { developer_name: string | null }[]) {
    const name = game.developer_name?.trim();
    if (!name) continue;
    const key = studioKey(name);
    studioGameCounts[key] = (studioGameCounts[key] ?? 0) + 1;
    if (!registeredKeys.has(key)) {
      const entry = unregistered.get(key) ?? { name, count: 0 };
      entry.count += 1;
      unregistered.set(key, entry);
    }
  }
  const studioSuggestions = [...unregistered.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map((entry) => entry.name);

  // Game claims (migration 017). A missing table is reported as a notice in the panel.
  const { data: claimRows, error: claimsError } = await supabase
    .from("game_claims")
    .select("*, games(title, slug, developer_name, developer_id), claimant:profiles!game_claims_claimant_id_fkey(username, display_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  const ownerIds = [...new Set((claimRows ?? []).map((row) => row.games?.developer_id).filter((id): id is string => !!id))];
  const { data: ownerProfiles } = ownerIds.length
    ? await supabase.from("profiles").select("id, username, display_name").in("id", ownerIds)
    : { data: [] as { id: string; username: string; display_name: string | null }[] };
  const ownersById = new Map((ownerProfiles ?? []).map((owner) => [owner.id, owner]));
  const claims = ((claimRows ?? []) as Omit<AdminClaimRow, "owner">[]).map((row) => ({
    ...row,
    owner: row.games?.developer_id ? ownersById.get(row.games.developer_id) ?? null : null,
  }));

  // Every game for the "All games" panel. A game can be messaged when an account
  // owns it or a claimed studio page matches its developer name.
  const { data: catalogRows } = await supabase
    .from("games")
    .select("id, slug, title, platform, status, developer_name, developer_id, header_image, capsule_image, coming_soon, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);
  const ownedStudios = new Set(((studioRows ?? []) as StudioRow[]).filter((row) => row.owner_id).map((row) => studioKey(row.name)));
  const allGames: AdminGameRow[] = (catalogRows ?? []).map((game) => ({
    id: game.id,
    slug: game.slug,
    title: game.title,
    // Rows from before migration 017 have no platform; they are Steam games.
    platform: game.platform === "itch" || game.platform === "mobile" ? game.platform : "steam",
    status: game.status,
    developer_name: game.developer_name ?? "",
    header_image: game.header_image,
    capsule_image: game.capsule_image,
    coming_soon: Boolean(game.coming_soon),
    owned: Boolean(game.developer_id),
    contactable: Boolean(game.developer_id) || ownedStudios.has(studioKey(game.developer_name ?? "")),
  }));

  return (
    <AdminDashboardClient
      allGames={allGames}
      claims={claims}
      claimsTableMissing={!!claimsError}
      studios={(studioRows ?? []) as StudioRow[]}
      studiosTableMissing={!!studioError}
      studioGameCounts={studioGameCounts}
      studioSuggestions={studioSuggestions}
      stats={{
        total_games: totalGames ?? 0,
        pending_games: pendingGames ?? 0,
        approved_games: approvedGames ?? 0,
        total_users: totalUsers ?? 0,
        total_reviews: totalReviews ?? 0,
        open_reports: openReports ?? 0,
      }}
      pendingGames={pendingGamesList ?? []}
      recentUsers={recentUsers ?? []}
      approvedGames={approvedGamesList ?? []}
      spotlightGame={spotlightGame ?? null}
      contactMessages={contactMessages ?? []}
      allReviews={allReviews ?? []}
      reports={reports}
      reportsTableMissing={!!reportsError}
      isSuperAdmin={profile.role === "super_admin"}
      currentUserId={user.id}
      locale={locale}
    />
  );
}
