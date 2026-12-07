import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { sendEmail, type SendResult } from "@/lib/email";
import { studioApprovedEmail } from "@/lib/email/templates";

const bodySchema = z.object({
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(1000).nullable().optional(),
});

/**
 * Approves or rejects a studio page. The update runs with the admin's own session (RLS and the
 * studio field-protection trigger allow admins); on approval the studio's owner is emailed.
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
  const { status } = parsed.data;
  const note = parsed.data.note || null;
  if (status === "rejected" && !note) return NextResponse.json({ error: "A reason is required" }, { status: 400 });

  const { id } = await params;
  const { data: before } = await supabase.from("studios").select("status").eq("id", id).maybeSingle();
  if (!before) return NextResponse.json({ error: "Studio not found" }, { status: 404 });

  const { data: studio, error } = await supabase
    .from("studios")
    .update({ status, review_note: status === "approved" ? null : note })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !studio) return NextResponse.json({ error: error?.message ?? "Unable to update studio" }, { status: 500 });

  // Email only on the transition to approved, and only when a real account owns the page.
  let email: SendResult | null = null;
  if (status === "approved" && before.status !== "approved" && studio.owner_id) {
    try {
      const { data: owner } = await createAdminClient().auth.admin.getUserById(studio.owner_id);
      const to = owner?.user?.email;
      if (to) email = await sendEmail(studioApprovedEmail({ to, studioName: studio.name, studioSlug: studio.slug }));
    } catch (sendError) {
      console.error("Studio approval email failed", sendError);
      email = { sent: false, reason: "failed" };
    }
  }

  return NextResponse.json({ studio, emailSent: email?.sent ?? false, emailAttempted: email !== null });
}
