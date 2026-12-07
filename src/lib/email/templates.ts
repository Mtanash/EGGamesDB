import "server-only";
import { htmlAscii, type EmailMessage } from "@/lib/email";
import { SITE_URL } from "@/lib/site";

/**
 * Bilingual (English, then Arabic) emails in the style of supabase/templates.
 * Every dynamic value goes through htmlAscii, which escapes HTML and writes
 * non-ASCII characters as entities, so names cannot inject markup and Arabic
 * survives mislabelled charsets.
 */

interface EmailSection {
  heading: string;
  paragraphs: string[];
  button?: { href: string; label: string };
  link?: { href: string; label: string };
}

function renderEmail(subject: string, en: EmailSection, ar: EmailSection): string {
  const button = (b: { href: string; label: string }) =>
    `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 12px"><tr><td bgcolor="#d6b15a" style="border-radius:6px"><a href="${htmlAscii(b.href)}" style="display:inline-block;padding:14px 22px;color:#12100d;font-weight:bold;text-decoration:none">${htmlAscii(b.label)}</a></td></tr></table>`;
  const link = (l: { href: string; label: string }) =>
    `<p style="margin:0 0 22px"><a href="${htmlAscii(l.href)}" style="color:#d6b15a;font-size:14px">${htmlAscii(l.label)}</a></p>`;
  const section = (s: EmailSection, size: number) =>
    s.paragraphs.map((p) => `<p style="margin:0 0 16px;color:#d8d1c3;font-size:${size}px;line-height:1.7">${htmlAscii(p)}</p>`).join("") +
    (s.button ? button(s.button) : "") +
    (s.link ? link(s.link) : "");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${htmlAscii(subject)}</title></head><body style="margin:0;padding:0;background:#f3f0e9;color:#12100d;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#f3f0e9;padding:24px 10px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#12100d;border:1px solid #40382b"><tr><td align="center" style="padding:28px 24px 12px"><img src="${SITE_URL}/icon-512.png" width="56" height="56" alt="EGGameDB" style="display:block;border:0;border-radius:12px"><div style="padding-top:12px;font-size:22px;font-weight:bold;color:#f5f0e4"><span style="color:#d6b15a">EG</span><span style="color:#f5f0e4">Game</span><span style="color:#ce3041">DB</span></div></td></tr><tr><td style="padding:16px 32px 32px"><h1 style="margin:0 0 16px;color:#f5f0e4;font-size:24px;line-height:1.3">${htmlAscii(en.heading)}</h1>${section(en, 16)}<hr style="border:0;border-top:1px solid #40382b;margin:26px 0 18px"><div dir="rtl" lang="ar" style="text-align:right"><h2 style="margin:0 0 12px;color:#f5f0e4;font-size:20px">${htmlAscii(ar.heading)}</h2>${section(ar, 15)}</div></td></tr><tr><td align="center" style="padding:18px 24px 24px;color:#aaa18f;font-size:12px;line-height:1.7"><a href="${SITE_URL}" style="color:#d6b15a;text-decoration:none">EGGameDB</a> &#183; Made in Egypt</td></tr></table></td></tr></table></body></html>`;
}

function renderText(en: EmailSection, ar: EmailSection): string {
  const block = (s: EmailSection) =>
    [s.heading, "", ...s.paragraphs, ...(s.button ? [`${s.button.label}: ${s.button.href}`] : []), ...(s.link ? [`${s.link.label}: ${s.link.href}`] : [])].join("\n");
  return `${block(en)}\n\n${block(ar)}\n`;
}

function build(to: string, subject: string, en: EmailSection, ar: EmailSection): EmailMessage {
  return { to, subject, html: renderEmail(subject, en, ar), text: renderText(en, ar) };
}

/** Sent when an admin approves a studio page. */
export function studioApprovedEmail({ to, studioName, studioSlug }: { to: string; studioName: string; studioSlug: string }): EmailMessage {
  const slug = encodeURIComponent(studioSlug);
  return build(
    to,
    "Your EGGameDB studio page is approved | تمت الموافقة على صفحة الاستوديو",
    {
      heading: "Your studio page is approved",
      paragraphs: [
        `Good news: the page for ${studioName} has been approved and is now live on the EGGameDB Developers page.`,
        "You can now add your Steam, itch.io or mobile games so they appear on your studio page.",
      ],
      button: { href: `${SITE_URL}/en/developers/studio/${slug}`, label: "View your studio page" },
      link: { href: `${SITE_URL}/en/submit`, label: "Add a game" },
    },
    {
      heading: "تمت الموافقة على صفحة الاستوديو",
      paragraphs: [
        `تمت الموافقة على صفحة ${studioName} وأصبحت ظاهرة الآن في صفحة المطورين على EGGameDB.`,
        "يمكنك الآن إضافة ألعابك من Steam أو itch.io أو ألعاب الموبايل لتظهر على صفحة الاستوديو.",
      ],
      button: { href: `${SITE_URL}/ar/developers/studio/${slug}`, label: "عرض صفحة الاستوديو" },
      link: { href: `${SITE_URL}/ar/submit`, label: "أضف لعبة" },
    }
  );
}

/** Sent when an admin approves or rejects a game claim. */
export function gameClaimReviewedEmail({
  to,
  gameTitle,
  gameSlug,
  approved,
  note,
}: {
  to: string;
  gameTitle: string;
  gameSlug: string;
  approved: boolean;
  note: string | null;
}): EmailMessage {
  const slug = encodeURIComponent(gameSlug);
  if (approved) {
    return build(
      to,
      `Your claim for ${gameTitle} is approved | تمت الموافقة على طلبك`,
      {
        heading: "Your game claim is approved",
        paragraphs: [`${gameTitle} is now linked to your EGGameDB account. It shows on your dashboard and your developer profile.`],
        button: { href: `${SITE_URL}/en/games/${slug}`, label: "View the game" },
        link: { href: `${SITE_URL}/en/dashboard`, label: "Open your dashboard" },
      },
      {
        heading: "تمت الموافقة على طلب ملكية اللعبة",
        paragraphs: [`أصبحت ${gameTitle} مرتبطة بحسابك على EGGameDB، وتظهر الآن في لوحة التحكم وصفحة المطور الخاصة بك.`],
        button: { href: `${SITE_URL}/ar/games/${slug}`, label: "عرض اللعبة" },
        link: { href: `${SITE_URL}/ar/dashboard`, label: "افتح لوحة التحكم" },
      }
    );
  }
  const reason = note ? [`Reason: ${note}`] : [];
  const reasonAr = note ? [`السبب: ${note}`] : [];
  return build(
    to,
    `Your claim for ${gameTitle} was not approved | لم تتم الموافقة على طلبك`,
    {
      heading: "Your game claim was not approved",
      paragraphs: [`We could not confirm that ${gameTitle} belongs to your account.`, ...reason, "You can send a new claim with more proof, or reply through the Contact page."],
      button: { href: `${SITE_URL}/en/claim?game=${slug}`, label: "Send a new claim" },
    },
    {
      heading: "لم تتم الموافقة على طلب ملكية اللعبة",
      paragraphs: [`لم نتمكن من التأكد من أن ${gameTitle} تخص حسابك.`, ...reasonAr, "يمكنك إرسال طلب جديد مع إثبات إضافي، أو التواصل معنا من صفحة اتصل بنا."],
      button: { href: `${SITE_URL}/ar/claim?game=${slug}`, label: "أرسل طلبًا جديدًا" },
    }
  );
}

/** Sent when an admin approves or rejects a submitted game. */
export function gameReviewedEmail({
  to,
  gameTitle,
  gameSlug,
  approved,
  note,
}: {
  to: string;
  gameTitle: string;
  gameSlug: string;
  approved: boolean;
  note: string | null;
}): EmailMessage {
  const slug = encodeURIComponent(gameSlug);
  if (approved) {
    return build(
      to,
      `${gameTitle} is live on EGGameDB | لعبتك متاحة الآن على EGGameDB`,
      {
        heading: "Your game is approved",
        paragraphs: [
          `Good news: ${gameTitle} has been approved and is now live on EGGameDB.`,
          "Players can find it in the store, rate it and add it to their wishlist. Share the page with your community.",
        ],
        button: { href: `${SITE_URL}/en/games/${slug}`, label: "View your game" },
        link: { href: `${SITE_URL}/en/dashboard`, label: "Open your dashboard" },
      },
      {
        heading: "تمت الموافقة على لعبتك",
        paragraphs: [
          `تمت الموافقة على ${gameTitle} وأصبحت متاحة الآن على EGGameDB.`,
          "يمكن للاعبين العثور عليها في المتجر وتقييمها وإضافتها إلى قائمة الرغبات. شارك صفحة اللعبة مع جمهورك.",
        ],
        button: { href: `${SITE_URL}/ar/games/${slug}`, label: "عرض لعبتك" },
        link: { href: `${SITE_URL}/ar/dashboard`, label: "افتح لوحة التحكم" },
      }
    );
  }
  const reason = note ? [`Reason: ${note}`] : [];
  const reasonAr = note ? [`السبب: ${note}`] : [];
  return build(
    to,
    `${gameTitle} was not approved | لم تتم الموافقة على لعبتك`,
    {
      heading: "Your game was not approved",
      paragraphs: [`We reviewed ${gameTitle} and could not approve it yet.`, ...reason, "You can fix it from your dashboard and submit it again."],
      button: { href: `${SITE_URL}/en/dashboard`, label: "Open your dashboard" },
    },
    {
      heading: "لم تتم الموافقة على لعبتك",
      paragraphs: [`راجعنا ${gameTitle} ولم نتمكن من الموافقة عليها حتى الآن.`, ...reasonAr, "يمكنك تعديلها من لوحة التحكم وإرسالها مرة أخرى."],
      button: { href: `${SITE_URL}/ar/dashboard`, label: "افتح لوحة التحكم" },
    }
  );
}

/** A message an admin writes to the developer of a game, from the admin panel. */
export function adminMessageEmail({
  to,
  gameTitle,
  gameSlug,
  subject,
  message,
}: {
  to: string;
  gameTitle: string;
  /** Set only for approved games, which have a public page to link to. */
  gameSlug: string | null;
  subject: string;
  message: string;
}): EmailMessage {
  const paragraphs = message.split(/\n{2,}/).map((part) => part.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
  const slug = gameSlug ? encodeURIComponent(gameSlug) : null;
  return build(
    to,
    `${subject} | EGGameDB`,
    {
      heading: `A message about ${gameTitle}`,
      paragraphs: [...paragraphs, "To reply, send us a message from the Contact page on EGGameDB."],
      button: slug ? { href: `${SITE_URL}/en/games/${slug}`, label: "View your game" } : { href: `${SITE_URL}/en/dashboard`, label: "Open your dashboard" },
      link: { href: `${SITE_URL}/en/contact`, label: "Contact EGGameDB" },
    },
    {
      heading: `رسالة بخصوص ${gameTitle}`,
      paragraphs: ["أرسل لك فريق EGGameDB الرسالة المكتوبة أعلاه.", "للرد، أرسل لنا رسالة من صفحة اتصل بنا على EGGameDB."],
      button: slug ? { href: `${SITE_URL}/ar/games/${slug}`, label: "عرض لعبتك" } : { href: `${SITE_URL}/ar/dashboard`, label: "افتح لوحة التحكم" },
      link: { href: `${SITE_URL}/ar/contact`, label: "تواصل مع EGGameDB" },
    }
  );
}
