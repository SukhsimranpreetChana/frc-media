"use client";

import { useEffect, useState } from "react";
import BrandRequestForm from "@/components/BrandRequestForm";
import type { BrandSource, TeamBranding as TeamBrandingData } from "@/types";

type TeamBrandingProps = {
  teamNumber: string;
};

const sourceLabels: Record<BrandSource, string> = {
  team: "Verified by team",
  website: "Team website",
  "frc-colors": "frc-colors.com",
  tba: "The Blue Alliance",
  "frc-logos": "logos.frc.sh",
  github: "GitHub",
  youtube: "YouTube",
};

const fileKindLabels = {
  logo: "Logo",
  font: "Font",
  guide: "Guide",
  other: "File",
};

function hexToRgb(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

// Pick readable text for a swatch.
function getContrastText(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;

  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#17001C" : "#FFFFFF";
}

function SourceChip({ source }: { source: BrandSource }) {
  return (
    <span
      className={`brand-source-chip ${source === "team" ? "brand-source-chip--verified" : ""}`}
    >
      {sourceLabels[source]}
    </span>
  );
}

function SectionLabel({ children }: { children: string }) {
  return <h3 className="text-base text-[#17001C]">{children}</h3>;
}

export default function TeamBranding({ teamNumber }: TeamBrandingProps) {
  const [branding, setBranding] = useState<TeamBrandingData | null>(null);
  const [loadedTeam, setLoadedTeam] = useState("");
  const [hasError, setHasError] = useState(false);
  const [brokenLogos, setBrokenLogos] = useState<string[]>([]);
  const [darkStage, setDarkStage] = useState(false);
  const [copiedValue, setCopiedValue] = useState("");
  const isLoading = loadedTeam !== teamNumber;

  useEffect(() => {
    const controller = new AbortController();

    const loadBranding = () => fetch(`/api/team/${encodeURIComponent(teamNumber)}/branding`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Branding lookup failed.");
        }

        setBranding((await response.json()) as TeamBrandingData);
        setHasError(false);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setBranding(null);
        setHasError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBrokenLogos([]);
          setLoadedTeam(teamNumber);
        }
      });

    // Wait for typing to settle: each lookup may fetch a team website.
    const timer = window.setTimeout(() => void loadBranding(), 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [teamNumber]);

  // Links like /teams?team=254#branding should land here once it has loaded.
  useEffect(() => {
    if (!isLoading && window.location.hash === "#branding") {
      document.getElementById("branding")?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isLoading]);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      window.setTimeout(() => setCopiedValue(""), 1500);
    } catch {
      setCopiedValue("");
    }
  }

  const submitLink = `/upload?type=branding&team=${encodeURIComponent(teamNumber)}#upload-media`;
  // Hide auto-found images that fail to load, but keep team files downloadable.
  const logos = (branding?.logos || []).filter(
    (logo) => logo.source === "team" || !brokenLogos.includes(logo.url),
  );
  const hasAnything = Boolean(
    branding &&
      (logos.length ||
        branding.colors.length ||
        branding.fonts.length ||
        branding.downloads.length ||
        branding.guidelinesUrl),
  );

  return (
    <section className="mt-10 scroll-mt-24" id="branding">
      <div className="section-heading mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[#72007E]">Brand kit</p>
          <h2 className="text-2xl text-[#17001C]">FRC {teamNumber} branding</h2>
        </div>
        <a className="font-primary fmc-button fmc-button--secondary inline-flex h-10 items-center px-4 text-sm" href={submitLink}>
          {branding?.verifiedKit ? "Update brand kit" : "Submit your brand kit"}
        </a>
      </div>

      {isLoading ? (
        <div className="rounded-lg border-2 border-dashed border-[#72007E] bg-[#F4E7E7] p-6 text-sm text-[#17001C]/80">
          Looking for logos, colors, and fonts...
        </div>
      ) : null}

      {!isLoading && hasError ? (
        <div className="rounded-lg border-2 border-dashed border-[#72007E] bg-[#F4E7E7] p-6 text-sm text-[#17001C]/80">
          Could not load branding right now. Try again in a bit.
        </div>
      ) : null}

      {!isLoading && branding ? (
        <div className="scrap-card p-5">
          <p className="text-sm leading-6 text-[#17001C]/80">
            {branding.verifiedKit
              ? `Brand kit submitted by ${branding.verifiedKit.submittedBy} and approved by FMC. Items marked "Verified by team" come from it.`
              : "No team-submitted brand kit yet. Everything below was found automatically, so double-check it with the team before using it."}
          </p>

          {!hasAnything ? (
            <p className="mt-4 text-sm text-[#17001C]/80">
              We could not find branding for this team.{" "}
              <a className="font-primary text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4" href={submitLink}>
                Are you on FRC {teamNumber}? Share your brand kit.
              </a>
            </p>
          ) : null}

          {logos.length > 0 ? (
            <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SectionLabel>Logos</SectionLabel>
                <button
                  aria-pressed={darkStage}
                  className="font-primary text-xs text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                  onClick={() => setDarkStage((current) => !current)}
                  type="button"
                >
                  {darkStage ? "Show on light background" : "Show on dark background"}
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {logos.map((logo) => (
                  <figure className="flex flex-col gap-2" key={logo.url}>
                    <a
                      className={`brand-logo-stage ${darkStage ? "brand-logo-stage--dark" : ""}`}
                      href={logo.downloadUrl || logo.url}
                      rel="noreferrer"
                      target="_blank"
                      title="Open full size"
                    >
                      {brokenLogos.includes(logo.url) ? (
                        <span className="text-xs text-[#17001C]/70">Preview unavailable</span>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt={`${logo.label} for FRC ${teamNumber}`}
                          className="h-full w-full object-contain"
                          loading="lazy"
                          onError={() => setBrokenLogos((current) => [...current, logo.url])}
                          referrerPolicy="no-referrer"
                          src={logo.previewUrl}
                        />
                      )}
                    </a>
                    <figcaption className="flex flex-col gap-1">
                      <span className="overflow-wrap-anywhere text-sm text-[#17001C]">{logo.label}</span>
                      <span className="flex flex-wrap items-center gap-2">
                        <SourceChip source={logo.source} />
                        <a
                          className="font-primary text-xs text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                          href={logo.downloadUrl || logo.url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {logo.downloadUrl ? "Download" : "Open"}
                        </a>
                      </span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          ) : null}

          {branding.colors.length > 0 ? (
            <div className="mt-8">
              <SectionLabel>Colors</SectionLabel>
              <p className="mt-1 text-xs text-[#17001C]/70">Click a color to copy its HEX code.</p>
              <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
                {branding.colors.map((color) => (
                  <div className="flex flex-col gap-2" key={color.hex}>
                    <button
                      aria-label={`Copy ${color.hex}`}
                      className="brand-swatch font-primary"
                      onClick={() => void copy(color.hex)}
                      style={{ backgroundColor: color.hex, color: getContrastText(color.hex) }}
                      type="button"
                    >
                      {copiedValue === color.hex ? "Copied!" : color.hex}
                    </button>
                    <span className="text-sm text-[#17001C]">{color.label}</span>
                    <button
                      className="w-fit text-left text-xs text-[#17001C]/70 hover:text-[#7137E3]"
                      onClick={() => void copy(`rgb(${hexToRgb(color.hex)})`)}
                      type="button"
                    >
                      {copiedValue === `rgb(${hexToRgb(color.hex)})` ? "Copied!" : `RGB ${hexToRgb(color.hex)}`}
                    </button>
                    <SourceChip source={color.source} />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {branding.fonts.length > 0 ? (
            <div className="mt-8">
              <SectionLabel>Fonts</SectionLabel>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {branding.fonts.map((font) => (
                  <li className="rounded-md border-2 border-[#17001C] bg-[#F4E7E7] p-3" key={font.name}>
                    <p className="font-primary text-lg text-[#17001C]">{font.name}</p>
                    {font.usage ? <p className="text-xs text-[#17001C]/70">{font.usage}</p> : null}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <SourceChip source={font.source} />
                      <a
                        className="font-primary text-xs text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                        href={font.url || `https://fonts.google.com/?query=${encodeURIComponent(font.name)}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {font.url ? "Get font" : "Find font"}
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {branding.downloads.length > 0 || branding.guidelinesUrl ? (
            <div className="mt-8">
              <SectionLabel>Files and guidelines</SectionLabel>
              <ul className="mt-3 grid gap-2">
                {branding.guidelinesUrl ? (
                  <li>
                    <a
                      className="font-primary text-sm text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                      href={branding.guidelinesUrl}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Brand guidelines
                    </a>
                  </li>
                ) : null}
                {branding.downloads.map((file) => (
                  <li className="flex flex-wrap items-center gap-2 text-sm text-[#17001C]" key={file.url}>
                    <span className="scrap-chip rounded-md px-2 py-0.5 text-xs">{fileKindLabels[file.kind]}</span>
                    <a
                      className="overflow-wrap-anywhere text-[#7137E3] underline decoration-[#F85259] decoration-2 underline-offset-4"
                      href={file.url}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {file.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {branding.notes ? (
            <div className="mt-8">
              <SectionLabel>Notes from the team</SectionLabel>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#17001C]/80">{branding.notes}</p>
            </div>
          ) : null}

          {branding.links.length > 0 ? (
            <div className="mt-8">
              <SectionLabel>Links</SectionLabel>
              <div className="mt-3 flex flex-wrap gap-2">
                {branding.links.map((link) => (
                  <a
                    className="scrap-chip rounded-md px-3 py-1 text-sm text-[#17001C] hover:text-[#7137E3]"
                    href={link.url}
                    key={link.url}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
              {branding.websiteStatus === "failed" ? (
                <p className="mt-3 text-xs text-[#17001C]/70">
                  The team website did not respond, so some branding may be missing.
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Keyed so a new team starts with an empty form. */}
          <BrandRequestForm key={teamNumber} teamName={branding.teamName} teamNumber={teamNumber} />
        </div>
      ) : null}
    </section>
  );
}
