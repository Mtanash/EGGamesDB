import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { GameSubmissionForm } from "@/components/games/GameSubmissionForm";

interface SubmitPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ platform?: string }>;
}

export async function generateMetadata({ params }: SubmitPageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "submission" });
  return { title: t("title") };
}

export default async function SubmitPage({ params, searchParams }: SubmitPageProps) {
  const { locale } = await params;
  // /submit?platform=itch or ?platform=mobile opens the form on that option (linked from those catalogs).
  const requested = (await searchParams).platform;
  const defaultPlatform = requested === "itch" || requested === "mobile" ? requested : "steam";
  const t = await getTranslations({ locale, namespace: "submission" });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).single()
    : { data: null };
  const canSubmit = !!profile && ["contributor", "admin", "super_admin"].includes(profile.role);
  // Before migration 016 there is no owner_id column; the query then just returns nothing.
  const { data: ownStudio } = canSubmit && user
    ? await supabase.from("studios").select("name").eq("owner_id", user.id).maybeSingle()
    : { data: null };
  return (
    <div className="min-h-screen">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {canSubmit ? <GameSubmissionForm locale={locale} defaultDeveloperName={ownStudio?.name ?? undefined} defaultPlatform={defaultPlatform} /> : (
          <section className="border border-eg-border bg-eg-card p-6">
            <h1 className="text-2xl font-black text-eg-heading">{t("developer_only")}</h1>
            <p className="mt-2 text-eg-text-sub">{t("studio_only_desc")}</p>
            <Link href="/profile" className="mt-5 inline-flex rounded bg-eg-gold px-4 py-2 font-semibold text-black">{t("go_profile")}</Link>
          </section>
        )}
      </div>
    </div>
  );
}
