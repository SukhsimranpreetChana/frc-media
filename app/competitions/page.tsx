import type { Metadata } from "next";
import CompetitionCard from "@/components/competitions/CompetitionCard";
import {
  competitionDiscordUrl,
  competitions,
  getCompetitionStatus,
  getPreviewStatus,
} from "@/lib/competitions";

type CompetitionsPageProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

export const metadata: Metadata = {
  title: "Competitions | FIRST Media Community",
  description:
    "Enter FMC competitions for FRC teams, like robot reveal edits and team shirt designs. See the rules, prizes, and deadlines.",
  keywords: [
    "FRC competition",
    "FRC edit contest",
    "FRC robot reveal",
    "FRC team shirt design",
    "FIRST Media Community",
    "FRCtees",
  ],
};

export default async function CompetitionsPage({ searchParams }: CompetitionsPageProps) {
  const preview = getPreviewStatus((await searchParams).preview);
  const listed = (preview === "none" ? [] : competitions).map((competition) => ({
    competition,
    status:
      preview && preview !== "none" ? preview : getCompetitionStatus(competition),
  }));
  const current = listed.filter(({ status }) => status !== "past");
  const past = listed.filter(({ status }) => status === "past");
  const query = preview && preview !== "none" ? `?preview=${preview}` : "";

  return (
    <main className="fmc-surface flex-1">
      <section className="page-container py-12">
        <div className="page-intro max-w-2xl border-l-8 border-[#F85259] bg-white/75 px-5 py-4">
          <p className="text-sm text-[#72007E]">Contests for FRC creatives</p>
          <h1 className="mt-2 text-3xl text-[#17001C]">Competitions</h1>
          <p className="mt-4 text-[#17001C]/80">
            Pick a competition to see its rules, prizes, and deadline. You enter
            right here on the website.
          </p>
        </div>

        {current.length > 0 ? (
          <section aria-labelledby="current-competitions" className="mt-10">
            <div className="section-heading mb-6">
              <h2 className="text-2xl text-[#17001C]" id="current-competitions">
                {current.every(({ status }) => status === "upcoming") ? "Coming up" : "Going on now"}
              </h2>
            </div>
            <div className="competition-card-grid">
              {current.map(({ competition, status }) => (
                <CompetitionCard
                  competition={competition}
                  href={`/competitions/${competition.slug}${query}`}
                  key={competition.slug}
                  status={status}
                />
              ))}
            </div>
          </section>
        ) : (
          <div className="scrap-card mt-10 max-w-2xl p-6 sm:p-8">
            <h2 className="text-2xl text-[#17001C]">No competitions right now</h2>
            <p className="mt-3 text-[#17001C]/80">
              New ones show up here when they&apos;re announced. Join the Discord
              to hear about them first.
            </p>
            <a
              className="font-primary fmc-button fmc-button--primary mt-5 inline-flex h-11 items-center px-5 text-sm"
              href={competitionDiscordUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              Join the Discord
            </a>
          </div>
        )}

        {past.length > 0 ? (
          <section aria-labelledby="past-competitions" className="mt-12">
            <div className="section-heading mb-6">
              <h2 className="text-2xl text-[#17001C]" id="past-competitions">
                Past competitions
              </h2>
            </div>
            <div className="competition-card-grid">
              {past.map(({ competition, status }) => (
                <CompetitionCard
                  competition={competition}
                  href={`/competitions/${competition.slug}${query}`}
                  key={competition.slug}
                  status={status}
                />
              ))}
            </div>
          </section>
        ) : null}
      </section>
    </main>
  );
}
