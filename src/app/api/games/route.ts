import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { gameSubmissionSchema } from "@/lib/validators/game";
import { gameFieldsFromSubmission } from "@/lib/game-fields";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  if (!isAllowedStateChangeOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await enforceRateLimit(req, "games-submit", 10))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 10 requests/minute." }, { status: 429 });
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["contributor", "admin", "super_admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Contributor role required" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = gameSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  const isDraft = body.draft === true;

  // Generate unique slug
  let slug = slugify(data.title);
  const { data: existing } = await supabase
    .from("games")
    .select("id")
    .eq("slug", slug)
    .single();
  if (existing) slug = `${slug}-${Date.now()}`;

  const { data: game, error } = await supabase
    .from("games")
    .insert({
      slug,
      ...gameFieldsFromSubmission(data),
      developer_id: user.id,
      status: isDraft ? "draft" : "pending",
    })
    .select()
    .single();

  if (error) {
    // 23505 = unique violation: this Steam app or itch.io page is already listed.
    if (error.code === "23505") return NextResponse.json({ error: "This game is already listed on EGGameDB." }, { status: 409 });
    console.error("Game save failed", error.code, error.message);
    return NextResponse.json({ error: "Could not save the game. Try again." }, { status: 500 });
  }

  return NextResponse.json({ game }, { status: 201 });
}
