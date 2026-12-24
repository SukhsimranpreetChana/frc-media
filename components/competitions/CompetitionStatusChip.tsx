import type { CompetitionStatus } from "@/lib/competitions";

const labels: Record<CompetitionStatus, string> = {
  upcoming: "Opening soon",
  open: "Open now",
  judging: "Judging",
  past: "Finished",
};

export default function CompetitionStatusChip({ status }: { status: CompetitionStatus }) {
  return (
    <span className={`competition-status competition-status--${status}`}>{labels[status]}</span>
  );
}
