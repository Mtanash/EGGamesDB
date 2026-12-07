import { NextRequest, NextResponse } from "next/server";
import { fetchMobileGame } from "@/lib/mobile";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { requireStudioAccount } from "@/lib/security/require-studio";

// GET /api/mobile?url=<Google Play or App Store link> — prefill the submit form from a store page.
// Errors carry a `code` so the form can show them in the user's language.
export async function GET(req: NextRequest) {
  if (!(await enforceRateLimit(req, "mobile", 10))) {
    return NextResponse.json({ error: "Rate limit exceeded. Max 10 requests/minute.", code: "rate_limited" }, { status: 429 });
  }
  const denied = await requireStudioAccount();
  if (denied) return denied;

  const input = req.nextUrl.searchParams.get("url");
  if (!input) return NextResponse.json({ error: "Missing url parameter", code: "invalid_link" }, { status: 400 });

  const result = await fetchMobileGame(input);
  if (!result) {
    return NextResponse.json({ error: "Use a Google Play or App Store game link", code: "invalid_link" }, { status: 400 });
  }
  if ("error" in result) {
    return result.error === "not_game"
      ? NextResponse.json({ error: "This store page is an app, not a game", code: "not_game" }, { status: 422 })
      : NextResponse.json({ error: "Game not found on the store", code: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ data: result.data });
}
