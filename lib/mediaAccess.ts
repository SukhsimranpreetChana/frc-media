import { hasAdminSession } from "@/lib/adminAuth";
import { getGoogleDriveFileIdFromUrl } from "@/lib/googleDrive";
import { getApprovedBrandKitFileIds, getMediaClips } from "@/lib/supabase";

// A page of media asks for many previews at once; without this, each one
// would reload every approved upload just to check its own file id.
const approvedFileIdsTtlMs = 60 * 1000;
let approvedFileIdsCache: { ids: Set<string>; expiresAt: number } | null = null;

async function getApprovedFileIds() {
  if (approvedFileIdsCache && approvedFileIdsCache.expiresAt > Date.now()) {
    return approvedFileIdsCache.ids;
  }

  const [approvedClips, brandKitFileIds] = await Promise.all([
    getMediaClips({ approved: true }),
    // Brand kits may not exist yet on older databases; clips still work.
    getApprovedBrandKitFileIds().catch(() => [] as string[]),
  ]);
  const ids = new Set([
    ...approvedClips
      .map((clip) => getGoogleDriveFileIdFromUrl(clip.videoUrl))
      .filter((id): id is string => Boolean(id)),
    ...brandKitFileIds,
  ]);

  approvedFileIdsCache = { ids, expiresAt: Date.now() + approvedFileIdsTtlMs };

  return ids;
}

// Public visitors may only read Drive files that belong to approved uploads
// or approved brand kits.
export async function canViewDriveFile(fileId: string) {
  if (await hasAdminSession()) {
    return true;
  }

  return (await getApprovedFileIds()).has(fileId);
}
