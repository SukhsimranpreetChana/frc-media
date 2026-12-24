import { NextResponse } from "next/server";
import { requireSameOrigin } from "@/lib/adminAuth";
import {
  getCompetition,
  getCompetitionStatus,
  getEntryFileMimeType,
  getEntryFilesProblem,
  getPreviewStatus,
  parseEntryDetails,
} from "@/lib/competitions";
import { createEntryToken } from "@/lib/competitionToken";
import {
  createGoogleDriveCompetitionFolder,
  createGoogleDriveResumableUploadSession,
} from "@/lib/googleDrive";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ slug: string }> };

function fail(error: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers });
}

// Starts direct-to-Drive uploads. The entry is saved afterwards by ../submit.
export async function POST(request: Request, { params }: RouteContext) {
  const forbidden = requireSameOrigin(request);

  if (forbidden) {
    return forbidden;
  }

  const competition = getCompetition((await params).slug);

  if (!competition) {
    return fail("That competition doesn't exist.", 404);
  }

  const status =
    getPreviewStatus(request.headers.get("x-competition-preview")) ||
    getCompetitionStatus(competition);

  if (status !== "open") {
    return fail(
      status === "upcoming" ? "Submissions aren't open yet." : "Submissions are closed.",
      403,
    );
  }

  const rateLimit = checkRateLimit(request, {
    scope: "competition-upload-session",
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });

  if (!rateLimit.allowed) {
    return fail("Too many upload attempts. Please try again later.", 429, {
      "Retry-After": String(rateLimit.retryAfterSeconds),
    });
  }

  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseEntryDetails(competition, payload);

  if ("error" in parsed) {
    return fail(parsed.error, 400);
  }

  const files = (Array.isArray(payload?.files) ? payload.files : []).map(
    (file: { name?: unknown; size?: unknown } | null) => ({
      name: String(file?.name || ""),
      size: Number(file?.size),
    }),
  );
  const filesProblem = getEntryFilesProblem(competition, files);

  if (filesProblem) {
    return fail(filesProblem, 400);
  }

  try {
    const { teamNumber, handle } = parsed.details;
    const uploadFolder = await createGoogleDriveCompetitionFolder({
      competitionName: `${competition.season} ${competition.name}`,
      teamNumber,
      handle,
    });
    const sessions = await Promise.all(
      files.map((file) =>
        createGoogleDriveResumableUploadSession({
          fileName: file.name,
          mimeType: getEntryFileMimeType(file.name),
          size: file.size,
          uploadFolder,
        }),
      ),
    );

    return NextResponse.json({
      folderId: uploadFolder.id,
      token: createEntryToken({ slug: competition.slug, folderId: uploadFolder.id, teamNumber }),
      sessions,
    });
  } catch (error) {
    console.error(
      "Unable to start competition upload:",
      error instanceof Error ? error.message : error,
    );

    return fail("Unable to start the upload. Please try again.", 500);
  }
}
