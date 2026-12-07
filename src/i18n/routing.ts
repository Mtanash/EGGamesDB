import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "ar"],
  defaultLocale: "en",
  localePrefix: "always",
  // Secure in production (security scan); plain http only on the local dev server.
  localeCookie: { secure: process.env.NODE_ENV === "production" },
});
