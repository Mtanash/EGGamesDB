// Content Security Policy with a fresh nonce per request (set in proxy.ts).
// Next.js reads the nonce from the request's CSP header and adds it to its own
// scripts, so no inline script runs unless the server rendered it. Scripts
// those scripts load (Vercel Analytics, hls.js worker) are allowed through
// 'strict-dynamic'. Styles keep 'unsafe-inline': animations set inline styles,
// and inline styles cannot run code.

const IMAGE_HOSTS = [
  "https://cdn.akamai.steamstatic.com",
  "https://steamcdn-a.akamaihd.net",
  "https://store.steampowered.com",
  "https://shared.akamai.steamstatic.com",
  "https://*.supabase.co",
  "https://avatars.steamstatic.com",
  "https://avatars.githubusercontent.com",
  "https://media.rawg.io",
  "https://res.cloudinary.com",
  "https://i.ytimg.com",
  "https://img.youtube.com",
  "https://vumbnail.com",
  "https://i.vimeocdn.com",
  "https://img.itch.zone",
  "https://play-lh.googleusercontent.com",
  "https://*.mzstatic.com",
];

const VIDEO_HOSTS = [
  "https://video.akamai.steamstatic.com",
  "https://video.fastly.steamstatic.com",
  "https://cdn.akamai.steamstatic.com",
  "https://steamcdn-a.akamaihd.net",
];

export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function buildCsp(nonce: string): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    // 'self' and the host are fallbacks for old browsers without 'strict-dynamic'.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://va.vercel-scripts.com${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    `img-src 'self' data: blob: ${IMAGE_HOSTS.join(" ")}`,
    `media-src 'self' blob: ${VIDEO_HOSTS.join(" ")}`,
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://store.steampowered.com https://video.akamai.steamstatic.com https://video.fastly.steamstatic.com https://va.vercel-scripts.com",
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}
