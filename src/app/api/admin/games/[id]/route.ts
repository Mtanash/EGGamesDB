import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/security/rate-limit";

/**
 * DELETE /api/admin/games/:id: a super admin removes a game for good.
 * Its reviews, wishlist entries and claims are removed with it (ON DELETE CASCADE).
 * RLS lets only owners delete their own drafts, so this runs with the service role
 * after the role check.
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if ("status" in auth) return NextResponse.json({ error: "Forbidden" }, { status: auth.status });
  if (auth.actor.role !== "super_admin") return NextResponse.json({ error: "Only a super admin can delete games" }, { status: 403 });
  if (!(await enforceRateLimit(request, "admin-game-delete", 10))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 10 deletions/minute." }, { status: 429 });
  }

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const { data, error } = await createAdminClient().from("games").delete().eq("id", id).select("id, title").maybeSingle();
  if (error) {
    console.error("Game delete failed", error.code, error.message);
    return NextResponse.json({ error: "Could not delete the game. Try again." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Game not found" }, { status: 404 });
  console.info("Game deleted by super admin", { gameId: data.id, actor: auth.actor.id });
  return NextResponse.json({ deleted: data.id });
}
