import { NextResponse } from "next/server";
import { requireSameOrigin } from "@/lib/adminAuth";
import { escapeHtml, isValidEmail, sendToFmcInbox } from "@/lib/fmcInbox";
import { checkRateLimit } from "@/lib/rateLimit";

type ContactPayload = {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
};

const maxNameLength = 120;
const maxEmailLength = 254;
const maxSubjectLength = 160;
const maxMessageLength = 5000;

export async function POST(request: Request) {
  const forbidden = requireSameOrigin(request);

  if (forbidden) {
    return forbidden;
  }

  const rateLimit = checkRateLimit(request, {
    scope: "contact-form",
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many messages. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  let payload: ContactPayload;

  try {
    payload = (await request.json()) as ContactPayload;
  } catch {
    return NextResponse.json(
      { error: "Invalid contact form submission." },
      { status: 400 },
    );
  }

  const name = payload.name?.trim() || "";
  const email = payload.email?.trim() || "";
  const subject = payload.subject?.trim() || "New FMC contact form message";
  const message = payload.message?.trim() || "";

  if (!name || !email || !message) {
    return NextResponse.json(
      { error: "Please add your name, email, and message." },
      { status: 400 },
    );
  }

  if (
    name.length > maxNameLength ||
    email.length > maxEmailLength ||
    subject.length > maxSubjectLength ||
    message.length > maxMessageLength
  ) {
    return NextResponse.json(
      { error: "Please shorten your contact form message." },
      { status: 400 },
    );
  }

  if (!isValidEmail(email)) {
    return NextResponse.json(
      { error: "Please add a valid email address." },
      { status: 400 },
    );
  }

  const result = await sendToFmcInbox({
    replyTo: email,
    subject: `FMC Contact: ${subject}`,
    html: `
        <h1>New FIRST Media Community contact form message</h1>
        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
        <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
        <p><strong>Message:</strong></p>
        <p>${escapeHtml(message).replaceAll("\n", "<br />")}</p>
      `,
    text: [
        "New FIRST Media Community contact form message",
        `Name: ${name}`,
        `Email: ${email}`,
        `Subject: ${subject}`,
        "",
        message,
    ].join("\n"),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true });
}
