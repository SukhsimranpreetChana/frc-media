"use client";

import { useState } from "react";
import BrandKitUpload from "@/components/BrandKitUpload";
import PublicMediaUpload from "@/components/PublicMediaUpload";

type UploadMode = "media" | "branding";

type UploadModeSwitchProps = {
  initialMode: UploadMode;
  initialTeamNumber?: string;
};

const modes: { value: UploadMode; label: string }[] = [
  { value: "media", label: "Photos & videos" },
  { value: "branding", label: "Team brand kit" },
];

export default function UploadModeSwitch({
  initialMode,
  initialTeamNumber,
}: UploadModeSwitchProps) {
  const [mode, setMode] = useState<UploadMode>(initialMode);

  function selectMode(nextMode: UploadMode) {
    setMode(nextMode);

    // Keep the URL shareable (/upload?type=branding) without a navigation.
    const url = new URL(window.location.href);

    if (nextMode === "branding") {
      url.searchParams.set("type", "branding");
    } else {
      url.searchParams.delete("type");
    }

    window.history.replaceState(null, "", url);
  }

  return (
    <div>
      <div aria-label="What are you uploading?" className="mb-5 flex flex-wrap gap-3" role="tablist">
        {modes.map((item) => (
          <button
            aria-selected={mode === item.value}
            className={`font-primary fmc-button h-11 px-4 text-sm ${
              mode === item.value ? "fmc-button--primary" : "fmc-button--secondary opacity-80"
            }`}
            key={item.value}
            onClick={() => selectMode(item.value)}
            role="tab"
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>
      {mode === "branding" ? (
        <BrandKitUpload initialTeamNumber={initialTeamNumber} />
      ) : (
        <PublicMediaUpload initialTeamNumber={initialTeamNumber} />
      )}
    </div>
  );
}
