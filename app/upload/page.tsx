import type { Metadata } from "next";
import Image from "next/image";
import UploadLeaderboard from "@/components/UploadLeaderboard";
import UploadModeSwitch from "@/components/UploadModeSwitch";

const alexCredit = "Photo taken by FMC Member Alex on 5193.";

type UploadPageProps = {
  searchParams: Promise<{
    team?: string | string[];
    type?: string | string[];
  }>;
};

export const metadata: Metadata = {
  title: "Upload | FIRST Media Community",
  description:
    "Submit team photos and videos, or your team's brand kit (logos, colors, fonts), for admin review.",
  keywords: [
    "upload FRC media",
    "submit FRC photos",
    "submit FRC videos",
    "FIRST media upload",
    "FRC media submission",
    "robotics media upload",
    "FIRST Robotics photos upload",
    "FIRST Robotics videos upload",
    "team media submission",
    "FRC photo archive upload",
    "FRC video archive upload",
    "FRC team brand kit",
    "FRC team logo",
  ],
};

function getSearchParamValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function getDigitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

export default async function UploadPage({ searchParams }: UploadPageProps) {
  const params = await searchParams;
  const initialTeamNumber = getDigitsOnly(getSearchParamValue(params.team));
  const initialMode =
    getSearchParamValue(params.type) === "branding" ? "branding" : "media";

  return (
    // This page keeps its original centered layout, so it opts out of grid snapping.
    <main className="fmc-surface flex-1" data-no-grid-snap>
      <section className="mx-auto w-full max-w-6xl px-6 py-12">
        <div className="mb-10 page-intro max-w-2xl border-l-8 border-[#F85259] bg-white/75 px-5 py-4">
          <p className="text-sm text-[#72007E]">Public uploads</p>
          <h1 className="mt-2 text-3xl text-[#17001C]">Upload</h1>
          <p className="mt-4 text-[#17001C]/80">
            Submit team media with a team number, year, and media file, or
            share your team&apos;s brand kit. FMC saves uploads to Google Drive,
            then approved submissions show up in team search.
          </p>
        </div>
        <figure className="scrap-card scrap-card--taped group mb-10 rotate-[-0.5deg] overflow-hidden p-3">
          <div className="relative aspect-[16/7] overflow-hidden rounded-md border-2 border-[#17001C]">
            <Image
              alt="Robot detail seen through clear polycarbonate"
              className="object-cover"
              fill
              priority
              sizes="(min-width: 1152px) 72rem, 100vw"
              src="/media/alex-5193-detail.jpg"
            />
            <span className="photo-credit">{alexCredit}</span>
          </div>
        </figure>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <UploadModeSwitch
            initialMode={initialMode}
            initialTeamNumber={initialTeamNumber}
          />
          <UploadLeaderboard />
        </div>
      </section>
    </main>
  );
}
