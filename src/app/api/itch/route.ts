import { NextRequest, NextResponse } from "next/server";
import { fetchItchGame } from "@/lib/itch";
import { normalizeItchUrl } from "@/lib/utils";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { requireStudioAccount } from "@/lib/security/require-studio";

// GET /api/itch?url=https://creator.itch.io/game — prefill the submit form from an itch.io page.
export async function GET(req: NextRequest) {
  if (!(await enforceRateLimit(req, "itch", 10))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 10 requests/minute." }, { status: 429 });
  }
  const denied = await requireStudioAccount();
  if (denied) return denied;

  const input = req.nextUrl.searchParams.get("url");
  if (!input) return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  if (!normalizeItchUrl(input)) {
    return NextResponse.json({ error: "Use an itch.io game link like https://creator.itch.io/game" }, { status: 400 });
  }

  const data = await fetchItchGame(input);
  if (!data) return NextResponse.json({ error: "Game not found on itch.io" }, { status: 404 });

  return NextResponse.json({ data });
}
