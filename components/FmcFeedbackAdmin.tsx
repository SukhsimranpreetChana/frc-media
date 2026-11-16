"use client";

import { useEffect, useState } from "react";
import { downloadCsv, toCsv } from "@/lib/csvExport";
import {
  fmcFeedbackApps,
  fmcFeedbackKinds,
  fmcFeedbackOperatingSystems,
  getFmcFeedbackLabel,
} from "@/lib/fmcFeedback";
import type { FmcFeedback } from "@/types";

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Read-only list of FMC feedback (newest first, up to 500).
export default function FmcFeedbackAdmin() {
  const [feedback, setFeedback] = useState<FmcFeedback[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadFeedback() {
      try {
        const response = await fetch("/api/fmc-feedback");
        const data = (await response.json().catch(() => null)) as {
          feedback?: FmcFeedback[];
          error?: string;
        } | null;

        if (!response.ok) {
          throw new Error(data?.error || "Could not load FMC feedback.");
        }

        if (isMounted) {
          setFeedback(data?.feedback || []);
        }
      } catch (error) {
        if (isMounted) {
          setMessage(
            error instanceof Error ? error.message : "Could not load FMC feedback.",
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    void loadFeedback();

    return () => {
      isMounted = false;
    };
  }, []);

  function handleExport() {
    const csv = toCsv(feedback, [
      { header: "created_at", value: (item) => item.createdAt },
      { header: "type", value: (item) => item.kind },
      { header: "app", value: (item) => item.app },
      { header: "fmc_version", value: (item) => item.fmcVersion },
      { header: "os", value: (item) => item.os },
      { header: "title", value: (item) => item.title },
      { header: "description", value: (item) => item.description },
      { header: "contact", value: (item) => item.contact },
    ]);

    downloadCsv("fmc-feedback.csv", csv);
  }

  return (
    <section className="mt-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg text-[#17001C]">
          FMC feedback{feedback.length > 0 ? ` (${feedback.length})` : ""}
        </h2>
        <button
          className="font-primary fmc-button h-10 bg-[#17001C] px-4 text-sm text-white hover:bg-[#72007E] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={feedback.length === 0}
          onClick={handleExport}
          type="button"
        >
          Export CSV
        </button>
      </div>

      {isLoading ? (
        <p className="scrap-card mt-5 p-5 text-sm text-[#17001C]/75">
          Loading FMC feedback...
        </p>
      ) : null}
      {message ? (
        <p className="scrap-card mt-5 p-5 text-sm text-[#17001C]/75">
          {message}
        </p>
      ) : null}
      {!isLoading && !message && feedback.length === 0 ? (
        <p className="scrap-card mt-5 p-5 text-sm text-[#17001C]/75">
          No FMC feedback yet.
        </p>
      ) : null}

      <div className="mt-5 grid gap-5">
        {feedback.map((item) => (
          <article className="scrap-card p-5" key={item.id}>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="scrap-chip rounded-md px-2 py-1 text-[#17001C]">
                {getFmcFeedbackLabel(fmcFeedbackKinds, item.kind)}
              </span>
              <span className="rounded-md bg-[#17001C] px-2 py-1 text-white">
                {getFmcFeedbackLabel(fmcFeedbackApps, item.app)}
              </span>
              <span className="text-[#17001C]/70">
                FMC {item.fmcVersion} ·{" "}
                {getFmcFeedbackLabel(fmcFeedbackOperatingSystems, item.os)} ·{" "}
                {formatDate(item.createdAt)}
              </span>
            </div>
            <h3 className="mt-3 text-base text-[#17001C]">{item.title}</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#17001C]/85">
              {item.description}
            </p>
            {item.contact ? (
              <p className="mt-3 break-words text-sm text-[#72007E]">
                Contact: {item.contact}
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
