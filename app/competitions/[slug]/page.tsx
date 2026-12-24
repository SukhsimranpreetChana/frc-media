import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FmcFrcteesLockup } from "@/components/BrandLogos";
import CompetitionCountdown from "@/components/competitions/CompetitionCountdown";
import CompetitionEntryForm from "@/components/competitions/CompetitionEntryForm";
import CompetitionStatusChip from "@/components/competitions/CompetitionStatusChip";
import {
  competitionDiscordUrl,
  competitions,
  getCompetition,
  getCompetitionStatus,
  getPreviewStatus,
} from "@/lib/competitions";

type CompetitionPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({ params }: CompetitionPageProps): Promise<Metadata> {
  const competition = getCompetition((await params).slug);

  return competition
    ? {
        title: `${competition.name} Competition | FIRST Media Community`,
        description: `${competition.summary} See the rules, prizes, and how to enter.`,
      }
    : {};
}

export default async function CompetitionPage({ params, searchParams }: CompetitionPageProps) {
  const competition = getCompetition((await params).slug);

  if (!competition) {
    notFound();
  }

  const previewValue = getPreviewStatus((await searchParams).preview);
  const preview = previewValue === "none" ? undefined : previewValue;
  const status = preview || getCompetitionStatus(competition);
  const query = preview ? `?preview=${preview}` : "";
  const others = competitions.filter(
    (other) =>
      other.slug !== competition.slug && (preview || getCompetitionStatus(other)) !== "past",
  );
  const isUpcoming = status === "upcoming";

  return (
    <main className="fmc-surface flex-1">
      <section className="page-container py-12">
        <Link className="competition-back-link" href={`/competitions${query}`}>
          <span aria-hidden="true">←</span> All competitions
        </Link>

        <div className="competition-hero mt-5">
          <div aria-hidden="true" className="competition-hero-glow" />
          <div className="max-w-3xl">
            <FmcFrcteesLockup />
            <div className="mt-6">
              <CompetitionStatusChip status={status} />
            </div>
            <h1 className="mt-4 text-4xl text-white sm:text-5xl">{competition.name}</h1>
            <p className="mt-5 text-base leading-7 text-[#F4E7E7] sm:text-lg">{competition.summary}</p>
            <div className="mt-6 flex flex-col gap-4 sm:flex-row">
              <a className="font-primary fmc-button fmc-button--primary competition-hero-button" href={status === "open" ? "#enter" : "#rules"}>
                {status === "open" ? `Submit your ${competition.entry.noun}` : "Read the rules"}
              </a>
              <a
                className="font-primary fmc-button fmc-button--secondary competition-hero-button"
                href={competitionDiscordUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                Ask in Discord
              </a>
            </div>
          </div>
          <p className="competition-prize-badge">
            <span>{competition.prizeTotal}</span>
            <small>{competition.prizeNote}</small>
          </p>
        </div>

        <section aria-labelledby="dates" className="scrap-card competition-prize-card mt-8 p-4 sm:p-6">
          <div className="competition-deadline">
            <div>
              <p className="text-sm uppercase text-[#72007E]">
                {isUpcoming ? "Submissions open" : status === "open" ? "Deadline" : "Submissions closed"}
              </p>
              <h2 className="mt-2 text-2xl text-[#17001C]" id="dates">
                {isUpcoming ? competition.opensLabel : competition.closesLabel}
              </h2>
              <p className="mt-2 text-sm text-[#17001C]/80">
                {isUpcoming
                  ? `${competition.opensNote}. Due ${competition.closesLabel}.`
                  : competition.closesNote}
              </p>
            </div>
            {isUpcoming || status === "open" ? (
              <CompetitionCountdown
                label={isUpcoming ? "Time until submissions open" : "Time left to enter"}
                target={isUpcoming ? competition.opensAt : competition.closesAt}
              />
            ) : (
              <p className="text-[#17001C]/80">
                {status === "judging"
                  ? "The judges are scoring entries now. Thanks to every team that entered!"
                  : "This competition is over. Thanks to every team that entered!"}
              </p>
            )}
          </div>

          <div className="mt-6 border-t-4 border-[#F85259] pt-5">
            <h2 className="text-lg text-[#17001C]">Prizes</h2>
            <ol className="mt-4 grid gap-3 lg:grid-cols-3">
              {competition.prizes.map((prize, index) => (
                <li className="competition-prize-row" key={prize.place}>
                  <span aria-hidden="true" className="competition-prize-rank">{index + 1}</span>
                  <span className="text-sm font-bold">{prize.place}</span>
                  <span className="competition-prize-reward">{prize.amount}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="rules" className="mt-12">
          <div className="section-heading mb-6">
            <h2 className="scroll-mt-6 text-2xl text-[#17001C]" id="rules">Rules</h2>
          </div>
          <div className="competition-rules">
            {competition.rules.map((section) => (
              <section className="scrap-card p-5 sm:p-6" key={section.title}>
                <h3 className="text-lg text-[#17001C]">{section.title}</h3>
                <ul className="competition-rule-list mt-4">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                {section.title === "Your entry" ? (
                  <p className="competition-logo-links">
                    <a download="FMC and FRCtees logos.zip" href="/competition-logos.zip">
                      Download both logos (ZIP)
                    </a>{" "}
                    for light and dark backgrounds, as PNG and SVG.
                  </p>
                ) : null}
              </section>
            ))}
          </div>
        </section>

        <section aria-labelledby="enter-heading" className="mt-12 scroll-mt-6" id="enter">
          <div className="section-heading mb-6">
            <h2 className="text-2xl text-[#17001C]" id="enter-heading">Enter</h2>
          </div>
          {status === "open" ? (
            <CompetitionEntryForm isPreview={Boolean(preview)} slug={competition.slug} />
          ) : (
            <div className="scrap-card max-w-3xl p-6">
              <h3 className="text-lg text-[#17001C]">
                {isUpcoming ? "Submissions aren't open yet" : "Submissions are closed"}
              </h3>
              <p className="mt-3 text-[#17001C]/80">
                {isUpcoming
                  ? `The entry form shows up here at Kickoff on ${competition.opensLabel}. You can start planning now.`
                  : "Thanks to every team that entered. Join the Discord to hear about the next one."}
              </p>
            </div>
          )}
        </section>

        {others.length > 0 ? (
          <p className="mt-12 text-[#17001C]">
            Your team can also enter:{" "}
            {others.map((other) => (
              <Link className="competition-inline-link" href={`/competitions/${other.slug}${query}`} key={other.slug}>
                {other.name}
              </Link>
            ))}
          </p>
        ) : null}
      </section>
    </main>
  );
}
