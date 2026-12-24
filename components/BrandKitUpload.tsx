"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import {
  brandKitAcceptedExtensions,
  brandKitLimits,
  brandKitRoles,
  getBrandFileKind,
  getBrandFileMimeType,
  isAcceptedBrandFile,
  normalizeHexColor,
} from "@/lib/brandKitRules";
import {
  formatBytes,
  readJsonResponse,
  uploadFileToGoogleDrive,
} from "@/lib/driveUploadClient";

type BrandKitUploadProps = {
  initialTeamNumber?: string;
};

type ColorRow = { id: number; name: string; hex: string };
type FontRow = { id: number; name: string; usage: string; url: string };

type SessionResponse = {
  error?: string;
  uploadFolder?: { id: string; name: string; url: string };
  folderToken?: string;
  sessions?: { clientId: string; uploadUrl: string; fileName: string }[];
};

const inputClass =
  "mt-2 h-11 w-full rounded-md border-2 border-[#17001C] bg-[#F4E7E7] px-4 text-sm text-[#17001C] outline-none ring-[#A335E6]/20 focus:border-[#7137E3] focus:ring-4";
const smallButtonClass =
  "font-primary rounded-md bg-[#17001C] px-3 py-2 text-xs text-white hover:bg-[#72007E] disabled:opacity-50";
const fileKindLabels = { logo: "Logo", font: "Font", guide: "Guide", other: "File" };
const fontUsages = ["Headings", "Body text", "Logo / wordmark", "Accent", "Other"];

let nextRowId = 1;

function getFileKey(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function getDigitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

function hasDraggedFiles(event: { dataTransfer: DataTransfer | null }) {
  return Boolean(event.dataTransfer?.types.includes("Files"));
}

function newColorRow(): ColorRow {
  return { id: nextRowId++, name: "", hex: "" };
}

function newFontRow(): FontRow {
  return { id: nextRowId++, name: "", usage: "", url: "" };
}

export default function BrandKitUpload({ initialTeamNumber = "" }: BrandKitUploadProps) {
  const [teamNumber, setTeamNumber] = useState(getDigitsOnly(initialTeamNumber));
  const [submittedBy, setSubmittedBy] = useState("");
  const [role, setRole] = useState("");
  const [colors, setColors] = useState<ColorRow[]>(() => [newColorRow(), newColorRow()]);
  const [fonts, setFonts] = useState<FontRow[]>(() => [newFontRow()]);
  const [guidelinesUrl, setGuidelinesUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [skippedMessage, setSkippedMessage] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  function addFiles(incoming: File[]) {
    const accepted = incoming.filter((file) => isAcceptedBrandFile(file.name));
    const skipped = incoming.filter((file) => !isAcceptedBrandFile(file.name));

    setSkippedMessage(
      skipped.length > 0
        ? `Skipped ${skipped.map((file) => file.name).join(", ")}: not a logo, font, PDF, or ZIP file.`
        : "",
    );
    setFiles((current) => {
      const keys = new Set(current.map(getFileKey));
      return [...current, ...accepted.filter((file) => !keys.has(getFileKey(file)))].slice(
        0,
        brandKitLimits.maxFiles,
      );
    });
  }

  function updateColor(id: number, patch: Partial<ColorRow>) {
    setColors((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function updateFont(id: number, patch: Partial<FontRow>) {
    setFonts((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function resetForm() {
    setTeamNumber(getDigitsOnly(initialTeamNumber));
    setSubmittedBy("");
    setRole("");
    setColors([newColorRow(), newColorRow()]);
    setFonts([newFontRow()]);
    setGuidelinesUrl("");
    setNotes("");
    setFiles([]);
    setHasAcceptedTerms(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const filledColors = colors.filter((row) => row.hex.trim());
    const invalidColor = filledColors.find((row) => !normalizeHexColor(row.hex));
    const cleanColors = filledColors.map((row) => ({
      name: row.name.trim(),
      hex: normalizeHexColor(row.hex),
    }));
    const cleanFonts = fonts
      .filter((row) => row.name.trim())
      .map((row) => ({ name: row.name.trim(), usage: row.usage, url: row.url.trim() }));
    const totalBytes = files.reduce((total, file) => total + file.size, 0);

    if (!hasAcceptedTerms) {
      setMessage("Confirm you have permission to share this brand kit first.");
      return;
    }

    if (!teamNumber || !submittedBy.trim()) {
      setMessage("Add a team number and your name or handle.");
      return;
    }

    if (invalidColor) {
      setMessage(`"${invalidColor.hex}" is not a HEX color. Use a format like #F85259.`);
      return;
    }

    if (!files.length && !cleanColors.length && !cleanFonts.length && !guidelinesUrl.trim()) {
      setMessage("Add at least one file, color, font, or guidelines link.");
      return;
    }

    if (
      files.some((file) => file.size > brandKitLimits.maxFileBytes) ||
      totalBytes > brandKitLimits.maxTotalBytes
    ) {
      setMessage(
        `Files can be up to ${formatBytes(brandKitLimits.maxFileBytes)} each and ${formatBytes(brandKitLimits.maxTotalBytes)} total.`,
      );
      return;
    }

    setIsSubmitting(true);

    try {
      let session: SessionResponse | null = null;
      const uploadedFiles: { fileId?: string; fileName: string }[] = [];

      if (files.length > 0) {
        setMessage("Starting upload...");
        setProgress(0);

        const sessionResponse = await fetch("/api/branding/upload-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teamNumber,
            submittedBy: submittedBy.trim(),
            files: files.map((file) => ({
              clientId: getFileKey(file),
              name: file.name,
              size: file.size,
            })),
          }),
        });
        session = await readJsonResponse<SessionResponse>(sessionResponse);

        if (!sessionResponse.ok || !session?.sessions || !session.uploadFolder) {
          throw new Error(session?.error || "Unable to start the upload.");
        }

        let completedBytes = 0;

        for (const [index, file] of files.entries()) {
          const fileSession = session.sessions.find(
            (item) => item.clientId === getFileKey(file),
          );

          if (!fileSession) {
            throw new Error(`Unable to start upload for ${file.name}.`);
          }

          setMessage(`Uploading ${file.name} (${index + 1}/${files.length})...`);

          const fileId = await uploadFileToGoogleDrive({
            file,
            uploadUrl: fileSession.uploadUrl,
            contentType: getBrandFileMimeType(file.name),
            onProgress: (uploadedBytes) =>
              setProgress(Math.min(100, Math.round(((completedBytes + uploadedBytes) / totalBytes) * 100))),
          });

          completedBytes += file.size;
          uploadedFiles.push({ fileId, fileName: fileSession.fileName });
        }
      }

      setMessage("Saving your brand kit...");

      const submitResponse = await fetch("/api/branding/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamNumber,
          submittedBy: submittedBy.trim(),
          submitterRole: role,
          colors: cleanColors,
          fonts: cleanFonts,
          guidelinesUrl: guidelinesUrl.trim(),
          notes: notes.trim(),
          uploadFolder: session?.uploadFolder,
          folderToken: session?.folderToken,
          files: uploadedFiles,
        }),
      });
      const submitData = await readJsonResponse<{ error?: string }>(submitResponse);

      if (!submitResponse.ok) {
        throw new Error(submitData?.error || "Unable to save the brand kit.");
      }

      setProgress(files.length > 0 ? 100 : null);
      setMessage(
        `Thanks! FRC ${teamNumber}'s brand kit was sent for review. Once approved it shows up in the Branding section of the team's page.`,
      );
      resetForm();
    } catch (error) {
      setMessage(`Submission failed: ${error instanceof Error ? error.message : "Please try again."}`);
      setProgress(null);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="scrap-card scrap-card--taped p-4 sm:p-5" id="upload-media" onSubmit={handleSubmit}>
      <h2 className="text-lg text-[#17001C]">Submit a team brand kit</h2>
      <p className="mt-2 text-sm text-[#17001C]/80">
        Share your team&apos;s official logos, colors, and fonts so creators use
        the right ones. After an admin approves it, it shows on your team&apos;s
        page as &quot;Verified by team&quot; above anything found automatically.
      </p>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block text-sm text-[#17001C]/80">
          Team Number
          <input
            className={inputClass}
            inputMode="numeric"
            maxLength={5}
            onChange={(event) => setTeamNumber(getDigitsOnly(event.target.value))}
            pattern="[0-9]*"
            required
            value={teamNumber}
          />
        </label>
        <label className="block text-sm text-[#17001C]/80">
          Your connection to the team
          <select className={inputClass} onChange={(event) => setRole(event.target.value)} value={role}>
            <option value="">Choose one</option>
            {brandKitRoles.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-[#17001C]/80 md:col-span-2">
          Submitted By
          <input
            className={inputClass}
            maxLength={brandKitLimits.maxNameLength}
            onChange={(event) => setSubmittedBy(event.target.value)}
            placeholder="@handle or name, shown with the approved kit"
            required
            value={submittedBy}
          />
        </label>
      </div>

      <fieldset className="mt-6">
        <legend className="text-base text-[#17001C]">Colors</legend>
        <p className="mt-1 text-xs text-[#17001C]/70">Your official HEX codes, like #F85259.</p>
        <div className="mt-3 grid gap-3">
          {colors.map((row) => {
            const hex = normalizeHexColor(row.hex);

            return (
              <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_auto]" key={row.id}>
                <input
                  aria-label="Pick color"
                  className="h-11 w-11 cursor-pointer rounded-md border-2 border-[#17001C] bg-transparent p-0.5"
                  onChange={(event) => updateColor(row.id, { hex: event.target.value.toUpperCase() })}
                  type="color"
                  value={hex || "#FFFFFF"}
                />
                <input
                  aria-label="Color HEX code"
                  className={`${inputClass} !mt-0`}
                  maxLength={7}
                  onChange={(event) => updateColor(row.id, { hex: event.target.value })}
                  placeholder="#000000"
                  value={row.hex}
                />
                <input
                  aria-label="Color name"
                  className={`${inputClass} order-last col-span-3 !mt-0 sm:order-none sm:col-span-1`}
                  maxLength={40}
                  onChange={(event) => updateColor(row.id, { name: event.target.value })}
                  placeholder="Name (e.g. Primary)"
                  value={row.name}
                />
                <button
                  className={smallButtonClass}
                  disabled={isSubmitting}
                  onClick={() => setColors((current) => current.filter((item) => item.id !== row.id))}
                  type="button"
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>
        {colors.length < brandKitLimits.maxColors ? (
          <button className={`${smallButtonClass} mt-3`} onClick={() => setColors((current) => [...current, newColorRow()])} type="button">
            Add color
          </button>
        ) : null}
      </fieldset>

      <fieldset className="mt-6">
        <legend className="text-base text-[#17001C]">Fonts</legend>
        <p className="mt-1 text-xs text-[#17001C]/70">
          Font names and where to get them. Add a link if it&apos;s on Google Fonts or similar.
        </p>
        <div className="mt-3 grid gap-3">
          {fonts.map((row) => (
            <div className="grid gap-2 rounded-md border-2 border-[#17001C]/20 p-3 sm:grid-cols-[minmax(0,1fr)_10rem] sm:border-0 sm:p-0 md:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1fr)_auto] md:items-end" key={row.id}>
              <input
                aria-label="Font name"
                className={`${inputClass} !mt-0`}
                maxLength={60}
                onChange={(event) => updateFont(row.id, { name: event.target.value })}
                placeholder="Font name"
                value={row.name}
              />
              <select
                aria-label="Font usage"
                className={`${inputClass} !mt-0`}
                onChange={(event) => updateFont(row.id, { usage: event.target.value })}
                value={row.usage}
              >
                <option value="">Used for...</option>
                {fontUsages.map((usage) => (
                  <option key={usage} value={usage}>
                    {usage}
                  </option>
                ))}
              </select>
              <input
                aria-label="Font link"
                className={`${inputClass} !mt-0`}
                onChange={(event) => updateFont(row.id, { url: event.target.value })}
                placeholder="Link (optional)"
                type="url"
                value={row.url}
              />
              <button
                className={smallButtonClass}
                disabled={isSubmitting}
                onClick={() => setFonts((current) => current.filter((item) => item.id !== row.id))}
                type="button"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        {fonts.length < brandKitLimits.maxFonts ? (
          <button className={`${smallButtonClass} mt-3`} onClick={() => setFonts((current) => [...current, newFontRow()])} type="button">
            Add font
          </button>
        ) : null}
      </fieldset>

      <div className="mt-6 text-sm text-[#17001C]/80">
        <span className="text-base text-[#17001C]">Files</span>
        <p className="mt-1 text-xs text-[#17001C]/70">
          Logos (PNG, SVG, JPG, WEBP, AI, EPS), font files, brand guide PDFs, or a ZIP.
          Only upload font files you&apos;re allowed to share; otherwise just list the font above.
        </p>
        <input
          accept={brandKitAcceptedExtensions.map((extension) => `.${extension}`).join(",")}
          className="sr-only"
          id="brand-kit-files"
          multiple
          onChange={(event) => {
            addFiles(Array.from(event.target.files || []));
            event.target.value = "";
          }}
          type="file"
        />
        <div
          className={`upload-drop-zone mt-2 flex flex-col items-center gap-3 rounded-md border-2 border-dashed p-6 text-center ${isDragging ? "upload-drop-zone--active" : ""}`}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setIsDragging(false);
            }
          }}
          onDragOver={(event) => {
            if (hasDraggedFiles(event) && !isSubmitting) {
              event.preventDefault();
              setIsDragging(true);
            }
          }}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);

            if (!isSubmitting) {
              addFiles(Array.from(event.dataTransfer.files));
            }
          }}
        >
          <p className="font-primary text-base text-[#17001C]">
            {isDragging ? "Drop to add files" : "Drag & drop brand files here"}
          </p>
          <p className="text-xs text-[#17001C]/80">or</p>
          <label
            className="font-primary fmc-file-picker inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-md bg-[#F85259] px-4 text-center text-sm text-white sm:w-auto"
            htmlFor="brand-kit-files"
          >
            Choose files
          </label>
          {skippedMessage ? <p className="text-xs text-[#F85259]">{skippedMessage}</p> : null}
        </div>
        {files.length > 0 ? (
          <ul className="mt-3 grid gap-2">
            {files.map((file) => (
              <li
                className="flex flex-col gap-2 rounded-md bg-[#F4E7E7] px-3 py-2 text-sm text-[#17001C] sm:flex-row sm:items-center sm:justify-between"
                key={getFileKey(file)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="scrap-chip shrink-0 rounded-md px-2 py-0.5 text-xs">
                    {fileKindLabels[getBrandFileKind(file.name)]}
                  </span>
                  <span className="overflow-wrap-anywhere">{file.name}</span>
                  <span className="shrink-0 text-xs text-[#17001C]/60">{formatBytes(file.size)}</span>
                </span>
                <button
                  className={smallButtonClass}
                  disabled={isSubmitting}
                  onClick={() =>
                    setFiles((current) => current.filter((item) => getFileKey(item) !== getFileKey(file)))
                  }
                  type="button"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="mt-6 grid gap-4">
        <label className="block text-sm text-[#17001C]/80">
          Brand guidelines link
          <input
            className={inputClass}
            onChange={(event) => setGuidelinesUrl(event.target.value)}
            placeholder="Optional: link to a brand guide, Drive folder, or Canva kit"
            type="url"
            value={guidelinesUrl}
          />
        </label>
        <label className="block text-sm text-[#17001C]/80">
          Notes
          <textarea
            className="mt-2 min-h-24 w-full rounded-md border-2 border-[#17001C] bg-[#F4E7E7] px-4 py-3 text-sm text-[#17001C] outline-none ring-[#A335E6]/20 focus:border-[#7137E3] focus:ring-4"
            maxLength={brandKitLimits.maxNotesLength}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Optional: usage rules, like 'use the white logo on dark backgrounds'"
            value={notes}
          />
        </label>
      </div>

      <section className="mt-5 rounded-md border-2 border-[#F85259] bg-[#F4E7E7] p-4 text-sm text-[#17001C]">
        <h3 className="text-base text-[#17001C]">Before you submit</h3>
        <div className="mt-3 grid gap-2 text-sm leading-6 text-[#17001C]/80">
          <p>
            Only submit branding for a team you&apos;re on, mentor, or have permission
            from. Admins review every kit and may contact the team to confirm.
          </p>
          <p>
            Approved kits are public: anyone can view and download the files from
            the team&apos;s page. Read the full{" "}
            <Link
              className="font-semibold text-[#72007E] underline decoration-[#F85259] decoration-2 underline-offset-4"
              href="/terms"
              target="_blank"
            >
              Terms of Service
            </Link>
            .
          </p>
        </div>
        <label className="mt-4 flex items-start gap-3 text-sm font-semibold text-[#17001C]">
          <input
            checked={hasAcceptedTerms}
            className="mt-1 h-4 w-4 accent-[#7137E3]"
            disabled={isSubmitting}
            onChange={(event) => setHasAcceptedTerms(event.target.checked)}
            type="checkbox"
          />
          <span>I have permission to share this team&apos;s brand kit.</span>
        </label>
      </section>

      <button
        className="font-primary fmc-button fmc-button--primary mt-5 h-11 w-full px-4 text-sm disabled:cursor-not-allowed disabled:bg-[#6f6673] disabled:opacity-65 disabled:shadow-none sm:w-auto"
        disabled={isSubmitting || !hasAcceptedTerms}
        type="submit"
      >
        {isSubmitting ? "Submitting..." : "Submit brand kit"}
      </button>

      {progress !== null ? (
        <div
          aria-label="Upload progress"
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={progress}
          className="mt-5 h-4 overflow-hidden rounded-md border-2 border-[#17001C] bg-[#F4E7E7]"
          role="progressbar"
        >
          <div className="h-full bg-[#F85259] transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {message ? <p className="mt-4 text-sm text-[#17001C]/80">{message}</p> : null}
    </form>
  );
}
