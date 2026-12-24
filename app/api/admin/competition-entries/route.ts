import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import {
  deleteCompetitionEntryForAdmin,
  getCompetitionEntriesForAdmin,
  updateCompetitionEntryScoresForAdmin,
} from "@/lib/supabase";

export const runtime = "nodejs";

const idPattern = /^[0-9a-f-]{36}$/i;

export async function GET(request: Request) {
  const unauthorized = await requireAdmin(request);

  if (unauthorized) {
    return unauthorized;
  }

  try {
    return NextResponse.json({ entries: await getCompetitionEntriesForAdmin() });
  } catch {
    return NextResponse.json({ error: "Unable to load competition entries." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const unauthorized = await requireAdmin(request);

  if (unauthorized) {
    return unauthorized;
  }

  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const id = String(payload?.id || "");
  const scores = [payload?.creativityScore, payload?.effortScore, payload?.executionScore];

  if (
    !idPattern.test(id) ||
    !scores.every((score) => Number.isInteger(score) && Number(score) >= 1 && Number(score) <= 10)
  ) {
    return NextResponse.json({ error: "Give all three scores, from 1 to 10." }, { status: 400 });
  }

  try {
    const [creativityScore, effortScore, executionScore] = scores as number[];

    return NextResponse.json({
      entry: await updateCompetitionEntryScoresForAdmin(id, {
        creativityScore,
        effortScore,
        executionScore,
      }),
    });
  } catch {
    return NextResponse.json({ error: "Unable to save the scores." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const unauthorized = await requireAdmin(request);

  if (unauthorized) {
    return unauthorized;
  }

  const payload = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = String(payload?.id || "");

  if (!idPattern.test(id)) {
    return NextResponse.json({ error: "Missing the entry's id." }, { status: 400 });
  }

  try {
    await deleteCompetitionEntryForAdmin(id);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to remove the entry." }, { status: 500 });
  }
}
