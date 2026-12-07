import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { sendEmail } from "@/lib/email";
import { adminMessageEmail } from "@/lib/email/templates";
import { studioKey } from "@/lib/validators/studio";

const bodySchema = z.object({
  // One line only: no line breaks in an email subject.
  subject: z.string().transform((value) => value.replace(/[\r\n\t]+/g, " ").trim()).pipe(z.string().min(3).max(150)),
  message: z.string().trim().min(10).max(5000),
});

/**
 * POST /api/admin/games/:id/message: an admin emails the people behind a game.
 * Goes to the account that owns the game, or else to the owner of the studio
 * page whose name matches the game's developer name. Addresses never leave the server.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if ("status" in auth) return NextResponse.json({ error: "Forbidden" }, { status: auth.status });
  if (!(await enforceRateLimit(request, "admin-game-message", 10))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 10 messages/minute." }, { status: 429 });
  }

  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a subject (3+ characters) and a message (10+ characters)." }, { status: 400 });

  const admin = createAdminClient();
  const { data: game } = await admin.from("games").select("id, title, slug, status, developer_id, developer_name").eq("id", id).maybeSingle();
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  let recipientId: string | null = game.developer_id;
  if (!recipientId && game.developer_name) {
    const { data: studios } = await admin.from("studios").select("name, owner_id").not("owner_id", "is", null);
    recipientId = (studios ?? []).find((studio) => studioKey(studio.name) === studioKey(game.developer_name))?.owner_id ?? null;
  }
  if (!recipientId) return NextResponse.json({ error: "no_recipient" }, { status: 409 });

  const { data: recipient } = await admin.auth.admin.getUserById(recipientId);
  const to = recipient?.user?.email;
  if (!to) return NextResponse.json({ error: "no_recipient" }, { status: 409 });

  const result = await sendEmail(adminMessageEmail({
    to, gameTitle: game.title, gameSlug: game.status === "approved" ? game.slug : null,
    subject: parsed.data.subject, message: parsed.data.message,
  }));
  if (!result.sent) return NextResponse.json({ error: result.reason === "not_configured" ? "email_not_configured" : "email_failed" }, { status: 502 });
  return NextResponse.json({ sent: true });
}
