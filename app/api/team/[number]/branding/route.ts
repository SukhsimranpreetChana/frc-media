import { NextResponse } from "next/server";
import { getApprovedBrandKit } from "@/lib/supabase";
import { getTeamBranding } from "@/lib/teamBranding";

type RouteContext = {
  params: Promise<{
    number: string;
  }>;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidTeamNumber(teamNumber: string) {
  return /^\d{1,5}$/.test(teamNumber);
}

export async function GET(_request: Request, context: RouteContext) {
  const { number } = await context.params;
  const teamNumber = number.trim();

  if (!isValidTeamNumber(teamNumber)) {
    return NextResponse.json({ error: "Invalid team number." }, { status: 400 });
  }

  // Without Supabase (or before the table exists) the automatic sources still work.
  const verifiedKit = await getApprovedBrandKit(teamNumber).catch(() => null);

  try {
    const branding = await getTeamBranding(teamNumber, verifiedKit);

    return NextResponse.json(branding, {
      headers: {
        "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load team branding." },
      { status: 500 },
    );
  }
}
