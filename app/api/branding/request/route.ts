import { NextResponse } from "next/server";
import { requireSameOrigin } from "@/lib/adminAuth";
import { brandRequestLimits, brandRequestUses } from "@/lib/brandKitRules";
import { escapeHtml, isValidEmail, sendToFmcInbox } from "@/lib/fmcInbox";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

const site = "https://www.firstmediacommunity.org";
// Very long links get cut off, so the draft link quotes only this much. The
// email itself always has the full details.
const maxDetailsInLink = 700;

function getDraft(input: { teamNumber: string; teamName: string; name: string; use: string; details: string }) {
  const team = `FRC ${input.teamNumber}`;

  return {
    subject: `Can we get ${team}'s logo and branding?`,
    body: [
      `Hi ${input.teamName ? `${input.teamName} (${team})` : team}!`,
      "",
      "We're the FIRST Media Community (FMC), a community of students, alumni, and mentors who make photos, videos, and graphics for FIRST teams.",
      "",
      `${input.name} asked us for your team's branding${input.use === "Something else" ? "" : ` for this: ${input.use.toLowerCase()}`}. Here's what they told us:`,
      "",
      `"${input.details}"`,
      "",
      "If you're okay with that, could you share your logos, colors, and fonts with us? The easiest way is this form:",
      `${site}/upload?type=branding&team=${input.teamNumber}`,
      "",
      "Once we approve it, your branding also shows up on your team's page on our website, marked as verified. That way anyone making something for your team uses the right logo.",
      "",
      "If you'd rather not share it, or you have rules for how it can be used, just reply and let us know.",
      "",
      "Thank you!",
      "FIRST Media Community",
      site,
      "",
      "--",
      "This email was started from a request form on firstmediacommunity.org and sent by an FMC admin. Replies go to a real person on our team.",
    ].join("\n"),
  };
}

export async function POST(request: Request) {
  const forbidden = requireSameOrigin(request);

  if (forbidden) {
    return forbidden;
  }

  const rateLimit = checkRateLimit(request, {
    scope: "brand-request",
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const read = (name: string) => (typeof payload?.[name] === "string" ? payload[name].trim() : "");
  const oneLine = (name: string) => read(name).replace(/\s+/g, " ");
  const teamNumber = read("teamNumber");
  const teamName = oneLine("teamName").slice(0, 80);
  const name = oneLine("name");
  const email = read("email");
  const use = read("use");
  const details = read("details");

  if (!/^[1-9]\d{0,4}$/.test(teamNumber)) {
    return NextResponse.json({ error: "Invalid team number." }, { status: 400 });
  }

  if (!name || name.length > brandRequestLimits.name || !details || details.length > brandRequestLimits.details) {
    return NextResponse.json({ error: "Please add your name and what you need." }, { status: 400 });
  }

  if (!isValidEmail(email) || email.length > brandRequestLimits.email) {
    return NextResponse.json({ error: "Please add a valid email address." }, { status: 400 });
  }

  if (!brandRequestUses.includes(use)) {
    return NextResponse.json({ error: "Please choose what it's for." }, { status: 400 });
  }

  const draft = getDraft({ teamNumber, teamName, name, use, details });
  const shortDraft = getDraft({
    teamNumber,
    teamName,
    name,
    use,
    details:
      details.length > maxDetailsInLink ? `${details.slice(0, maxDetailsInLink).trim()}...` : details,
  });
  const gmailUrl = `https://mail.google.com/mail/?${new URLSearchParams({
    view: "cm",
    fs: "1",
    su: shortDraft.subject,
    body: shortDraft.body,
  })}`;
  const teamPage = `${site}/teams?team=${teamNumber}#branding`;
  const tbaPage = `https://www.thebluealliance.com/team/${teamNumber}`;
  const result = await sendToFmcInbox({
    replyTo: email,
    subject: `Branding request: FRC ${teamNumber}${teamName ? ` (${teamName})` : ""}`,
    html: `
      <h1 style="font-size:20px">Someone wants FRC ${teamNumber}'s branding</h1>
      <p><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)})<br />
      <strong>For:</strong> ${escapeHtml(use)}</p>
      <p>${escapeHtml(details).replaceAll("\n", "<br />")}</p>
      <p><a href="${escapeHtml(gmailUrl)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#F85259;color:#ffffff;font-weight:bold;text-decoration:none">Open draft in Gmail</a></p>
      <p>Add the team's email address, read it over, and send. You can find their email on
      <a href="${tbaPage}">their website, linked on The Blue Alliance</a>, or their
      <a href="${teamPage}">FMC team page</a>.</p>
      <p>To tell ${escapeHtml(name)} what the team said, just reply to this email.</p>
      <hr />
      <p><strong>The draft, in case the button doesn't work:</strong></p>
      <p><strong>${escapeHtml(draft.subject)}</strong></p>
      <p>${escapeHtml(draft.body).replaceAll("\n", "<br />")}</p>
    `,
    text: [
      `Someone wants FRC ${teamNumber}'s branding`,
      `From: ${name} (${email})`,
      `For: ${use}`,
      "",
      details,
      "",
      `Find the team's email: ${tbaPage}`,
      "Reply to this email to answer the person who asked.",
      "",
      "Draft to send the team:",
      draft.subject,
      "",
      draft.body,
    ].join("\n"),
  });

  return result.ok
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: result.error }, { status: result.status });
}
