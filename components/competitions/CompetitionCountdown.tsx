"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

function subscribe(onTick: () => void) {
  const intervalId = window.setInterval(onTick, 1000);

  return () => window.clearInterval(intervalId);
}

const getSeconds = () => Math.floor(Date.now() / 1000);
// The server can't know the visitor's exact second, so it renders dashes.
const getServerSeconds = () => null;

export default function CompetitionCountdown({ target, label }: { target: string; label: string }) {
  const router = useRouter();
  const now = useSyncExternalStore(subscribe, getSeconds, getServerSeconds);
  const secondsLeft =
    now === null ? null : Math.max(0, Math.floor(Date.parse(target) / 1000) - now);
  const isDone = secondsLeft === 0;

  // Submissions just opened or closed: reload the page's status.
  useEffect(() => {
    if (isDone) {
      router.refresh();
    }
  }, [isDone, router]);

  const items = [
    { label: "Days", value: secondsLeft === null ? null : Math.floor(secondsLeft / 86400) },
    { label: "Hours", value: secondsLeft === null ? null : Math.floor((secondsLeft % 86400) / 3600) },
    { label: "Minutes", value: secondsLeft === null ? null : Math.floor((secondsLeft % 3600) / 60) },
    { label: "Seconds", value: secondsLeft === null ? null : secondsLeft % 60 },
  ];

  return (
    <div aria-label={label} className="grid grid-cols-4 gap-2 sm:gap-3" role="timer">
      {items.map((item) => (
        <div className="competition-countdown-cell" key={item.label}>
          <p className="font-primary text-xl tabular-nums sm:text-3xl">
            {item.value === null ? "--" : String(item.value).padStart(2, "0")}
          </p>
          <p className="mt-1 text-[0.65rem] uppercase text-[#F4E7E7]/85 sm:text-xs">{item.label}</p>
        </div>
      ))}
    </div>
  );
}
