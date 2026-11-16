"use client";

import { FormEvent, useState } from "react";
import {
  fmcFeedbackApps,
  fmcFeedbackKinds,
  fmcFeedbackLimits,
  fmcFeedbackOperatingSystems,
  type FmcFeedbackKind,
} from "@/lib/fmcFeedback";

type FeedbackResponse = {
  ok?: boolean;
  error?: string;
};

type FmcFeedbackFormProps = {
  defaultVersion: string;
};

const fieldClassName =
  "mt-2 h-11 w-full rounded-md border-2 border-[#17001C] bg-[#F4E7E7] px-4 text-sm text-[#17001C] outline-none ring-[#A335E6]/20 focus:border-[#7137E3] focus:ring-4";

const choiceClassName =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-2 border-[#17001C] bg-[#F4E7E7] px-4 py-2 text-sm text-[#17001C] has-[:checked]:border-[#F85259] has-[:checked]:bg-white has-[:checked]:shadow-[3px_3px_0_#F85259] has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[#A335E6]/20";

const descriptionPlaceholders: Record<FmcFeedbackKind, string> = {
  bug: "What happened, and what did you expect?\n\nSteps to reproduce:\n1. Open FMC in ...\n2. Click ...\n3. ...",
  feature:
    "What would you like FMC to do, and how would your team use it?",
  question: "What would you like to know?",
};

export default function FmcFeedbackForm({
  defaultVersion,
}: FmcFeedbackFormProps) {
  const [kind, setKind] = useState<FmcFeedbackKind>("bug");
  const [isSending, setIsSending] = useState(false);
  const [message, setMessage] = useState("");
  const [isSent, setIsSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    setIsSending(true);
    setMessage("");

    try {
      const response = await fetch("/api/fmc-feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          kind: formData.get("kind"),
          app: formData.get("app"),
          fmcVersion: formData.get("fmcVersion"),
          os: formData.get("os"),
          title: formData.get("title"),
          description: formData.get("description"),
          contact: formData.get("contact"),
          website: formData.get("website"),
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | FeedbackResponse
        | null;

      if (!response.ok) {
        setMessage(data?.error || "Your feedback couldn't be sent.");
        return;
      }

      form.reset();
      setKind("bug");
      setIsSent(true);
    } catch {
      setMessage("Your feedback couldn't be sent. Please try again later.");
    } finally {
      setIsSending(false);
    }
  }

  if (isSent) {
    return (
      <div className="scrap-card mt-8 p-6" role="status">
        <h2 className="text-lg text-[#17001C]">Thanks, it&apos;s in.</h2>
        <p className="mt-3 text-sm leading-6 text-[#17001C]/85">
          The FMC team reads every report. If you left a way to reach you, we
          may follow up with questions.
        </p>
        <button
          className="font-primary fmc-button fmc-button--secondary mt-5 h-11 px-5 text-sm"
          onClick={() => setIsSent(false)}
          type="button"
        >
          Send more feedback
        </button>
      </div>
    );
  }

  return (
    <form className="scrap-card mt-8 p-6" onSubmit={handleSubmit}>
      <div className="grid gap-5 md:grid-cols-2">
        <fieldset className="md:col-span-2">
          <legend className="text-sm text-[#17001C]/80">Type</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {fmcFeedbackKinds.map((option) => (
              <label className={choiceClassName} key={option.value}>
                <input
                  checked={kind === option.value}
                  className="accent-[#F85259]"
                  name="kind"
                  onChange={() => setKind(option.value)}
                  required
                  type="radio"
                  value={option.value}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block text-sm text-[#17001C]/80 md:col-span-2">
          Which app
          <select className={fieldClassName} defaultValue="" name="app" required>
            <option disabled value="">
              Choose an app
            </option>
            {fmcFeedbackApps.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm text-[#17001C]/80">
          FMC version
          <input
            className={fieldClassName}
            defaultValue={defaultVersion}
            maxLength={fmcFeedbackLimits.version}
            name="fmcVersion"
            required
          />
        </label>
        <fieldset>
          <legend className="text-sm text-[#17001C]/80">OS</legend>
          <div className="mt-2 flex gap-2">
            {fmcFeedbackOperatingSystems.map((option) => (
              <label
                className={`${choiceClassName} flex-1 justify-center px-2`}
                key={option.value}
              >
                <input
                  className="accent-[#F85259]"
                  name="os"
                  required
                  type="radio"
                  value={option.value}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block text-sm text-[#17001C]/80 md:col-span-2">
          Title
          <input
            className={fieldClassName}
            maxLength={fmcFeedbackLimits.title}
            name="title"
            placeholder={
              kind === "bug"
                ? "e.g. The panel won't open after updating"
                : kind === "feature"
                  ? "e.g. A Team 9999 match-result template for OBS"
                  : "e.g. Can FMC Setup install for just me?"
            }
            required
          />
        </label>

        <label className="block text-sm text-[#17001C]/80 md:col-span-2">
          Description
          {kind === "bug" ? (
            <span className="mt-1 block text-xs text-[#72007E]">
              Include the steps to reproduce it, so we can see it happen too.
            </span>
          ) : null}
          <textarea
            className="mt-2 min-h-44 w-full resize-y rounded-md border-2 border-[#17001C] bg-[#F4E7E7] px-4 py-3 text-sm text-[#17001C] outline-none ring-[#A335E6]/20 focus:border-[#7137E3] focus:ring-4"
            maxLength={fmcFeedbackLimits.description}
            name="description"
            placeholder={descriptionPlaceholders[kind]}
            required
          />
        </label>

        <label className="block text-sm text-[#17001C]/80 md:col-span-2">
          Email or Discord handle{" "}
          <span className="text-[#72007E]">(optional)</span>
          <span className="mt-1 block text-xs text-[#17001C]/70">
            Only used to follow up about this report. Leave it blank to stay
            anonymous.
          </span>
          <input
            autoComplete="email"
            className={fieldClassName}
            maxLength={fmcFeedbackLimits.contact}
            name="contact"
            placeholder="you@example.com or fmc_editor"
          />
        </label>

        {/* Honeypot for bots: hidden from people and screen readers. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Website
            <input autoComplete="off" name="website" tabIndex={-1} />
          </label>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          className="font-primary fmc-button fmc-button--primary h-11 px-5 text-sm disabled:opacity-60"
          disabled={isSending}
          type="submit"
        >
          {isSending ? "Sending..." : "Send feedback"}
        </button>
        {message ? (
          <p className="text-sm text-[#F85259]" role="alert">
            {message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
