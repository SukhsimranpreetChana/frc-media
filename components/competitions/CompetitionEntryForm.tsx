"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  type Competition,
  competitionDiscordUrl,
  entryLimits,
  getCompetition,
  getEntryFileMimeType,
  getEntryFilesProblem,
  parseEntryDetails,
} from "@/lib/competitions";
import { formatBytes, readJsonResponse, uploadFileToGoogleDrive } from "@/lib/driveUploadClient";

type UploadSession = {
  error?: string;
  folderId?: string;
  token?: string;
  sessions?: { uploadUrl: string; fileName: string }[];
};

const contactMethods = [
  { value: "email", option: "Email", label: "Team or mentor email" },
  { value: "discord", option: "Discord", label: "Discord username" },
];

const inputClass =
  "competition-input mt-2 min-h-12 w-full rounded-md border-2 border-[#17001C] bg-[#F4E7E7] px-4 text-base text-[#17001C]";

export default function CompetitionEntryForm({ slug, isPreview }: { slug: string; isPreview: boolean }) {
  const competition = getCompetition(slug) as Competition;
  const { entry } = competition;
  const fileInput = useRef<HTMLInputElement>(null);
  const [contactMethod, setContactMethod] = useState("email");
  const contact = contactMethods.find(({ value }) => value === contactMethod) || contactMethods[0];
  const [files, setFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [isDone, setIsDone] = useState(false);
  const totalBytes = files.reduce((total, file) => total + file.size, 0);

  // Closing the tab mid-upload loses the entry, so ask first.
  useEffect(() => {
    if (!isSubmitting) {
      return;
    }

    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);

    return () => window.removeEventListener("beforeunload", warn);
  }, [isSubmitting]);

  async function post<T extends { error?: string }>(path: string, body: unknown, attempts = 1) {
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(`/api/competitions/${slug}/${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(isPreview ? { "x-competition-preview": "open" } : {}),
        },
        body: JSON.stringify(body),
      }).catch(() => null);
      const data = response ? await readJsonResponse<T>(response).catch(() => null) : null;

      if (response?.ok && data) {
        return data;
      }

      // Drive can take a moment to show a finished upload.
      if (attempt >= attempts || (response && response.status < 500)) {
        throw new Error(data?.error || "Something went wrong. Please try again.");
      }

      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const values = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = parseEntryDetails(competition, values);
    const filesProblem = getEntryFilesProblem(competition, files);

    setStatus("");

    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }

    if (filesProblem) {
      setError(filesProblem);
      fileInput.current?.focus();
      return;
    }

    setError("");
    setUploadedBytes(0);
    setIsSubmitting(true);
    setStatus("Starting your upload. Keep this page open.");

    try {
      const session = await post<UploadSession>("upload-session", {
        ...values,
        files: files.map((file) => ({ name: file.name, size: file.size })),
      });
      const uploaded: { fileId?: string; fileName: string }[] = [];
      let finishedBytes = 0;

      for (const [index, file] of files.entries()) {
        const target = session.sessions?.[index];

        if (!target) {
          throw new Error("Something went wrong. Please try again.");
        }

        setStatus(`Uploading ${file.name}. Keep this page open.`);

        const fileId = await uploadFileToGoogleDrive({
          file,
          uploadUrl: target.uploadUrl,
          contentType: getEntryFileMimeType(file.name),
          onProgress: (bytes) => setUploadedBytes(finishedBytes + bytes),
        }).catch(() => {
          throw new Error(`${file.name} didn't finish uploading. Check your connection and try again.`);
        });

        finishedBytes += file.size;
        uploaded.push({ fileId, fileName: target.fileName });
      }

      setStatus("Saving your entry...");
      await post(
        "submit",
        { ...values, folderId: session.folderId, token: session.token, files: uploaded },
        4,
      );
      setStatus("");
      setIsDone(true);
    } catch (submitError) {
      setStatus("");
      setError(submitError instanceof Error ? submitError.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isDone) {
    return (
      <div className="scrap-card max-w-3xl p-6" role="status">
        <h3 className="text-xl text-[#17001C]">You&apos;re in. Good luck!</h3>
        <p className="mt-3 text-[#17001C]/80">
          We got your {entry.noun}. If you want to change it, submit again before{" "}
          {competition.closesLabel}. We&apos;ll judge the newest one.
        </p>
        <button
          className="font-primary fmc-button fmc-button--secondary mt-5 h-11 px-5 text-sm"
          onClick={() => {
            setFiles([]);
            setIsDone(false);
          }}
          type="button"
        >
          Submit again
        </button>
      </div>
    );
  }

  return (
    <form aria-labelledby="enter-heading" className="scrap-card max-w-3xl p-5 sm:p-7" onSubmit={(event) => void handleSubmit(event)}>
      <fieldset className="grid gap-6" disabled={isSubmitting}>
        <legend className="sr-only">Your {entry.noun}</legend>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label className="text-sm font-bold text-[#17001C]" htmlFor="entry-team">FRC team number</label>
            <input
              autoComplete="off"
              className={inputClass}
              id="entry-team"
              inputMode="numeric"
              maxLength={5}
              name="teamNumber"
              pattern="[1-9][0-9]{0,4}"
              required
              title="Just the number, like 254"
              type="text"
            />
          </div>
          <div>
            <label className="text-sm font-bold text-[#17001C]" htmlFor="entry-handle">Your name or handle</label>
            <input
              autoComplete="nickname"
              className={inputClass}
              id="entry-handle"
              maxLength={entryLimits.maxNameLength}
              name="handle"
              required
              type="text"
            />
          </div>
        </div>

        <fieldset>
          <legend className="text-sm font-bold text-[#17001C]">How should we reach you?</legend>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            {contactMethods.map((method) => (
              <label className="flex min-h-11 items-center gap-2 text-[#17001C]" key={method.value}>
                <input
                  checked={contactMethod === method.value}
                  className="h-5 w-5 accent-[#7137E3]"
                  name="contactMethod"
                  onChange={() => setContactMethod(method.value)}
                  type="radio"
                  value={method.value}
                />
                {method.option}
              </label>
            ))}
          </div>
          <label className="mt-3 block text-sm font-bold text-[#17001C]" htmlFor="entry-contact">{contact.label}</label>
          {/* Keyed so switching methods starts with an empty box. */}
          <input
            aria-describedby="entry-contact-help"
            autoCapitalize="none"
            autoComplete={contact.value === "email" ? "email" : "off"}
            className={inputClass}
            id="entry-contact"
            key={contact.value}
            maxLength={entryLimits.maxContactLength}
            name="contact"
            required
            spellCheck={false}
            type={contact.value === "email" ? "email" : "text"}
          />
          <p className="mt-2 text-sm text-[#17001C]/80" id="entry-contact-help">
            {contact.value === "email" ? (
              "Use a team email or a mentor's if you can, since prizes go to the team."
            ) : (
              <>
                You have to be in the{" "}
                <a className="competition-inline-link" href={competitionDiscordUrl} rel="noopener noreferrer" target="_blank">
                  FMC Discord server
                </a>
                . We&apos;ll open a ticket with you there.
              </>
            )}{" "}
            It&apos;s never shown publicly.
          </p>
        </fieldset>

        {entry.linkLabel ? (
          <div>
            <label className="text-sm font-bold text-[#17001C]" htmlFor="entry-link">{entry.linkLabel}</label>
            <input
              aria-describedby="entry-link-help"
              autoCapitalize="none"
              className={inputClass}
              id="entry-link"
              maxLength={entryLimits.maxUrlLength}
              name="submissionLink"
              required
              spellCheck={false}
              type="url"
            />
            <p className="mt-2 text-sm text-[#17001C]/80" id="entry-link-help">
              The full Instagram, TikTok, or YouTube link, starting with https://
            </p>
          </div>
        ) : null}

        <div>
          <label className="text-sm font-bold text-[#17001C]" htmlFor="entry-files">{entry.fileLabel}</label>
          <input
            accept={entry.extensions.map((extension) => `.${extension}`).join(",")}
            aria-describedby="entry-files-help"
            className="competition-file-input mt-2 w-full rounded-md border-2 border-[#17001C] bg-[#F4E7E7] p-2 text-sm text-[#17001C]"
            id="entry-files"
            multiple={entry.maxFiles > 1}
            onChange={(event) => {
              setFiles(Array.from(event.target.files || []));
              setError("");
            }}
            ref={fileInput}
            required
            type="file"
          />
          <p className="mt-2 text-sm text-[#17001C]/80" id="entry-files-help">{entry.fileHelp}</p>
          {files.length > 1 ? (
            <ul className="competition-rule-list mt-3">
              {files.map((file) => (
                <li className="overflow-wrap-anywhere" key={`${file.name}-${file.size}`}>
                  {file.name} ({formatBytes(file.size)})
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <label className="flex items-start gap-3 rounded-md border-2 border-[#F85259] bg-[#F4E7E7] p-4 text-sm font-bold text-[#17001C]">
          <input className="mt-0.5 h-5 w-5 shrink-0 accent-[#7137E3]" name="agreement" required type="checkbox" />
          <span>{entry.agreement}</span>
        </label>
      </fieldset>

      <button className="font-primary fmc-button fmc-button--primary mt-6 h-12 w-full px-6 text-sm sm:w-auto" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Submitting..." : `Submit your ${entry.noun}`}
      </button>

      {isSubmitting ? (
        <div className="mt-5">
          <progress aria-label="Upload progress" className="competition-progress" max={totalBytes} value={uploadedBytes} />
          <p className="mt-2 text-sm text-[#17001C]/80">
            {formatBytes(uploadedBytes)} of {formatBytes(totalBytes)}
          </p>
        </div>
      ) : null}
      <p className="mt-4 text-sm text-[#17001C]/80 empty:hidden" role="status">{status}</p>
      <p className="competition-form-error mt-4 empty:hidden" role="alert">{error}</p>
    </form>
  );
}
