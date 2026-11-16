// Choices and limits for the FMC feedback form. Shared by the form, the API
// route and the admin list. The values must match the check constraints on
// public.fmc_feedback in supabase/schema.sql.

export const fmcFeedbackKinds = [
  { value: "bug", label: "Bug" },
  { value: "feature", label: "Feature request" },
  { value: "question", label: "Question / other" },
] as const;

export const fmcFeedbackApps = [
  { value: "after-effects", label: "After Effects" },
  { value: "premiere-pro", label: "Premiere Pro" },
  { value: "photoshop", label: "Photoshop" },
  { value: "illustrator", label: "Illustrator" },
  { value: "blender", label: "Blender" },
  { value: "resolve", label: "DaVinci Resolve" },
  { value: "obs", label: "OBS" },
  { value: "figma", label: "Figma" },
  { value: "affinity", label: "Affinity" },
  { value: "canva", label: "Canva" },
  { value: "camera-raw", label: "Camera Raw / Lightroom" },
  { value: "installer", label: "The installer" },
  { value: "other", label: "Other" },
] as const;

export const fmcFeedbackOperatingSystems = [
  { value: "windows", label: "Windows" },
  { value: "mac", label: "Mac" },
] as const;

export type FmcFeedbackKind = (typeof fmcFeedbackKinds)[number]["value"];
export type FmcFeedbackApp = (typeof fmcFeedbackApps)[number]["value"];
export type FmcFeedbackOs =
  (typeof fmcFeedbackOperatingSystems)[number]["value"];

export const fmcFeedbackLimits = {
  version: 20,
  title: 140,
  description: 5000,
  contact: 120,
} as const;

export function getFmcFeedbackLabel(
  options: readonly { value: string; label: string }[],
  value: string,
) {
  return options.find((option) => option.value === value)?.label || value;
}
