import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { deleteGoogleDriveFileOrFolder, trashGoogleDriveFile } from "@/lib/googleDrive";
import {
  deleteBrandKitForAdmin,
  getBrandKitForAdmin,
  getBrandKitsForAdmin,
  updateBrandKitApprovalForAdmin,
  updateBrandKitItemsForAdmin,
} from "@/lib/supabase";

export const runtime = "nodejs";

function parseId(value: unknown) {
  const id = typeof value === "string" ? value.trim() : "";
  return /^[0-9a-fA-F-]{36}$/.test(id) ? id : "";
}

type RemoveItem = { type?: unknown; key?: unknown };

// Takes one file, color or font out of a kit and leaves the rest alone.
async function removeKitItem(id: string, item: RemoveItem) {
  const kit = await getBrandKitForAdmin(id);

  if (!kit) {
    return NextResponse.json({ error: "That brand kit no longer exists." }, { status: 404 });
  }

  const files = kit.files.filter((file) => item.type !== "file" || file.fileId !== item.key);
  const colors = kit.colors.filter((color) => item.type !== "color" || color.hex !== item.key);
  const fonts = kit.fonts.filter((font) => item.type !== "font" || font.name !== item.key);
  const remaining = files.length + colors.length + fonts.length;

  if (remaining === kit.files.length + kit.colors.length + kit.fonts.length) {
    return NextResponse.json(
      { error: "That was already removed. Refresh the page." },
      { status: 404 },
    );
  }

  if (remaining === 0) {
    return NextResponse.json(
      { error: "That's the last thing in this kit. Remove the whole kit instead." },
      { status: 400 },
    );
  }

  // Save first, so the site never points at a file that's already gone.
  if (item.type === "file") {
    await updateBrandKitItemsForAdmin(id, { files });
  } else if (item.type === "color") {
    await updateBrandKitItemsForAdmin(id, { colors });
  } else {
    await updateBrandKitItemsForAdmin(id, { fonts });
  }

  let warning: string | undefined;

  if (item.type === "file") {
    try {
      await trashGoogleDriveFile(String(item.key));
    } catch {
      warning = "Removed from the kit, but the file is still in the Drive folder.";
    }
  }

  return NextResponse.json({ kit: { ...kit, files, colors, fonts }, warning });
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
    remove?: RemoveItem;
  } | null;
  const id = parseId(payload?.id);

  if (id && payload?.remove) {
    const { type, key } = payload.remove;

    if (!["file", "color", "font"].includes(String(type)) || typeof key !== "string" || !key) {
      return NextResponse.json({ error: "Missing brand kit item." }, { status: 400 });
    }

    try {
      return await removeKitItem(id, payload.remove);
    } catch {
      return NextResponse.json({ error: "Unable to update brand kit." }, { status: 500 });
    }
  }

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
