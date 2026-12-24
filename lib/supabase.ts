import { createClient } from "@supabase/supabase-js";
import type {
  BrandKit,
  BrandKitRecord,
  Commission,
  CommissionRecord,
  CommissionRequest,
  CommissionRequestRecord,
  CompetitionEntry,
  CompetitionEntryRecord,
  FooterHandle,
  FooterHandleRecord,
  MediaClip,
  MediaClipRecord,
} from "@/types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

function getSupabaseClient(key = supabaseAnonKey) {
  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL.");
  }

  if (!key) {
    throw new Error("Missing Supabase API key.");
  }

  return createClient(supabaseUrl, key);
}

function getSupabaseAdminClient() {
  if (!supabaseServiceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY.");
  }

  return getSupabaseClient(supabaseServiceRoleKey);
}

export function getSupabaseStatus() {
  const connected = Boolean(supabaseUrl && supabaseAnonKey);

  return {
    connected,
    message: connected
      ? "Supabase is configured."
      : "Supabase is not configured yet.",
  };
}

export function isSupabaseAdminConfigured() {
  return Boolean(supabaseUrl && supabaseServiceRoleKey);
}

function getSupabaseRestUrl(table: string) {
  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL.");
  }

  return `${supabaseUrl}/rest/v1/${table}`;
}

function getSupabaseHeaders() {
  if (!supabaseAnonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }

  return {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
    "Content-Type": "application/json",
  };
}

export function mapMediaClipRecord(record: MediaClipRecord): MediaClip {
  return {
    id: record.id,
    teamNumber: record.team_number,
    year: record.year,
    videoUrl: record.video_url,
    thumbnailUrl: record.thumbnail_url,
    approved: record.approved,
    title: record.title ?? undefined,
    uploadedBy: record.uploaded_by ?? undefined,
    uploadGroupId: record.upload_group_id ?? undefined,
    driveFolderUrl: record.drive_folder_url ?? undefined,
    creditRequired: record.credit_required ?? false,
    createdAt: record.created_at,
  };
}

export async function getMediaClips(filters?: {
  teamNumber?: string;
  uploadedBy?: string;
  year?: number;
  approved?: boolean;
  includePending?: boolean;
}) {
  const params = new URLSearchParams({
    select: "*",
    order: "year.desc,created_at.desc",
  });

  if (filters?.teamNumber) {
    params.set("team_number", `eq.${filters.teamNumber}`);
  }

  if (filters?.uploadedBy) {
    // Partial, case-insensitive match. Wildcard characters typed by the user are treated literally.
    const uploader = filters.uploadedBy.replace(/\*/g, "").replace(/[\\%_]/g, "\\$&");
    params.set("uploaded_by", `ilike.*${uploader}*`);
  }

  if (filters?.year) {
    params.set("year", `eq.${filters.year}`);
  }

  if (typeof filters?.approved === "boolean") {
    params.set("approved", `eq.${filters.approved}`);
  } else if (!filters?.includePending) {
    params.set("approved", "eq.true");
  }

  const response = await fetch(
    `${getSupabaseRestUrl("media_clips")}?${params.toString()}`,
    {
      cache: "no-store",
      headers: getSupabaseHeaders(),
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load media clips from Supabase.");
  }

  const records = (await response.json()) as MediaClipRecord[];
  return records.map(mapMediaClipRecord);
}

export async function createMediaClip(clip: Omit<MediaClip, "id" | "createdAt">) {
  const record = {
    team_number: clip.teamNumber,
    year: clip.year,
    video_url: clip.videoUrl,
    thumbnail_url: clip.thumbnailUrl,
    approved: clip.approved,
    title: clip.title ?? null,
    uploaded_by: clip.uploadedBy ?? null,
    upload_group_id: clip.uploadGroupId ?? null,
    drive_folder_url: clip.driveFolderUrl ?? null,
    credit_required: clip.creditRequired,
  };

  const { data, error } = await getSupabaseAdminClient()
    .from("media_clips")
    .insert(record)
    .select()
    .single<MediaClipRecord>();

  if (error) {
    throw new Error(`Unable to create media clip: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to create media clip: no record returned.");
  }

  return mapMediaClipRecord(data);
}

export async function submitPendingClip(input: {
  teamNumber: string;
  year: number;
  videoUrl: string;
  thumbnailUrl: string;
  title?: string;
  uploadedBy?: string;
  uploadGroupId?: string;
  driveFolderUrl?: string;
}) {
  return createMediaClip({
    title: input.title?.trim() || `FRC ${input.teamNumber} submitted clip`,
    teamNumber: input.teamNumber,
    year: input.year,
    videoUrl: input.videoUrl,
    thumbnailUrl: input.thumbnailUrl,
    approved: false,
    uploadedBy: input.uploadedBy?.trim() || undefined,
    uploadGroupId: input.uploadGroupId,
    driveFolderUrl: input.driveFolderUrl,
    creditRequired: false,
  });
}

export async function getPendingMediaClips() {
  return getPendingMediaClipsForAdmin();
}

export async function getPendingMediaClipsForAdmin() {
  const { data, error } = await getSupabaseAdminClient()
    .from("media_clips")
    .select("*")
    .eq("approved", false)
    .order("year", { ascending: false })
    .order("created_at", { ascending: false })
    .returns<MediaClipRecord[]>();

  if (error) {
    throw new Error("Unable to load pending media clips.");
  }

  return (data || []).map(mapMediaClipRecord);
}

export async function getApprovedMediaClipsForAdmin() {
  const { data, error } = await getSupabaseAdminClient()
    .from("media_clips")
    .select("*")
    .eq("approved", true)
    .order("year", { ascending: false })
    .order("created_at", { ascending: false })
    .returns<MediaClipRecord[]>();

  if (error) {
    throw new Error("Unable to load approved media clips.");
  }

  return (data || []).map(mapMediaClipRecord);
}

export async function updateMediaClipApproval(id: string, approved: boolean) {
  const { data, error } = await getSupabaseAdminClient()
    .from("media_clips")
    .update({ approved })
    .eq("id", id)
    .select()
    .single<MediaClipRecord>();

  if (error) {
    throw new Error(`Unable to update media clip: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to update media clip: no record returned.");
  }

  return mapMediaClipRecord(data);
}

export async function updateMediaClipCreditRequiredForAdmin(
  id: string,
  creditRequired: boolean,
) {
  const { data, error } = await getSupabaseAdminClient()
    .from("media_clips")
    .update({ credit_required: creditRequired })
    .eq("id", id)
    .select()
    .single<MediaClipRecord>();

  if (error) {
    throw new Error(`Unable to update media clip credit: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to update media clip credit: no record returned.");
  }

  return mapMediaClipRecord(data);
}

export async function deleteMediaClip(id: string) {
  const { error } = await getSupabaseAdminClient()
    .from("media_clips")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error(`Unable to remove media clip: ${error.message}`);
  }
}

export async function deleteMediaClipForAdmin(id: string) {
  const { error } = await getSupabaseAdminClient()
    .from("media_clips")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error("Unable to remove media clip.");
  }
}

function mapCommissionRecord(record: CommissionRecord): Commission {
  return {
    id: record.id,
    title: record.title,
    link: record.link,
    costRange: record.cost_range,
    createdAt: record.created_at,
  };
}

function mapCommissionRequestRecord(
  record: CommissionRequestRecord,
): CommissionRequest {
  return mapCommissionRecord(record);
}

function mapFooterHandleRecord(record: FooterHandleRecord): FooterHandle {
  return {
    id: record.id,
    handle: record.handle,
    link: record.link,
    profileImageUrl: record.profile_image_url ?? undefined,
    createdAt: record.created_at,
  };
}

export async function getCommissions() {
  const params = new URLSearchParams({
    select: "*",
    order: "created_at.desc",
  });
  const response = await fetch(
    `${getSupabaseRestUrl("commissions")}?${params.toString()}`,
    {
      headers: getSupabaseHeaders(),
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load commissions from Supabase.");
  }

  const records = (await response.json()) as CommissionRecord[];
  return records.map(mapCommissionRecord);
}

export async function createCommissionForAdmin(input: {
  title: string;
  link: string;
  costRange: string;
}) {
  const { data, error } = await getSupabaseAdminClient()
    .from("commissions")
    .insert({
      title: input.title,
      link: input.link,
      cost_range: input.costRange,
    })
    .select()
    .single<CommissionRecord>();

  if (error) {
    throw new Error(`Unable to create commission: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to create commission: no record returned.");
  }

  return mapCommissionRecord(data);
}

export async function deleteCommissionForAdmin(id: string) {
  const { error } = await getSupabaseAdminClient()
    .from("commissions")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error(`Unable to remove commission: ${error.message}`);
  }
}

export async function updateCommissionForAdmin(
  id: string,
  input: {
    title: string;
    link: string;
    costRange: string;
  },
) {
  const { data, error } = await getSupabaseAdminClient()
    .from("commissions")
    .update({
      title: input.title,
      link: input.link,
      cost_range: input.costRange,
    })
    .eq("id", id)
    .select()
    .single<CommissionRecord>();

  if (error) {
    throw new Error(`Unable to update commission: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to update commission: no record returned.");
  }

  return mapCommissionRecord(data);
}

export async function createCommissionRequest(input: {
  title: string;
  link: string;
  costRange: string;
}) {
  const { data, error } = await getSupabaseAdminClient()
    .from("commission_requests")
    .insert({
      title: input.title,
      link: input.link,
      cost_range: input.costRange,
    })
    .select()
    .single<CommissionRequestRecord>();

  if (error) {
    throw new Error(`Unable to create commission request: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to create commission request: no record returned.");
  }

  return mapCommissionRequestRecord(data);
}

export async function getCommissionRequestsForAdmin() {
  const { data, error } = await getSupabaseAdminClient()
    .from("commission_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<CommissionRequestRecord[]>();

  if (error) {
    throw new Error("Unable to load commission requests.");
  }

  return (data || []).map(mapCommissionRequestRecord);
}

export async function deleteCommissionRequestForAdmin(id: string) {
  const { error } = await getSupabaseAdminClient()
    .from("commission_requests")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error(`Unable to remove commission request: ${error.message}`);
  }
}

export async function getFooterHandles() {
  const params = new URLSearchParams({
    select: "*",
    order: "created_at.desc",
  });
  const response = await fetch(
    `${getSupabaseRestUrl("footer_handles")}?${params.toString()}`,
    {
      headers: getSupabaseHeaders(),
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load footer handles from Supabase.");
  }

  const records = (await response.json()) as FooterHandleRecord[];
  return records.map(mapFooterHandleRecord);
}

export async function createFooterHandleForAdmin(input: {
  handle: string;
  link: string;
  profileImageUrl?: string;
}) {
  const { data, error } = await getSupabaseAdminClient()
    .from("footer_handles")
    .insert({
      handle: input.handle,
      link: input.link,
      profile_image_url: input.profileImageUrl ?? null,
    })
    .select()
    .single<FooterHandleRecord>();

  if (error) {
    throw new Error(`Unable to create footer handle: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to create footer handle: no record returned.");
  }

  return mapFooterHandleRecord(data);
}

export async function deleteFooterHandleForAdmin(id: string) {
  const { error } = await getSupabaseAdminClient()
    .from("footer_handles")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error(`Unable to remove footer handle: ${error.message}`);
  }
}

export async function updateFooterHandleForAdmin(
  id: string,
  input: {
    handle: string;
    link: string;
    profileImageUrl?: string;
  },
) {
  const { data, error } = await getSupabaseAdminClient()
    .from("footer_handles")
    .update({
      handle: input.handle,
      link: input.link,
      profile_image_url: input.profileImageUrl ?? null,
    })
    .eq("id", id)
    .select()
    .single<FooterHandleRecord>();

  if (error) {
    throw new Error(`Unable to update footer handle: ${error.message}`);
  }

  if (!data) {
    throw new Error("Unable to update footer handle: no record returned.");
  }

  return mapFooterHandleRecord(data);
}

function mapBrandKitRecord(record: BrandKitRecord): BrandKit {
  return {
    id: record.id,
    teamNumber: record.team_number,
    approved: record.approved,
    submittedBy: record.submitted_by,
    submitterRole: record.submitter_role ?? undefined,
    colors: Array.isArray(record.colors) ? record.colors : [],
    fonts: Array.isArray(record.fonts) ? record.fonts : [],
    files: Array.isArray(record.files) ? record.files : [],
    guidelinesUrl: record.guidelines_url ?? undefined,
    notes: record.notes ?? undefined,
    driveFolderUrl: record.drive_folder_url ?? undefined,
    createdAt: record.created_at,
  };
}

// Newest approved kit for one team, read with the public key (RLS only
// returns approved rows).
export async function getApprovedBrandKit(teamNumber: string) {
  const params = new URLSearchParams({
    select: "*",
    team_number: `eq.${teamNumber}`,
    approved: "eq.true",
    order: "created_at.desc",
    limit: "1",
  });
  const response = await fetch(
    `${getSupabaseRestUrl("team_brand_kits")}?${params.toString()}`,
    {
      cache: "no-store",
      headers: getSupabaseHeaders(),
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load brand kit from Supabase.");
  }

  const records = (await response.json()) as BrandKitRecord[];
  return records[0] ? mapBrandKitRecord(records[0]) : null;
}

export async function getApprovedBrandKitFileIds() {
  const params = new URLSearchParams({
    select: "files",
    approved: "eq.true",
  });
  const response = await fetch(
    `${getSupabaseRestUrl("team_brand_kits")}?${params.toString()}`,
    {
      cache: "no-store",
      headers: getSupabaseHeaders(),
    },
  );

  if (!response.ok) {
    throw new Error("Unable to load brand kit files from Supabase.");
  }

  const records = (await response.json()) as Pick<BrandKitRecord, "files">[];
  return records.flatMap((record) =>
    (record.files || []).map((file) => file.fileId),
  );
}

export async function createBrandKit(
  kit: Omit<BrandKit, "id" | "createdAt" | "approved">,
) {
  const { data, error } = await getSupabaseAdminClient()
    .from("team_brand_kits")
    .insert({
      team_number: kit.teamNumber,
      approved: false,
      submitted_by: kit.submittedBy,
      submitter_role: kit.submitterRole || null,
      colors: kit.colors,
      fonts: kit.fonts,
      files: kit.files,
      guidelines_url: kit.guidelinesUrl || null,
      notes: kit.notes || null,
      drive_folder_url: kit.driveFolderUrl || null,
    })
    .select()
    .single<BrandKitRecord>();

  if (error || !data) {
    throw new Error(`Unable to save brand kit: ${error?.message || "no record returned"}`);
  }

  return mapBrandKitRecord(data);
}

export async function getBrandKitsForAdmin(approved: boolean) {
  const { data, error } = await getSupabaseAdminClient()
    .from("team_brand_kits")
    .select("*")
    .eq("approved", approved)
    .order("created_at", { ascending: false })
    .returns<BrandKitRecord[]>();

  if (error) {
    throw new Error("Unable to load brand kits.");
  }

  return (data || []).map(mapBrandKitRecord);
}

export async function getBrandKitForAdmin(id: string) {
  const { data, error } = await getSupabaseAdminClient()
    .from("team_brand_kits")
    .select("*")
    .eq("id", id)
    .maybeSingle<BrandKitRecord>();

  if (error) {
    throw new Error("Unable to load brand kit.");
  }

  return data ? mapBrandKitRecord(data) : null;
}

export async function updateBrandKitApprovalForAdmin(id: string, approved: boolean) {
  const { error } = await getSupabaseAdminClient()
    .from("team_brand_kits")
    .update({ approved })
    .eq("id", id);

  if (error) {
    throw new Error(`Unable to update brand kit: ${error.message}`);
  }
}

export async function deleteBrandKitForAdmin(id: string) {
  const { error } = await getSupabaseAdminClient()
    .from("team_brand_kits")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error("Unable to remove brand kit.");
  }
}

function mapCompetitionEntryRecord(record: CompetitionEntryRecord): CompetitionEntry {
  return {
    id: record.id,
    competitionNumber: record.competition_number,
    teamNumber: record.team_number ?? undefined,
    handle: record.handle,
    contact: record.contact ?? undefined,
    submissionLink: record.submission_link ?? undefined,
    files: record.files ?? [],
    fileUrl: record.file_url,
    thumbnailUrl: record.thumbnail_url,
    driveFolderUrl: record.drive_folder_url ?? undefined,
    creativityScore: record.creativity_score ?? undefined,
    effortScore: record.effort_score ?? undefined,
    executionScore: record.execution_score ?? undefined,
    reviewed: record.reviewed ?? false,
    createdAt: record.created_at,
  };
}

export async function createCompetitionEntry(
  entry: Pick<
    CompetitionEntry,
    | "competitionNumber"
    | "teamNumber"
    | "handle"
    | "contact"
    | "submissionLink"
    | "files"
    | "fileUrl"
    | "thumbnailUrl"
    | "driveFolderUrl"
  >,
) {
  const { error } = await getSupabaseAdminClient().from("competition_submissions").insert({
    competition_number: entry.competitionNumber,
    team_number: entry.teamNumber,
    handle: entry.handle,
    contact: entry.contact,
    submission_link: entry.submissionLink ?? null,
    files: entry.files,
    file_url: entry.fileUrl,
    thumbnail_url: entry.thumbnailUrl,
    drive_folder_url: entry.driveFolderUrl,
  });

  if (error) {
    throw new Error(`Unable to save competition entry: ${error.message}`);
  }
}

export async function getCompetitionEntriesForAdmin() {
  const { data, error } = await getSupabaseAdminClient()
    .from("competition_submissions")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<CompetitionEntryRecord[]>();

  if (error) {
    throw new Error(`Unable to load competition entries: ${error.message}`);
  }

  return (data || []).map(mapCompetitionEntryRecord);
}

export async function updateCompetitionEntryScoresForAdmin(
  id: string,
  scores: { creativityScore: number; effortScore: number; executionScore: number },
) {
  const { data, error } = await getSupabaseAdminClient()
    .from("competition_submissions")
    .update({
      creativity_score: scores.creativityScore,
      effort_score: scores.effortScore,
      execution_score: scores.executionScore,
      reviewed: true,
    })
    .eq("id", id)
    .select()
    .single<CompetitionEntryRecord>();

  if (error) {
    throw new Error(`Unable to save competition scores: ${error.message}`);
  }

  return mapCompetitionEntryRecord(data);
}

export async function deleteCompetitionEntryForAdmin(id: string) {
  const { error } = await getSupabaseAdminClient()
    .from("competition_submissions")
    .delete()
    .eq("id", id);

  if (error) {
    throw new Error(`Unable to remove competition entry: ${error.message}`);
  }
}
