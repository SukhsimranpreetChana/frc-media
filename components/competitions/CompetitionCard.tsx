import Link from "next/link";
import CompetitionStatusChip from "@/components/competitions/CompetitionStatusChip";
import type { Competition, CompetitionStatus } from "@/lib/competitions";

type CompetitionCardProps = {
  competition: Competition;
  status: CompetitionStatus;
  href: string;
};

export default function CompetitionCard({ competition, status, href }: CompetitionCardProps) {
  const dateLine = {
    upcoming: `Opens ${competition.opensLabel}`,
    open: `Due ${competition.closesLabel}`,
    judging: `Closed ${competition.closesLabel}`,
    past: `Ended ${competition.closesLabel}`,
  }[status];

  return (
    <article className="scrap-card competition-card flex flex-col p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CompetitionStatusChip status={status} />
        <p className="text-sm text-[#17001C]/80">{competition.season} season</p>
      </div>
      <h3 className="mt-4 text-2xl text-[#17001C] sm:text-3xl">
        {/* The whole card is clickable, but there is only one link to tab to. */}
        <Link className="competition-card-link" href={href}>
          {competition.name}
        </Link>
      </h3>
      <p className="mt-3 text-[#17001C]/80">{competition.tagline}</p>
      <dl className="competition-card-prizes mt-5">
        {competition.prizes.map((prize) => (
          <div className="flex items-baseline justify-between gap-4" key={prize.place}>
            <dt className="text-sm text-[#17001C]/80">{prize.place}</dt>
            <dd className="font-primary text-[#17001C]">{prize.amount}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-sm text-[#17001C]/80">Prizes are {competition.prizeNote.replace(/^in /, "")}, not cash.</p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-6">
        <p className="text-sm font-bold text-[#17001C]">{dateLine}</p>
        <span aria-hidden="true" className="font-primary fmc-button fmc-button--primary inline-flex h-11 items-center px-5 text-sm">
          {status === "open" ? "Rules and entry" : "See the rules"}
        </span>
      </div>
    </article>
  );
}
