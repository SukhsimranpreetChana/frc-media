"use client";

import { useCallback, useEffect, useState } from "react";
import type { BrandKit } from "@/types";

const fileKindLabels = { logo: "Logo", font: "Font", guide: "Guide", other: "File" };

function formatDate(value?: string) {
  return value ? new Date(value).toLocaleDateString() : "";
}

export default function BrandKitAdmin() {
  const [view, setView] = useState<"pending" | "approved">("pending");
  const [kits, setKits] = useState<BrandKit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeId, setActiveId] = useState("");
  const [message, setMessage] = useState("");

  const loadKits = useCallback(async (nextView: "pending" | "approved") => {
    const response = await fetch(`/api/admin/brand-kits?approved=${nextView === "approved"}`);
    const data = (await response.json().catch(() => null)) as {
      kits?: BrandKit[];
      error?: string;
    } | null;

    if (!response.ok) {
      throw new Error(data?.error || "Could not load brand kits.");
    }

    return data?.kits || [];
  }, []);

  useEffect(() => {
    let isMounted = true;

    loadKits(view)
      .then((nextKits) => {
        if (isMounted) {
          setKits(nextKits);
          setMessage("");
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setKits([]);
          setMessage(error instanceof Error ? error.message : "Could not load brand kits.");
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [loadKits, view]);

  async function updateKit(kit: BrandKit, action: "approve" | "unapprove" | "remove") {
    if (action === "remove" && !window.confirm(`Remove FRC ${kit.teamNumber}'s brand kit and its Drive files?`)) {
      return;
    }

    setActiveId(kit.id);
    setMessage("");

    try {
      const response = await fetch("/api/admin/brand-kits", {
        method: action === "remove" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "remove" ? { id: kit.id } : { id: kit.id, approved: action === "approve" },
        ),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(data?.error || "Could not update brand kit.");
      }

      setKits((current) => current.filter((item) => item.id !== kit.id));
      setMessage(
        action === "approve"
          ? `Approved FRC ${kit.teamNumber}'s brand kit.`
          : action === "unapprove"
            ? `Moved FRC ${kit.teamNumber}'s brand kit back to pending.`
            : `Removed FRC ${kit.teamNumber}'s brand kit.`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update brand kit.");
    } finally {
      setActiveId("");
    }
  }

  return (
    <section className="mt-10">
      <div className="section-heading mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[#72007E]">Brand kits</p>
          <h2 className="text-2xl text-[#17001C]">
            {view === "pending" ? "Pending brand kits" : "Approved brand kits"}
          </h2>
        </div>
        <div className="flex gap-2">
          {(["pending", "approved"] as const).map((item) => (
            <button
              className={`font-primary fmc-button h-10 px-4 text-sm ${view === item ? "fmc-button--primary" : "fmc-button--secondary"}`}
              key={item}
              onClick={() => {
                setIsLoading(true);
                setView(item);
              }}
              type="button"
            >
              {item === "pending" ? "Pending" : "Approved"}
            </button>
          ))}
        </div>
      </div>

      {message ? <p className="mb-4 text-sm text-[#17001C]/80">{message}</p> : null}

      {isLoading ? (
        <div className="rounded-lg border-2 border-dashed border-[#72007E] bg-[#F4E7E7] p-6 text-sm text-[#17001C]/80">
          Loading brand kits...
        </div>
      ) : null}

      {!isLoading && kits.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-[#72007E] bg-[#F4E7E7] p-6 text-sm text-[#17001C]/80">
          {view === "pending" ? "No brand kits waiting for review." : "No approved brand kits yet."}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {!isLoading &&
          kits.map((kit) => (
            <article className="scrap-card flex flex-col gap-4 p-5" key={kit.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="scrap-chip inline-flex rounded-md px-2 py-1 text-sm text-[#17001C]">
                    FRC {kit.teamNumber}
                  </p>
                  <p className="mt-2 text-sm text-[#17001C]/80">
                    From <span className="font-semibold text-[#17001C]">{kit.submittedBy}</span>
                    {kit.submitterRole ? ` (${kit.submitterRole})` : ""} · {formatDate(kit.createdAt)}
                  </p>
                </div>
                <a
                  className="font-primary text-xs text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                  href={`/teams?team=${kit.teamNumber}#branding`}
                  rel="noreferrer"
                  target="_blank"
                >
                  Team page
                </a>
              </div>

              {kit.files.some((file) => file.kind === "logo") ? (
                <div className="grid grid-cols-3 gap-3">
                  {kit.files
                    .filter((file) => file.kind === "logo")
                    .map((file) => (
                      <a
                        className="brand-logo-stage"
                        href={`https://drive.google.com/file/d/${file.fileId}/view`}
                        key={file.fileId}
                        rel="noreferrer"
                        target="_blank"
                        title={file.name}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt={file.name}
                          className="h-full w-full object-contain"
                          src={`/api/media/thumbnail?fileId=${encodeURIComponent(file.fileId)}&size=400&v=2`}
                        />
                      </a>
                    ))}
                </div>
              ) : null}

              {kit.colors.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {kit.colors.map((color) => (
                    <span className="flex items-center gap-2 text-xs text-[#17001C]" key={color.hex}>
                      <span
                        className="h-6 w-6 rounded border-2 border-[#17001C]"
                        style={{ backgroundColor: color.hex }}
                      />
                      {color.hex}
                      {color.name ? ` · ${color.name}` : ""}
                    </span>
                  ))}
                </div>
              ) : null}

              {kit.fonts.length > 0 ? (
                <p className="text-sm text-[#17001C]/80">
                  Fonts: {kit.fonts.map((font) => (font.usage ? `${font.name} (${font.usage})` : font.name)).join(", ")}
                </p>
              ) : null}

              {kit.files.some((file) => file.kind !== "logo") ? (
                <ul className="grid gap-1 text-sm">
                  {kit.files
                    .filter((file) => file.kind !== "logo")
                    .map((file) => (
                      <li key={file.fileId}>
                        <span className="text-xs text-[#17001C]/60">{fileKindLabels[file.kind]}: </span>
                        <a
                          className="overflow-wrap-anywhere text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                          href={`https://drive.google.com/file/d/${file.fileId}/view`}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {file.name}
                        </a>
                      </li>
                    ))}
                </ul>
              ) : null}

              {kit.guidelinesUrl ? (
                <a
                  className="overflow-wrap-anywhere text-sm text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                  href={kit.guidelinesUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  Guidelines: {kit.guidelinesUrl}
                </a>
              ) : null}

              {kit.notes ? (
                <p className="whitespace-pre-line text-sm text-[#17001C]/80">{kit.notes}</p>
              ) : null}

              <div className="mt-auto flex flex-wrap gap-2">
                {view === "pending" ? (
                  <button
                    className="font-primary fmc-button fmc-button--primary h-10 px-4 text-sm"
                    disabled={activeId === kit.id}
                    onClick={() => void updateKit(kit, "approve")}
                    type="button"
                  >
                    Approve
                  </button>
                ) : (
                  <button
                    className="font-primary fmc-button fmc-button--secondary h-10 px-4 text-sm"
                    disabled={activeId === kit.id}
                    onClick={() => void updateKit(kit, "unapprove")}
                    type="button"
                  >
                    Unapprove
                  </button>
                )}
                <button
                  className="font-primary fmc-button fmc-button--secondary h-10 px-4 text-sm"
                  disabled={activeId === kit.id}
                  onClick={() => void updateKit(kit, "remove")}
                  type="button"
                >
                  Remove
                </button>
                {kit.driveFolderUrl ? (
                  <a
                    className="font-primary inline-flex h-10 items-center px-2 text-xs text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                    href={kit.driveFolderUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Drive folder
                  </a>
                ) : null}
              </div>
            </article>
          ))}
      </div>
    </section>
  );
}
