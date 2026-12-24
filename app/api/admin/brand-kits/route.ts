import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { deleteGoogleDriveFileOrFolder } from "@/lib/googleDrive";
import {
  deleteBrandKitForAdmin,
  getBrandKitForAdmin,
  getBrandKitsForAdmin,
  updateBrandKitApprovalForAdmin,
} from "@/lib/supabase";

export const runtime = "nodejs";

function parseId(value: unknown) {
  const id = typeof value === "string" ? value.trim() : "";
  return /^[0-9a-fA-F-]{36}$/.test(id) ? id : "";
}

export async function GET(request: Request) {
  const unauthorized = await requireAdmin(request);

  if (unauthorized) {
    return unauthorized;
  }

  try {
    const { searchParams } = new URL(request.url);
    return NextResponse.json({
      kits: await getBrandKitsForAdmin(searchParams.get("approved") === "true"),
    });
  } catch {
    return NextResponse.json({ error: "Unable to load brand kits." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const unauthorized = await requireAdmin(request);

  if (unauthorized) {
    return unauthorized;
  }

  const payload = (await request.json().catch(() => null)) as {
    id?: unknown;
    approved?: unknown;
  } | null;
  const id = parseId(payload?.id);

  if (!id || typeof payload?.approved !== "boolean") {
    return NextResponse.json({ error: "Missing brand kit update." }, { status: 400 });
  }

  try {
    await updateBrandKitApprovalForAdmin(id, payload.approved);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to update brand kit." }, { status: 500 });
  }
}

// Removes the kit and its Drive folder. The folder URL is read from the
// database, never from the request.
export async function DELETE(request: Request) {
  const unauthorized = await requireAdmin(request);

  if (unauthorized) {
    return unauthorized;
  }

  const payload = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = parseId(payload?.id);

  if (!id) {
    return NextResponse.json({ error: "Missing brand kit id." }, { status: 400 });
  }

  try {
    const kit = await getBrandKitForAdmin(id);

    if (kit?.driveFolderUrl) {
      await deleteGoogleDriveFileOrFolder(kit.driveFolderUrl);
    }

    await deleteBrandKitForAdmin(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to remove brand kit." }, { status: 500 });
  }
}
