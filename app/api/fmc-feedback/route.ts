import { NextResponse } from "next/server";
import { requireAdmin, requireSameOrigin } from "@/lib/adminAuth";
import {
  fmcFeedbackApps,
  fmcFeedbackKinds,
  fmcFeedbackLimits,
  fmcFeedbackOperatingSystems,
} from "@/lib/fmcFeedback";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  createFmcFeedback,
  getFmcFeedbackForAdmin,
  isSupabaseAdminConfigured,
} from "@/lib/supabase";

export const runtime = "nodejs";

type FeedbackPayload = {
  kind?: unknown;
  app?: unknown;
  fmcVersion?: unknown;
  os?: unknown;
  title?: unknown;
  description?: unknown;
  contact?: unknown;
  website?: unknown;
};

function getText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function isOneOf(options: readonly { value: string }[], value: string) {
  return options.some((option) => option.value === value);
}

export async function GET(request: Request) {
  const unauthorized = await requireAdmin(request);

  if (unauthorized) {
    return unauthorized;
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Missing SUPABASE_SERVICE_ROLE_KEY on the server." },
      { status: 503 },
    );
  }

  try {
    return NextResponse.json({ feedback: await getFmcFeedbackForAdmin() });
  } catch {
    return NextResponse.json(
      { error: "Unable to load FMC feedback." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const forbidden = requireSameOrigin(request);

  if (forbidden) {
    return forbidden;
  }

  const rateLimit = checkRateLimit(request, {
    scope: "fmc-feedback",
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too much feedback from here. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  const payload = (await request.json().catch(() => null)) as
    | FeedbackPayload
    | null;

  if (!payload || typeof payload !== "object") {
    return NextResponse.json(
      { error: "Invalid feedback submission." },
      { status: 400 },
    );
  }

  // Honeypot: people never see this field, so anything in it came from a bot.
  // Answer as if it worked so the bot doesn't learn to skip it.
  if (getText(payload.website)) {
    return NextResponse.json({ ok: true });
  }

  const input = {
    kind: getText(payload.kind),
    app: getText(payload.app),
    fmcVersion: getText(payload.fmcVersion),
    os: getText(payload.os),
    title: getText(payload.title),
    description: getText(payload.description),
    contact: getText(payload.contact) || undefined,
  };

  if (
    !isOneOf(fmcFeedbackKinds, input.kind) ||
    !isOneOf(fmcFeedbackApps, input.app) ||
    !isOneOf(fmcFeedbackOperatingSystems, input.os)
  ) {
    return NextResponse.json(
      { error: "Please choose the type, app and operating system." },
      { status: 400 },
    );
  }

  if (!input.fmcVersion || !input.title || !input.description) {
    return NextResponse.json(
      { error: "Please add the FMC version, a title and a description." },
      { status: 400 },
    );
  }

  if (
    input.fmcVersion.length > fmcFeedbackLimits.version ||
    !/^[0-9A-Za-z.+_ -]+$/.test(input.fmcVersion) ||
    input.title.length > fmcFeedbackLimits.title ||
    input.description.length > fmcFeedbackLimits.description ||
    (input.contact?.length ?? 0) > fmcFeedbackLimits.contact
  ) {
    return NextResponse.json(
      { error: "Please shorten your feedback and check the version number." },
      { status: 400 },
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Feedback isn't set up yet. Please try again later." },
      { status: 503 },
    );
  }

  try {
    await createFmcFeedback(input);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Your feedback couldn't be saved. Please try again later." },
      { status: 500 },
    );
  }
}
