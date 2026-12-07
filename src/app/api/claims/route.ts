import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const claimSchema = z.object({
  game_id: z.string().uuid(),
  role_at_studio: z.string().trim().min(2).max(120),
  proof: z.string().trim().min(20).max(2000),
});

/**
 * A studio account asks for a listed game to be moved into its account.
 * The insert runs with the user's own session: RLS (migration 017) checks the
 * role, the game, the 5-open-claims limit, and a trigger fills contact_email
 * from the account, so nothing here is trusted from the client except the text.
 */
export async function POST(request: NextRequest) {
  if (!isAllowedStateChangeOrigin(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await enforceRateLimit(request, "game-claim", 5))) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["contributor", "admin", "super_admin"].includes(profile.role)) {
    return NextResponse.json({ error: "studio_required" }, { status: 403 });
  }

  const parsed = claimSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const { data: game } = await supabase.from("games").select("id, developer_id, status").eq("id", parsed.data.game_id).maybeSingle();
  if (!game || game.status !== "approved") return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (game.developer_id === user.id) return NextResponse.json({ error: "already_yours" }, { status: 409 });

  const { data: claim, error } = await supabase
    .from("game_claims")
    .insert({ ...parsed.data, claimant_id: user.id })
    .select("id, game_id, status, created_at")
    .single();
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "already_pending" }, { status: 409 });
    // 42501 = the RLS check failed; the only case left is the open-claims limit.
    if (error.code === "42501") return NextResponse.json({ error: "too_many_open" }, { status: 429 });
    console.error("Claim insert failed", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ claim }, { status: 201 });
}
