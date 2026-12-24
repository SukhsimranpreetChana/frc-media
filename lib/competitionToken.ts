import { createHmac, timingSafeEqual } from "crypto";

// The server makes the upload folder, but the browser sends it back when
// submitting. Signing it stops an entry from pointing at another Drive folder.
// Long enough for a 10 GB video on a slow connection.
const maxTokenAgeMs = 24 * 60 * 60 * 1000;

type SignedFields = { slug: string; folderId: string; teamNumber: string };

function sign({ slug, folderId, teamNumber }: SignedFields, createdAt: number) {
  const secret = process.env.GOOGLE_OAUTH_STATE_SECRET || process.env.ADMIN_SESSION_SECRET;

  if (!secret) {
    throw new Error("Missing a signing secret for competition uploads.");
  }

  return createHmac("sha256", secret)
    .update(`competition.${slug}.${folderId}.${teamNumber}.${createdAt}`)
    .digest("base64url");
}

export function createEntryToken(fields: SignedFields) {
  const createdAt = Date.now();

  return `${createdAt}.${sign(fields, createdAt)}`;
}

/** When the upload started, or undefined if the token is wrong or expired. */
export function readEntryToken(token: string, fields: SignedFields) {
  const [createdAtValue, signature] = token.split(".");
  const createdAt = Number(createdAtValue);

  if (!createdAt || !signature || Date.now() - createdAt > maxTokenAgeMs) {
    return undefined;
  }

  const expected = Buffer.from(sign(fields, createdAt));
  const received = Buffer.from(signature);

  return expected.length === received.length && timingSafeEqual(expected, received)
    ? createdAt
    : undefined;
}
