"use client";

import { type FormEvent, useId, useState } from "react";

const uses = [
  "Video or edit",
  "Photos or social media post",
  "Graphic or thumbnail",
  "Shirt or merch",
  "Something else",
];

const inputClass =
  "mt-2 min-h-12 w-full rounded-md border-2 border-[#17001C] bg-[#F4E7E7] px-4 text-base text-[#17001C] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#7137E3]";

/** Lets someone ask FMC to get a team's branding. Goes to the FMC inbox through the contact form's route. */
export default function BrandRequestForm({ teamNumber }: { teamNumber: string }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSending) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) || "").trim();
    setIsSending(true);
    setError("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: read("name"),
          email: read("email"),
          subject: `Branding request: FRC ${teamNumber}`,
          message: [
            `Team: FRC ${teamNumber}`,
            `Wants it for: ${read("use")}`,
            `Details: ${read("details")}`,
            "",
            "Contact the team, then reply to this email with what they say.",
            `Kit form to send the team: https://www.firstmediacommunity.org/upload?type=branding&team=${teamNumber}`,
          ].join("\n"),
        }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(data?.error);
      }

      setIsSent(true);
    } catch (sendError) {
      setError(
        (sendError instanceof Error && sendError.message) ||
          "Could not send your request. Please try again later.",
      );
    } finally {
      setIsSending(false);
    }
  }

  if (isSent) {
    return (
      <p className="mt-8 border-t-2 border-[#17001C]/15 pt-6 text-[#17001C]" role="status">
        <strong>Request sent.</strong> We&apos;ll contact FRC {teamNumber} and email you what they say.
      </p>
    );
  }

  return (
    <div className="mt-8 border-t-2 border-[#17001C]/15 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base text-[#17001C]">Need something that isn&apos;t here?</h3>
          <p className="mt-1 text-sm text-[#17001C]/80">
            We can contact FRC {teamNumber} and ask for their official branding.
          </p>
        </div>
        <button
          aria-controls={id}
          aria-expanded={isOpen}
          className="font-primary fmc-button fmc-button--secondary h-11 px-5 text-sm"
          onClick={() => setIsOpen((current) => !current)}
          type="button"
        >
          {isOpen ? "Close" : "Ask FMC to get it"}
        </button>
      </div>

      <form
        aria-label={`Ask FMC for FRC ${teamNumber}'s branding`}
        className="mt-5 grid gap-5 sm:grid-cols-2"
        hidden={!isOpen}
        id={id}
        onSubmit={(event) => void handleSubmit(event)}
      >
        <div>
          <label className="text-sm font-bold text-[#17001C]" htmlFor={`${id}-name`}>Your name or handle</label>
          <input autoComplete="nickname" className={inputClass} id={`${id}-name`} maxLength={120} name="name" required type="text" />
        </div>
        <div>
          <label className="text-sm font-bold text-[#17001C]" htmlFor={`${id}-email`}>Your email</label>
          <input autoComplete="email" className={inputClass} id={`${id}-email`} maxLength={254} name="email" required type="email" />
        </div>
        <div className="sm:col-span-2">
          <label className="text-sm font-bold text-[#17001C]" htmlFor={`${id}-use`}>What&apos;s it for?</label>
          <select className={inputClass} defaultValue="" id={`${id}-use`} name="use" required>
            <option disabled value="">Choose one</option>
            {uses.map((use) => (
              <option key={use}>{use}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="text-sm font-bold text-[#17001C]" htmlFor={`${id}-details`}>Tell us more</label>
          <textarea
            aria-describedby={`${id}-help`}
            className={`${inputClass} min-h-28 resize-y py-3`}
            id={`${id}-details`}
            maxLength={1500}
            name="details"
            required
          />
          <p className="mt-2 text-sm text-[#17001C]/80" id={`${id}-help`}>
            What you need, like a logo or fonts, what you&apos;re making, and when you need it by. We&apos;ll share this
            with the team.
          </p>
        </div>
        <div className="sm:col-span-2">
          <button className="font-primary fmc-button fmc-button--primary h-11 px-5 text-sm" disabled={isSending} type="submit">
            {isSending ? "Sending..." : "Send request"}
          </button>
          <p className="mt-3 text-sm text-[#17001C]/80">
            It&apos;s up to the team, so they might say no or take a while to answer.
          </p>
          <p className="mt-3 text-sm font-bold text-[#17001C] empty:hidden" role="alert">{error}</p>
        </div>
      </form>
    </div>
  );
}
