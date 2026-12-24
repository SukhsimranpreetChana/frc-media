export type Clip = {
  id: string;
  title: string;
  type: string;
  year: number;
  creator: string;
  event: string;
  description: string;
};

export type MediaClip = {
  id: string;
  teamNumber: string;
  year: number;
  videoUrl: string;
  thumbnailUrl: string;
  approved: boolean;
  title?: string;
  uploadedBy?: string;
  uploadGroupId?: string;
  driveFolderUrl?: string;
  creditRequired: boolean;
  createdAt?: string;
};

export type MediaClipRecord = {
  id: string;
  team_number: string;
  year: number;
  video_url: string;
  thumbnail_url: string;
  approved: boolean;
  title: string | null;
  uploaded_by: string | null;
  upload_group_id: string | null;
  drive_folder_url: string | null;
  credit_required?: boolean | null;
  created_at: string;
};

export type MatchVideo = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  year: number;
  eventKey: string;
  matchLabel: string;
  source: "youtube";
  popularityScore?: number;
};

export type ExternalMediaItem = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl?: string;
  year?: number;
  source: "tba" | "youtube";
  label: string;
  popularityScore?: number;
};

export type Team = {
  id: string;
  number: string;
  name: string;
  location: string;
  mediaFocus: string;
  driveUrl: string;
  tags: string[];
  description: string;
  logoUrl?: string;
  logoSource?: string;
  hasMedia?: boolean;
};

export type Commission = {
  id: string;
  title: string;
  link: string;
  costRange: string;
  createdAt?: string;
};

export type CommissionRequest = Commission;

export type FooterHandle = {
  id: string;
  handle: string;
  link: string;
  profileImageUrl?: string;
  createdAt?: string;
};

export type CommissionRecord = {
  id: string;
  title: string;
  link: string;
  cost_range: string;
  created_at: string;
};

export type CommissionRequestRecord = CommissionRecord;

export type FooterHandleRecord = {
  id: string;
  handle: string;
  link: string;
  profile_image_url: string | null;
  created_at: string;
};

export type BrandColor = {
  name?: string;
  hex: string;
};

export type BrandFont = {
  name: string;
  usage?: string;
  url?: string;
};

export type BrandKitFileKind = "logo" | "font" | "guide" | "other";

export type BrandKitFile = {
  fileId: string;
  name: string;
  kind: BrandKitFileKind;
};

export type BrandKit = {
  id: string;
  teamNumber: string;
  approved: boolean;
  submittedBy: string;
  submitterRole?: string;
  colors: BrandColor[];
  fonts: BrandFont[];
  files: BrandKitFile[];
  guidelinesUrl?: string;
  notes?: string;
  driveFolderUrl?: string;
  createdAt?: string;
};

export type BrandKitRecord = {
  id: string;
  team_number: string;
  approved: boolean;
  submitted_by: string;
  submitter_role: string | null;
  colors: BrandColor[] | null;
  fonts: BrandFont[] | null;
  files: BrandKitFile[] | null;
  guidelines_url: string | null;
  notes: string | null;
  drive_folder_url: string | null;
  created_at: string;
};

// Where a piece of branding came from. "team" means a team-submitted kit an
// admin approved; everything else was found automatically.
export type BrandSource =
  | "team"
  | "website"
  | "frc-colors"
  | "tba"
  | "frc-logos"
  | "github"
  | "youtube";

export type BrandLogo = {
  url: string;
  previewUrl: string;
  label: string;
  source: BrandSource;
  downloadUrl?: string;
};

export type BrandSwatch = {
  hex: string;
  label: string;
  source: BrandSource;
};

export type BrandFontInfo = {
  name: string;
  source: BrandSource;
  usage?: string;
  url?: string;
};

export type BrandLink = {
  label: string;
  url: string;
};

export type BrandDownload = {
  name: string;
  kind: BrandKitFileKind;
  url: string;
};

export type TeamBranding = {
  teamNumber: string;
  teamName?: string;
  website?: string;
  websiteStatus: "ok" | "none" | "failed";
  links: BrandLink[];
  logos: BrandLogo[];
  colors: BrandSwatch[];
  fonts: BrandFontInfo[];
  downloads: BrandDownload[];
  guidelinesUrl?: string;
  notes?: string;
  verifiedKit?: {
    submittedBy: string;
    createdAt?: string;
  };
};

export type CompetitionEntryFile = {
  id: string;
  name: string;
};

export type CompetitionEntry = {
  id: string;
  competitionNumber: number;
  teamNumber?: string;
  handle: string;
  contact?: string;
  submissionLink?: string;
  files: CompetitionEntryFile[];
  fileUrl: string;
  thumbnailUrl: string;
  driveFolderUrl?: string;
  creativityScore?: number;
  effortScore?: number;
  executionScore?: number;
  reviewed: boolean;
  createdAt: string;
};

export type CompetitionEntryRecord = {
  id: string;
  competition_number: number;
  team_number: string | null;
  handle: string;
  contact: string | null;
  submission_link: string | null;
  files: CompetitionEntryFile[] | null;
  file_url: string;
  thumbnail_url: string;
  drive_folder_url: string | null;
  creativity_score: number | null;
  effort_score: number | null;
  execution_score: number | null;
  reviewed: boolean | null;
  created_at: string;
};
