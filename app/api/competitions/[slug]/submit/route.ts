import { NextResponse } from "next/server";
import { requireSameOrigin } from "@/lib/adminAuth";
import {
  getCompetition,
  getCompetitionStatus,
  getPreviewStatus,
  isAcceptedEntryFile,
  parseEntryDetails,
} from "@/lib/competitions";
import { readEntryToken } from "@/lib/competitionToken";
import { completeGoogleDriveResumableUpload } from "@/lib/googleDrive";
import { checkRateLimit } from "@/lib/rateLimit";
import { createCompetitionEntry } from "@/lib/supabase";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ slug: string }> };

function fail(error: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers });
}

// Saves an entry for judging. Its files were already uploaded to Drive using
// sessions from ../upload-session.
export async function POST(request: Request, { params }: RouteContext) {
  const forbidden = requireSameOrigin(request);

  if (forbidden) {
    return forbidden;
  }

  const competition = getCompetition((await params).slug);

  if (!competition) {
    return fail("That competition doesn't exist.", 404);
  }

  const rateLimit = checkRateLimit(request, {
    scope: "competition-submit",
    limit: 30,
    windowMs: 60 * 60 * 1000,
  });

  if (!rateLimit.allowed) {
    return fail("Too many attempts. Please try again later.", 429, {
      "Retry-After": String(rateLimit.retryAfterSeconds),
    });
  }

  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseEntryDetails(competition, payload);

  if ("error" in parsed) {
    return fail(parsed.error, 400);
  }

  const { details } = parsed;
  const folderId = typeof payload?.folderId === "string" ? payload.folderId : "";
  const token = typeof payload?.token === "string" ? payload.token : "";
  const startedAt = readEntryToken(token, {
    slug: competition.slug,
    folderId,
    teamNumber: details.teamNumber,
  });

  if (!startedAt) {
    return fail("This upload expired. Please submit your entry again.", 400);
  }

  // An upload that started before the deadline still counts if it finishes after.
  const status =
    getPreviewStatus(request.headers.get("x-competition-preview")) ||
    getCompetitionStatus(competition, startedAt);

  if (status !== "open") {
    return fail("Submissions are closed.", 403);
  }

  const submittedFiles = (Array.isArray(payload?.files) ? payload.files : []) as ({
    fileId?: unknown;
    fileName?: unknown;
  } | null)[];

  if (submittedFiles.length === 0 || submittedFiles.length > competition.entry.maxFiles) {
    return fail("Missing the uploaded files.", 400);
  }

  const folderUrl = `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;

  try {
    const files = [];

    for (const file of submittedFiles) {
      // Confirms the file really is in this entry's folder, then makes it
      // viewable by link so the judges can open it.
      const driveFile = await completeGoogleDriveResumableUpload({
        fileId: typeof file?.fileId === "string" ? file.fileId : undefined,
        fileName: typeof file?.fileName === "string" ? file.fileName : undefined,
        uploadFolder: { id: folderId, name: "", url: folderUrl },
        requireInFolder: true,
      });

      if (!isAcceptedEntryFile(competition, driveFile.fileName)) {
        return fail("That file type isn't accepted.", 400);
      }

      files.push(driveFile);
    }

    await createCompetitionEntry({
      competitionNumber: competition.number,
      ...details,
      files: files.map((file) => ({ id: file.fileId, name: file.fileName })),
      fileUrl: files[0].viewUrl,
      thumbnailUrl: files[0].thumbnailUrl,
      driveFolderUrl: folderUrl,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      "Unable to save competition entry:",
      error instanceof Error ? error.message : error,
    );

    return fail("Your files uploaded, but the entry didn't save. Please try again.", 500);
  }
}
