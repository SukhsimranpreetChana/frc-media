// Every competition lives in this list. To run a new one, add an entry; the
// Competitions tab, its page, the entry form, and the admin list pick it up.
// Shared by server and browser code, so keep secrets out of it.

export type CompetitionStatus = "upcoming" | "open" | "judging" | "past";

export type CompetitionRuleSection = {
  title: string;
  items: string[];
};

export type Competition = {
  slug: string;
  // Stored with each entry. Never reuse a number (1 was the 2026 edit contest).
  number: number;
  name: string;
  season: string;
  tagline: string;
  summary: string;
  prizes: { place: string; amount: string }[];
  prizeTotal: string;
  prizeNote: string;
  opensAt: string;
  opensLabel: string;
  opensNote: string;
  closesAt: string;
  closesLabel: string;
  closesNote: string;
  // When it moves from "judging" to the past competitions list.
  endsAt: string;
  rules: CompetitionRuleSection[];
  entry: {
    noun: string;
    fileLabel: string;
    fileHelp: string;
    extensions: string[];
    maxFiles: number;
    maxTotalBytes: number;
    // Set when entries must also be posted publicly.
    linkLabel?: string;
    agreement: string;
  };
};

const gigabyte = 1024 * 1024 * 1024;

export const competitionDiscordUrl = "https://discord.gg/xCqryxThbC";

const season2027 = {
  season: "2027",
  prizes: [
    { place: "1st place", amount: "$450" },
    { place: "2nd place", amount: "$200" },
    { place: "3rd place", amount: "$100" },
  ],
  prizeTotal: "$750",
  prizeNote: "in FRCtees credit",
  opensAt: "2027-01-09T12:00:00-05:00",
  opensLabel: "Saturday, January 9, 2027",
  opensNote: "At Kickoff",
  closesAt: "2027-04-21T23:59:59-04:00",
  closesLabel: "Wednesday, April 21, 2027",
  closesNote: "11:59 PM Eastern, one week before Championship",
  endsAt: "2027-06-01T00:00:00-04:00",
};

const whoCanEnter: CompetitionRuleSection = {
  title: "Who can enter",
  items: [
    "Open to every FRC team. You don't need to have ordered from FRCtees before.",
    "Get your team's OK before you enter for them.",
    "One entry per team. If you submit again before the deadline, we judge the newest one.",
    "Your team can enter both competitions.",
    "If you're under 18, check with a parent, guardian, or mentor before you enter.",
  ],
};

const judging: CompetitionRuleSection = {
  title: "Judging",
  items: [
    "Entries are scored on creativity, effort, and execution, from 1 to 10 each. A perfect score is 30.",
    "Judges include FMC admins, FRCtees, and other FRC creators.",
    "Judging starts right after the deadline. The three highest scores win.",
  ],
};

function prizeRules(extra: string[]): CompetitionRuleSection {
  return {
    title: "Prizes",
    items: [
      "Only the top 3 win: $450 for 1st, $200 for 2nd, and $100 for 3rd.",
      "Prizes are FRCtees credit, not cash. Credit can only be spent on FRCtees services, including a bulk order.",
      "Credit expires December 31, 2027.",
      "Prizes go to the team, not to one person. We'll reach out by email, or through a ticket in the FMC Discord server.",
      "That's $1,500 in credit across both competitions, with six winners in total.",
      ...extra,
    ],
  };
}

const yourWork: CompetitionRuleSection = {
  title: "Your work",
  items: [
    "You keep your art. FMC and FRCtees don't own it.",
    "FMC and FRCtees can share entries on their websites and social media, with credit to your team.",
    "No purchase is needed to enter or win.",
    "Entries that break these rules can be disqualified.",
    "These competitions are run by FMC and sponsored by FRCtees. They aren't run or endorsed by FIRST.",
  ],
};

const deadlineRule =
  "Submissions open at Kickoff on January 9 and close Wednesday, April 21, 2027 at 11:59 PM Eastern. Late entries don't count.";

export const competitions: Competition[] = [
  {
    ...season2027,
    slug: "robot-reveal",
    number: 2,
    name: "Robot Reveal Edit",
    tagline: "Edit your team's 2027 robot reveal.",
    summary:
      "Show off your 2027 robot with the best reveal you can edit. The top 3 reveals win FRCtees credit for their team.",
    rules: [
      whoCanEnter,
      {
        title: "Your entry",
        items: [
          "Edit a reveal video for your team's 2027 robot.",
          "The FMC and FRCtees logos must both be visible at some point in the video.",
          "It has to be your own edit. Only use footage you made or have permission to use.",
          "No AI-generated video, images, voices, or music. AI-made entries don't count.",
          "Editing tools that use AI to help, like Roto Brush, auto captions, and noise removal, are fine. So is generative fill for small areas, as long as the edit itself is yours.",
          "Any song is allowed, but the platform you post on may have its own music rules.",
          "Keep it appropriate for a FIRST audience.",
        ],
      },
      {
        title: "How to submit",
        items: [
          "Post your reveal publicly on Instagram, TikTok, or YouTube.",
          "On Instagram, invite both @first.media.community and @frctees as collaborators on the post. Just tagging us isn't enough.",
          "On TikTok or YouTube, tag FMC (@first.media.community on TikTok, @FIRSTmediacommunity on YouTube) and mention FRCtees in the caption or description.",
          "Then submit it on this page with the link to your post and the final video file.",
          deadlineRule,
        ],
      },
      judging,
      prizeRules([]),
      yourWork,
    ],
    entry: {
      noun: "reveal",
      fileLabel: "Final video",
      fileHelp: "One video file, up to 10 GB (MP4, MOV, M4V, WEBM, MKV, or AVI).",
      extensions: ["mp4", "mov", "m4v", "webm", "mkv", "avi"],
      maxFiles: 1,
      maxTotalBytes: 10 * gigabyte,
      linkLabel: "Link to your public post",
      agreement:
        "My team is OK with this entry, both logos are visible in the video, it isn't AI-generated, and I agree to the rules on this page.",
    },
  },
  {
    ...season2027,
    slug: "shirt-design",
    number: 3,
    name: "Team Shirt Design",
    tagline: "Design your team's 2027 shirt.",
    summary:
      "Design the shirt your team wants to wear all season. The top 3 designs win FRCtees credit for their team.",
    rules: [
      whoCanEnter,
      {
        title: "Your entry",
        items: [
          "Design a 2027 shirt for your team. Show the front, plus the back and sleeves if you use them.",
          "Already made your 2027 shirt? You can enter it. It doesn't have to be new.",
          "The FMC and FRCtees logos must both be visible in your entry, even if your shirt is already made. Put them on the shirt or add them to the mockup.",
          "It has to be your own design. Only use art and fonts you made or have permission to use.",
          "No AI-generated art. AI-made entries don't count.",
          "Design tools that use AI to help, like background removal and object selection, are fine. So is generative fill for small areas, as long as the design itself is yours.",
          "You don't have to print the shirt or order it from FRCtees.",
          "Keep it appropriate for a FIRST audience.",
        ],
      },
      {
        title: "How to submit",
        items: [
          "Submit your design on this page. You can upload up to 5 files, like a mockup and the artwork.",
          "Include at least one PNG, JPG, or PDF so the judges can open it.",
          deadlineRule,
        ],
      },
      judging,
      prizeRules([
        "Winning teams can choose to fundraise by selling their design through an FRCtees store. It's optional.",
      ]),
      yourWork,
    ],
    entry: {
      noun: "design",
      fileLabel: "Design files",
      fileHelp:
        "Up to 5 files, 500 MB total. Include at least one PNG, JPG, or PDF. You can also add WEBP, SVG, AI, PSD, EPS, or ZIP.",
      extensions: ["png", "jpg", "jpeg", "pdf", "webp", "svg", "ai", "psd", "eps", "zip"],
      maxFiles: 5,
      maxTotalBytes: 0.5 * gigabyte,
      agreement:
        "My team is OK with this entry, both logos are visible in it, it isn't AI-generated, and I agree to the rules on this page.",
    },
  },
];

export function getCompetition(slug: string) {
  return competitions.find((competition) => competition.slug === slug);
}

export function getCompetitionStatus(
  competition: Competition,
  now = Date.now(),
): CompetitionStatus {
  if (now < Date.parse(competition.opensAt)) {
    return "upcoming";
  }

  if (now <= Date.parse(competition.closesAt)) {
    return "open";
  }

  return now < Date.parse(competition.endsAt) ? "judging" : "past";
}

// Local development only: ?preview=open (or upcoming, judging, past, none)
// shows a page as it will look later. Ignored on the live site.
export function getPreviewStatus(value: string | string[] | null | undefined) {
  if (process.env.NODE_ENV === "production" || typeof value !== "string") {
    return undefined;
  }

  return (["upcoming", "open", "judging", "past", "none"] as const).find(
    (status) => status === value,
  );
}

export const entryLimits = {
  maxNameLength: 80,
  maxContactLength: 120,
  maxUrlLength: 500,
};

const mimeTypesByExtension: Record<string, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  ai: "application/postscript",
  eps: "application/postscript",
  psd: "image/vnd.adobe.photoshop",
  zip: "application/zip",
};

function getExtension(fileName: string) {
  return fileName.split(".").pop()?.toLowerCase() || "";
}

export function getEntryFileMimeType(fileName: string) {
  return mimeTypesByExtension[getExtension(fileName)] || "application/octet-stream";
}

export function isAcceptedEntryFile(competition: Competition, fileName: string) {
  return fileName.includes(".") && competition.entry.extensions.includes(getExtension(fileName));
}

/** What's wrong with these files, or undefined. The form and the server both use this. */
export function getEntryFilesProblem(
  competition: Competition,
  files: { name: string; size: number }[],
) {
  const { entry } = competition;

  if (files.length === 0) {
    return "Choose a file to submit.";
  }

  if (files.length > entry.maxFiles) {
    return entry.maxFiles === 1
      ? "Choose just one file."
      : `Choose up to ${entry.maxFiles} files.`;
  }

  if (files.some((file) => !isAcceptedEntryFile(competition, file.name))) {
    return `That file type isn't accepted. ${entry.fileHelp}`;
  }

  if (files.some((file) => !(file.size > 0))) {
    return "One of those files is empty.";
  }

  if (files.reduce((total, file) => total + file.size, 0) > entry.maxTotalBytes) {
    return `Those files are too big. ${entry.fileHelp}`;
  }

  if (
    !entry.extensions.includes("mp4") &&
    !files.some((file) => ["png", "jpg", "jpeg", "pdf"].includes(getExtension(file.name)))
  ) {
    return "Add at least one PNG, JPG, or PDF so the judges can open it.";
  }

  return undefined;
}

export type EntryDetails = {
  teamNumber: string;
  handle: string;
  contact: string;
  submissionLink?: string;
};

/** Clean and check the text fields. Returns the cleaned details or an error message. */
export function parseEntryDetails(
  competition: Competition,
  input: Record<string, unknown> | null,
): { details: EntryDetails } | { error: string } {
  const read = (value: unknown) =>
    typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  const teamNumber = read(input?.teamNumber);
  const handle = read(input?.handle);
  const contactMethod = read(input?.contactMethod);
  let contact = read(input?.contact);
  const submissionLink = read(input?.submissionLink);

  if (!/^[1-9]\d{0,4}$/.test(teamNumber)) {
    return { error: "Enter your FRC team number." };
  }

  if (!handle || handle.length > entryLimits.maxNameLength) {
    return { error: "Enter your name or handle (80 characters or less)." };
  }

  if (contactMethod === "discord") {
    // Current usernames are 2 to 32 lowercase letters, numbers, dots, and underscores.
    const username = contact.replace(/^@/, "").toLowerCase();

    if (!/^[a-z0-9_.]{2,32}$/.test(username)) {
      return { error: "Enter your Discord username, not your display name. It has no spaces, like fmc.editor" };
    }

    contact = `Discord: ${username}`;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) || contact.length > entryLimits.maxContactLength) {
    return { error: "Enter a team or mentor email, like team@example.com." };
  }

  if (!competition.entry.linkLabel) {
    return { details: { teamNumber, handle, contact } };
  }

  try {
    const url = new URL(submissionLink);

    if (!["https:", "http:"].includes(url.protocol) || submissionLink.length > entryLimits.maxUrlLength) {
      throw new Error("Not a web link.");
    }
  } catch {
    return { error: "Enter the full link to your public post, starting with https://" };
  }

  return { details: { teamNumber, handle, contact, submissionLink } };
}
