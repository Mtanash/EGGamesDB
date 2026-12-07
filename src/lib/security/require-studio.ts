import "server-only";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * For routes only the submit form uses: the caller must be signed in with a
 * studio (contributor) or admin account. Returns an error response to send,
 * or null when the caller is allowed.
 */
export async function requireStudioAccount(): Promise<NextResponse | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in with a studio account first." }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["contributor", "admin", "super_admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Studio account required" }, { status: 403 });
  }
  return null;
}
