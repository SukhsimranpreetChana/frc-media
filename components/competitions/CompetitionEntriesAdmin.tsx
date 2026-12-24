"use client";

import { useEffect, useState } from "react";
import { competitions } from "@/lib/competitions";
import type { CompetitionEntry } from "@/types";

const criteria = [
  { field: "creativityScore", label: "Creativity" },
  { field: "effortScore", label: "Effort" },
  { field: "executionScore", label: "Execution" },
] as const;

type Scores = Partial<Record<(typeof criteria)[number]["field"], number>>;

function getTotal(scores: Scores) {
  return criteria.reduce((total, { field }) => total + (scores[field] || 0), 0);
}

async function requestEntries(method: string, body?: unknown) {
  const response = await fetch("/api/admin/competition-entries", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => null)) as {
    entries?: CompetitionEntry[];
    entry?: CompetitionEntry;
    error?: string;
  } | null;

  if (!response.ok) {
    throw new Error(data?.error || "Something went wrong.");
  }

  return data;
}

export default function CompetitionEntriesAdmin() {
  const [competitionNumber, setCompetitionNumber] = useState(competitions[0].number);
  const [entries, setEntries] = useState<CompetitionEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Scores>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [activeId, setActiveId] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let isMounted = true;

    requestEntries("GET")
      .then((data) => isMounted && setEntries(data?.entries || []))
      .catch((error: Error) => isMounted && setMessage(error.message))
      .finally(() => isMounted && setIsLoading(false));

    return () => {
      isMounted = false;
    };
  }, []);

  // Newest first from the server, so the first entry seen per team is the one that counts.
  const countedIds = new Set<string>();
  const seenTeams = new Set<string>();
  const shown = entries.filter((entry) => entry.competitionNumber === competitionNumber);

  for (const entry of shown) {
    const team = entry.teamNumber || entry.id;

    if (!seenTeams.has(team)) {
      seenTeams.add(team);
      countedIds.add(entry.id);
    }
  }

  const sorted = [...shown].sort(
    (a, b) =>
      Number(countedIds.has(b.id)) - Number(countedIds.has(a.id)) || getTotal(b) - getTotal(a),
  );

  async function save(entry: CompetitionEntry) {
    setActiveId(entry.id);
    setMessage("");

    try {
      const data = await requestEntries("PATCH", { ...entry, ...drafts[entry.id] });

      setEntries((current) =>
        current.map((item) => (item.id === entry.id && data?.entry ? data.entry : item)),
      );
      setDrafts((current) =>
        Object.fromEntries(Object.entries(current).filter(([id]) => id !== entry.id)),
      );
      setMessage(`Saved the scores for Team ${entry.teamNumber}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the scores.");
    } finally {
      setActiveId("");
    }
  }

  async function remove(entry: CompetitionEntry) {
    if (
      !window.confirm(
        `Remove Team ${entry.teamNumber}'s entry from the list? Its files stay in Google Drive.`,
      )
    ) {
      return;
    }

    setActiveId(entry.id);
    setMessage("");

    try {
      await requestEntries("DELETE", { id: entry.id });
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      setMessage(`Removed Team ${entry.teamNumber}'s entry.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove the entry.");
    } finally {
      setActiveId("");
    }
  }

  return (
    <section className="mt-10">
      <div className="section-heading mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[#72007E]">Competitions</p>
          <h2 className="text-2xl text-[#17001C]">Judge entries</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {competitions.map((competition) => (
            <button
              aria-pressed={competitionNumber === competition.number}
              className={`font-primary fmc-button h-10 px-4 text-sm ${
                competitionNumber === competition.number ? "fmc-button--primary" : "fmc-button--secondary"
              }`}
              key={competition.slug}
              onClick={() => setCompetitionNumber(competition.number)}
              type="button"
            >
              {competition.name}
            </button>
          ))}
        </div>
      </div>

      <p className="mb-4 text-sm text-[#17001C]/80 empty:hidden" role="status">{message}</p>

      {isLoading || sorted.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-[#72007E] bg-[#F4E7E7] p-6 text-sm text-[#17001C]/80">
          {isLoading ? "Loading entries..." : "No entries yet."}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          {sorted.map((entry) => {
            const scores: Scores = { ...entry, ...drafts[entry.id] };
            const isBusy = activeId === entry.id;

            return (
              <article className="scrap-card flex flex-col gap-4 p-5" key={entry.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt=""
                  className="aspect-video w-full rounded-md border-2 border-[#17001C] bg-[#17001C] object-contain"
                  loading="lazy"
                  onError={(event) => {
                    // Drive has no preview yet (or ever, for some design files).
                    event.currentTarget.hidden = true;
                  }}
                  src={entry.files[0] ? `/api/media/thumbnail?fileId=${encodeURIComponent(entry.files[0].id)}&size=800` : entry.thumbnailUrl}
                />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg text-[#17001C]">Team {entry.teamNumber}</h3>
                    <p className="overflow-wrap-anywhere mt-1 text-sm text-[#17001C]/80">
                      {entry.handle}, {entry.contact}
                    </p>
                    <p className="mt-1 text-sm text-[#17001C]/80">
                      Sent {new Date(entry.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <p className="font-primary text-lg text-[#17001C]">{getTotal(scores)}/30</p>
                </div>
                {countedIds.has(entry.id) ? null : (
                  <p className="text-sm font-bold text-[#72007E]">
                    Older entry. This team sent a newer one, so this doesn&apos;t count.
                  </p>
                )}
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {entry.submissionLink ? (
                    <li>
                      <a className="competition-inline-link" href={entry.submissionLink} rel="noopener noreferrer" target="_blank">Public post</a>
                    </li>
                  ) : null}
                  {entry.files.map((file) => (
                    <li key={file.id}>
                      <a className="competition-inline-link overflow-wrap-anywhere" href={`https://drive.google.com/file/d/${encodeURIComponent(file.id)}/view`} rel="noopener noreferrer" target="_blank">{file.name}</a>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto grid gap-3">
                  {criteria.map(({ field, label }) => (
                    <fieldset disabled={isBusy} key={field}>
                      <legend className="text-sm font-bold text-[#17001C]">
                        {label}: {scores[field] || "-"}/10
                      </legend>
                      <div className="mt-1 grid grid-cols-10 gap-1">
                        {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                          <button
                            aria-label={`${value} out of 10`}
                            aria-pressed={scores[field] === value}
                            className={`competition-star ${value <= (scores[field] || 0) ? "competition-star--on" : ""}`}
                            key={value}
                            onClick={() =>
                              setDrafts((current) => ({
                                ...current,
                                [entry.id]: { ...current[entry.id], [field]: value },
                              }))
                            }
                            type="button"
                          >
                            ★
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3">
                  <button className="font-primary fmc-button fmc-button--primary h-10 px-4 text-sm" disabled={isBusy || !drafts[entry.id]} onClick={() => void save(entry)} type="button">
                    Save scores
                  </button>
                  <button className="font-primary fmc-button fmc-button--secondary h-10 px-4 text-sm" disabled={isBusy} onClick={() => void remove(entry)} type="button">
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
