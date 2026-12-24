import { createHmac, timingSafeEqual } from "crypto";

// The brand kit upload folder is created by the server, but the browser sends
// it back when submitting. Signing it stops someone from pointing a submission
// at a different Drive folder (and making its files public).
const maxTokenAgeMs = 6 * 60 * 60 * 1000;

function getSecret() {
  const secret = process.env.GOOGLE_OAUTH_STATE_SECRET || process.env.ADMIN_SESSION_SECRET;

  if (!secret) {
    throw new Error("Missing a signing secret for brand kit uploads.");
  }

  return secret;
}

function sign(folderId: string, teamNumber: string, createdAt: number) {
  return createHmac("sha256", getSecret())
    .update(`brand-kit.${folderId}.${teamNumber}.${createdAt}`)
    .digest("base64url");
}

export function createBrandKitFolderToken(folderId: string, teamNumber: string) {
  const createdAt = Date.now();
  return `${createdAt}.${sign(folderId, teamNumber, createdAt)}`;
}

export function verifyBrandKitFolderToken(token: string, folderId: string, teamNumber: string) {
  const [createdAtValue, signature] = token.split(".");
  const createdAt = Number(createdAtValue);

  if (!createdAt || !signature || Date.now() - createdAt > maxTokenAgeMs) {
    return false;
  }

  const expected = Buffer.from(sign(folderId, teamNumber, createdAt));
  const received = Buffer.from(signature);

  return expected.length === received.length && timingSafeEqual(expected, received);
}
