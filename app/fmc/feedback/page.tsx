import type { Metadata } from "next";
import Link from "next/link";
import FmcFeedbackForm from "@/components/FmcFeedbackForm";
import latest from "@/public/fmc/latest.json";

export const metadata: Metadata = {
  title: "FMC Feedback | FIRST Media Community",
  description:
    "Report a bug, request a feature or ask a question about the FMC plugins.",
};

export default function FmcFeedbackPage() {
  return (
    <main className="fmc-surface flex-1">
      <section className="page-container py-12">
        <div className="page-intro max-w-2xl border-l-8 border-[#F85259] bg-white/75 px-5 py-4">
          <p className="text-sm text-[#72007E]">
            <Link
              className="underline decoration-[#F85259] underline-offset-4"
              href="/fmc"
            >
              FMC
            </Link>{" "}
            feedback
          </p>
          <h1 className="mt-2 text-3xl text-[#17001C]">
            Report a bug or request a feature
          </h1>
          <p className="mt-4 text-[#17001C]/80">
            Tell the FMC team what broke, what you&apos;d like next, or what
            you&apos;re stuck on. One report per issue helps us track them.
          </p>
        </div>

        <div className="max-w-3xl">
          <FmcFeedbackForm defaultVersion={latest.version} />
        </div>
      </section>
    </main>
  );
}
