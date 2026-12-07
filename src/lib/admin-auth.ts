import "server-only";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAllowedStateChangeOrigin } from "@/lib/security/request";

export type AdminActor = { id: string; role: "admin" | "super_admin" };

/**
 * Checks that a state-changing request comes from this site and from a signed-in
 * admin or super admin. Returns the actor, or an HTTP status to answer with.
 */
export async function requireAdmin(request: NextRequest): Promise<{ actor: AdminActor } | { status: 401 | 403 }> {
  if (!isAllowedStateChangeOrigin(request)) return { status: 403 };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { status: 401 };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin" && profile?.role !== "super_admin") return { status: 403 };
  return { actor: { id: user.id, role: profile.role } };
}
