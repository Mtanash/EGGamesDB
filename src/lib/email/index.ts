import "server-only";

/**
 * Transactional email through the Resend HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 *
 * Needs two server-only environment variables:
 *   RESEND_API_KEY  an API key with "Sending access"
 *   EMAIL_FROM      a sender on a verified domain, e.g. "EGGameDB <noreply@mail.eggamedb.com>"
 * Without them nothing is sent and the caller gets { sent: false, reason: "not_configured" }.
 * Sending never throws: an email problem must not undo the action that triggered it.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type SendResult = { sent: true } | { sent: false; reason: "not_configured" | "failed" };

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { sent: false, reason: "not_configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [message.to], subject: message.subject, html: message.html, text: message.text }),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("Email send failed", res.status, await res.text().catch(() => ""));
      return { sent: false, reason: "failed" };
    }
    return { sent: true };
  } catch (error) {
    console.error("Email send failed", error);
    return { sent: false, reason: "failed" };
  }
}

/**
 * Escapes text for HTML and writes every non-ASCII character as a numeric entity,
 * so Arabic survives mail pipelines that mislabel the charset (see supabase/templates/README.md).
 */
export function htmlAscii(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/[^\x00-\x7F]/gu, (char) => `&#${char.codePointAt(0)};`);
}
