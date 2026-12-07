import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { sendEmail, type SendResult } from "@/lib/email";
import { gameReviewedEmail } from "@/lib/email/templates";

const bodySchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(1000).nullable().optional(),
});

/**
 * Approves or rejects a submitted game, then emails the developer who owns it.
 * The update runs with the admin's own session (RLS and protect_game_fields
 * allow admins). A failed email never undoes the review.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isAllowedStateChangeOrigin(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: actor } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (actor?.role !== "admin" && actor?.role !== "super_admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { status } = parsed.data;
  const reason = parsed.data.reason || null;
  if (status === "rejected" && !reason) return NextResponse.json({ error: "A reason is required" }, { status: 400 });

  const { data: before } = await supabase.from("games").select("status").eq("id", id).maybeSingle();
  if (!before) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  const { data: game, error } = await supabase
    .from("games")
    .update({ status, rejection_reason: status === "rejected" ? reason : null, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, title, slug, status, developer_id")
    .single();
  if (error || !game) {
    console.error("Game review failed", error);
    return NextResponse.json({ error: "Could not update the game. Try again." }, { status: 500 });
  }

  // Email only when the status actually changed and an account owns the game.
  let email: SendResult | null = null;
  if (before.status !== status && game.developer_id) {
    try {
      const { data: owner } = await createAdminClient().auth.admin.getUserById(game.developer_id);
      const to = owner?.user?.email;
      if (to) email = await sendEmail(gameReviewedEmail({ to, gameTitle: game.title, gameSlug: game.slug, approved: status === "approved", note: reason }));
    } catch (sendError) {
      console.error("Game review email failed", sendError);
      email = { sent: false, reason: "failed" };
    }
  }

  return NextResponse.json({ game, emailSent: email?.sent ?? false, emailAttempted: email !== null });
}
