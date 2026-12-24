const inbox = "firstmediacommunity@gmail.com";

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/** Emails the FMC inbox. Replies go to the person who filled out the form. */
export async function sendToFmcInbox(email: {
  replyTo: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    return {
      ok: false,
      error: "Email is not configured yet. Add RESEND_API_KEY to .env.local.",
      status: 503,
    };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL || "FIRST Media Community <onboarding@resend.dev>",
      to: [inbox],
      reply_to: email.replyTo,
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
  }).catch(() => null);

  return response?.ok
    ? { ok: true }
    : { ok: false, error: "Email could not be sent. Please try again later.", status: 502 };
}
