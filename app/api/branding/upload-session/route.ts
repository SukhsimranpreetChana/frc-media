import { NextResponse } from "next/server";
import { requireSameOrigin } from "@/lib/adminAuth";
import {
  brandKitLimits,
  getBrandFileMimeType,
  isAcceptedBrandFile,
} from "@/lib/brandKitRules";
import {
  createGoogleDriveBrandKitFolder,
  createGoogleDriveResumableUploadSession,
} from "@/lib/googleDrive";
import { createBrandKitFolderToken } from "@/lib/brandKitToken";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

type SessionFile = {
  clientId?: unknown;
  name?: unknown;
  size?: unknown;
};

// Starts direct-to-Drive uploads for a brand kit's files. The kit itself is
// saved afterwards by /api/branding/submit.
export async function POST(request: Request) {
  const forbidden = requireSameOrigin(request);

  if (forbidden) {
    return forbidden;
  }

  const rateLimit = checkRateLimit(request, {
    scope: "brand-kit-upload-session",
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
    files?: SessionFile[];
  } | null;
  const teamNumber = String(payload?.teamNumber || "").trim();
  const submittedBy = String(payload?.submittedBy || "").trim();
  const files = Array.isArray(payload?.files) ? payload.files : [];
  const totalBytes = files.reduce(
    (total, file) => total + (typeof file.size === "number" ? file.size : 0),
    0,
  );

  if (!/^\d{1,5}$/.test(teamNumber)) {
    return NextResponse.json({ error: "Please add a valid team number." }, { status: 400 });
  }

  if (!submittedBy || submittedBy.length > brandKitLimits.maxNameLength) {
    return NextResponse.json({ error: "Please add your name or handle." }, { status: 400 });
  }

  if (
    files.length === 0 ||
    files.length > brandKitLimits.maxFiles ||
    totalBytes > brandKitLimits.maxTotalBytes ||
    files.some(
      (file) =>
        typeof file.clientId !== "string" ||
        typeof file.name !== "string" ||
        typeof file.size !== "number" ||
        file.size <= 0 ||
        file.size > brandKitLimits.maxFileBytes ||
        !isAcceptedBrandFile(file.name),
    )
  ) {
    return NextResponse.json(
      { error: "Brand kits can include up to 25 logo, font, PDF, or ZIP files (100 MB each, 500 MB total)." },
      { status: 400 },
    );
  }

  try {
    const uploadFolder = await createGoogleDriveBrandKitFolder({ teamNumber, submittedBy });
    const sessions = await Promise.all(
      files.map(async (file) => ({
        clientId: String(file.clientId),
        ...(await createGoogleDriveResumableUploadSession({
          fileName: String(file.name),
          mimeType: getBrandFileMimeType(String(file.name)),
          size: Number(file.size),
          uploadFolder,
        })),
      })),
    );

    return NextResponse.json({
      uploadFolder,
      folderToken: createBrandKitFolderToken(uploadFolder.id, teamNumber),
      sessions,
    });
  } catch (error) {
    console.error(
      "Unable to start brand kit upload:",
      error instanceof Error ? error.message : error,
    );

    return NextResponse.json(
      { error: "Unable to start the brand kit upload. Please try again." },
      { status: 500 },
    );
  }
}
