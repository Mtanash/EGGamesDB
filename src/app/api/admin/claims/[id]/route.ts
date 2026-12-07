import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { sendEmail, type SendResult } from "@/lib/email";
import { gameClaimReviewedEmail } from "@/lib/email/templates";

const bodySchema = z.object({
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1000).nullable().optional(),
});

/**
 * Approves or rejects a game claim. Approval moves the game into the
 * claimant's account, and gives them the matching studio page when nobody owns
 * it yet and they have no studio of their own. Other open claims for the same
 * game are rejected. The claimant is emailed either way.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isAllowedStateChangeOrigin(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: actor } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (actor?.role !== "admin" && actor?.role !== "super_admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const approved = parsed.data.status === "approved";
  const note = parsed.data.note || null;
  if (!approved && !note) return NextResponse.json({ error: "A reason is required" }, { status: 400 });

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

  // The service role is needed to move the game: owners cannot change developer_id themselves.
  const admin = createAdminClient();
  const { data: claim } = await admin.from("game_claims").select("*").eq("id", id).maybeSingle();
  if (!claim) return NextResponse.json({ error: "Claim not found" }, { status: 404 });
  if (claim.status !== "pending") return NextResponse.json({ error: "This claim was already reviewed" }, { status: 409 });

  const { data: game } = await admin.from("games").select("id, slug, title, developer_name").eq("id", claim.game_id).maybeSingle();
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  const now = new Date().toISOString();
  // Mark the claim first, guarded on status, so two admins cannot both approve it.
  const { data: reviewed, error: claimError } = await admin
    .from("game_claims")
    .update({ status: parsed.data.status, review_note: note, reviewed_by: user.id, reviewed_at: now })
    .eq("id", id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (claimError) return NextResponse.json({ error: "Unable to update the claim" }, { status: 500 });
  if (!reviewed) return NextResponse.json({ error: "This claim was already reviewed" }, { status: 409 });

  let studioAssigned = false;
  if (approved) {
    const { error: gameError } = await admin.from("games").update({ developer_id: claim.claimant_id }).eq("id", game.id);
    if (gameError) {
      // Put the claim back so it can be retried.
      await admin.from("game_claims").update({ status: "pending", review_note: null, reviewed_by: null, reviewed_at: null }).eq("id", id);
      return NextResponse.json({ error: "Unable to move the game" }, { status: 500 });
    }

    await admin
      .from("game_claims")
      .update({ status: "rejected", review_note: "Another claim for this game was approved.", reviewed_by: user.id, reviewed_at: now })
      .eq("game_id", game.id)
      .eq("status", "pending");

    const [{ data: studio }, { data: ownStudio }] = await Promise.all([
      admin.from("studios").select("id, owner_id").ilike("name", game.developer_name.replace(/[\\%_]/g, (char: string) => `\\${char}`)).maybeSingle(),
      admin.from("studios").select("id").eq("owner_id", claim.claimant_id).maybeSingle(),
    ]);
    if (studio && !studio.owner_id && !ownStudio) {
      const { error: studioError } = await admin.from("studios").update({ owner_id: claim.claimant_id }).eq("id", studio.id).is("owner_id", null);
      studioAssigned = !studioError;
    }
  }

  let email: SendResult | null = null;
  if (claim.contact_email) {
    email = await sendEmail(
      gameClaimReviewedEmail({ to: claim.contact_email, gameTitle: game.title, gameSlug: game.slug, approved, note })
    );
  }

  return NextResponse.json({ claim: reviewed, studioAssigned, emailSent: email?.sent ?? false, emailAttempted: email !== null });
}
