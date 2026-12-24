import { permanentRedirect } from "next/navigation";

// The 2026 contest lived here; old links go to the Competitions tab.
export default function OldCompetitionPage() {
  permanentRedirect("/competitions");
}
