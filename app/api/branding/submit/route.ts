import { NextResponse } from "next/server";
import { requireSameOrigin } from "@/lib/adminAuth";
import {
  brandKitLimits,
  brandKitRoles,
  getBrandFileKind,
  isAcceptedBrandFile,
  normalizeHttpUrl,
  parseBrandColors,
  parseBrandFonts,
} from "@/lib/brandKitRules";
import { verifyBrandKitFolderToken } from "@/lib/brandKitToken";
import { completeGoogleDriveResumableUpload } from "@/lib/googleDrive";
import { checkRateLimit } from "@/lib/rateLimit";
import { createBrandKit } from "@/lib/supabase";
import type { BrandKitFile } from "@/types";

export const runtime = "nodejs";

type SubmittedFile = {
  fileId?: unknown;
  fileName?: unknown;
};

// Saves a brand kit for admin review. Files (if any) were already uploaded to
// Drive using sessions from /api/branding/upload-session.
export async function POST(request: Request) {
  const forbidden = requireSameOrigin(request);

  if (forbidden) {
    return forbidden;
  }

  const rateLimit = checkRateLimit(request, {
    scope: "brand-kit-submit",
    limit: 6,
    windowMs: 60 * 60 * 1000,
  });

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many brand kit submissions. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  const payload = (await request.json().catch(() => null)) as {
    teamNumber?: unknown;
    submittedBy?: unknown;
    submitterRole?: unknown;
    colors?: unknown;
    fonts?: unknown;
    guidelinesUrl?: unknown;
    notes?: unknown;
    uploadFolder?: { id?: unknown; name?: unknown; url?: unknown };
    folderToken?: unknown;
    files?: SubmittedFile[];
  } | null;
  const teamNumber = String(payload?.teamNumber || "").trim();
  const submittedBy = String(payload?.submittedBy || "").trim();
  const roleInput = String(payload?.submitterRole || "").trim();
  const submitterRole = brandKitRoles.includes(roleInput) ? roleInput : undefined;
  const colors = parseBrandColors(payload?.colors);
  const fonts = parseBrandFonts(payload?.fonts);
  const guidelinesUrl = normalizeHttpUrl(payload?.guidelinesUrl);
  const notes = String(payload?.notes || "").trim().slice(0, brandKitLimits.maxNotesLength);
  const submittedFiles = (Array.isArray(payload?.files) ? payload.files : []).slice(
    0,
    brandKitLimits.maxFiles,
  );
  const uploadFolder =
    typeof payload?.uploadFolder?.id === "string" &&
    typeof payload.uploadFolder.name === "string" &&
    typeof payload.uploadFolder.url === "string"
      ? {
          id: payload.uploadFolder.id,
          name: payload.uploadFolder.name,
          url: payload.uploadFolder.url,
        }
      : undefined;

  if (!/^\d{1,5}$/.test(teamNumber)) {
    return NextResponse.json({ error: "Please add a valid team number." }, { status: 400 });
  }

  if (!submittedBy || submittedBy.length > brandKitLimits.maxNameLength) {
    return NextResponse.json({ error: "Please add your name or handle." }, { status: 400 });
  }

  if (
    submittedFiles.length > 0 &&
    (!uploadFolder ||
      typeof payload?.folderToken !== "string" ||
      !verifyBrandKitFolderToken(payload.folderToken, uploadFolder.id, teamNumber))
  ) {
    return NextResponse.json(
      { error: "This upload expired or is invalid. Please start the brand kit again." },
      { status: 400 },
    );
  }

  if (
    submittedFiles.length === 0 &&
    colors.length === 0 &&
    fonts.length === 0 &&
    !guidelinesUrl
  ) {
    return NextResponse.json(
      { error: "Add at least one file, color, font, or guidelines link." },
      { status: 400 },
    );
  }

  try {
    const files: BrandKitFile[] = [];

    for (const file of submittedFiles) {
      const fileId = typeof file.fileId === "string" ? file.fileId.trim() : "";
      const fileName = typeof file.fileName === "string" ? file.fileName.trim() : "";

      if ((!fileId && !fileName) || (fileName && !isAcceptedBrandFile(fileName))) {
        continue;
      }

      // Confirms the file really is in Drive (and in this kit's folder when
      // only the name is known), then makes it viewable by link.
      const driveFile = await completeGoogleDriveResumableUpload({
        fileId: fileId || undefined,
        fileName: fileName || undefined,
        uploadFolder,
        requireInFolder: true,
      });

      if (!isAcceptedBrandFile(driveFile.fileName)) {
        continue;
      }

      files.push({
        fileId: driveFile.fileId,
        name: driveFile.fileName,
        kind: getBrandFileKind(driveFile.fileName),
      });
    }

    const kit = await createBrandKit({
      teamNumber,
      submittedBy,
      submitterRole,
      colors,
      fonts,
      files,
      guidelinesUrl,
      notes: notes || undefined,
      driveFolderUrl: uploadFolder
        ? `https://drive.google.com/drive/folders/${encodeURIComponent(uploadFolder.id)}`
        : undefined,
    });

    return NextResponse.json({ ok: true, id: kit.id });
  } catch (error) {
    console.error(
      "Unable to save brand kit:",
      error instanceof Error ? error.message : error,
    );

    return NextResponse.json(
      { error: "Unable to save the brand kit. Please try again." },
      { status: 500 },
    );
  }
}
