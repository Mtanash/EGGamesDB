import { useTranslations } from "next-intl";

interface StoreBadgeProps {
  store: "google_play" | "app_store";
  href: string;
}

function GooglePlayLogo() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path fill="#4285F4" d="M3.6 1.8 13.8 12 3.6 22.2c-.4-.2-.6-.6-.6-1.1V2.9c0-.5.2-.9.6-1.1Z" />
      <path fill="#34A853" d="M3.6 1.8 13.8 12l3.1-3.1L5 2c-.5-.3-1-.4-1.4-.2Z" />
      <path fill="#EA4335" d="M3.6 22.2c.4.2.9.1 1.4-.2l11.9-6.9-3.1-3.1L3.6 22.2Z" />
      <path fill="#FBBC04" d="m16.9 8.9-3.1 3.1 3.1 3.1 3.5-2c.8-.5.8-1.7 0-2.2l-3.5-2Z" />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
      <path d="M12.15 6.9c-.95 0-2.42-1.08-3.96-1.04-2.04.03-3.91 1.18-4.96 3.01-2.12 3.68-.55 9.1 1.52 12.09 1.01 1.45 2.2 3.09 3.79 3.04 1.52-.07 2.09-.99 3.94-.99 1.83 0 2.35.99 3.96.95 1.64-.03 2.68-1.48 3.68-2.95 1.16-1.69 1.64-3.33 1.66-3.42-.04-.01-3.18-1.22-3.22-4.86-.03-3.04 2.48-4.49 2.6-4.56-1.43-2.09-3.62-2.32-4.39-2.38-2-.15-3.68 1.09-4.61 1.09Zm3.38-3.07c.84-1.01 1.4-2.43 1.25-3.83-1.21.05-2.66.8-3.53 1.82-.78.9-1.45 2.34-1.27 3.71 1.34.1 2.71-.69 3.55-1.7Z" />
    </svg>
  );
}

/** A store badge in the stores' own style: logo, a small line, then the store name. */
export function StoreBadge({ store, href }: StoreBadgeProps) {
  const t = useTranslations("games");
  const play = store === "google_play";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t(play ? "get_on_google_play" : "get_on_app_store")}
      className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/25 bg-black px-3 text-white transition-colors hover:border-white/60 focus-visible:outline-2 focus-visible:outline-eg-gold"
    >
      {play ? <GooglePlayLogo /> : <AppleLogo />}
      <span className="flex flex-col items-start leading-none">
        <span className="text-[10px] font-medium uppercase tracking-wide">{t(play ? "badge_google_play" : "badge_app_store")}</span>
        <span dir="ltr" className="mt-0.5 text-[17px] font-semibold">{play ? "Google Play" : "App Store"}</span>
      </span>
    </a>
  );
}
