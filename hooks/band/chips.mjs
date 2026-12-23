// The button row's pictures (#1197): drawn in a button only from engine 2.1.354; below it, and in a terminal, the buttons are words.
import { iconSvg } from "./draw.mjs";

const PATHS = {
  Dashboard: "M2 2.5h12v11H2zM2 6h12M6 6v7.5",
  GitHub: "M6 14v-2.2c-2.5.6-3-1.2-3-1.2M10 14V11c0-.6-.2-1-.4-1.2 1.8-.2 3.4-.9 3.4-3.500 0-.8-.3-1.5-.8-2 .1-.4.2-1.100-.1-1.900 0 0-.700-.2-2.100.8a7 7 0 0 0-4 0C4.6 2.2 3.9 2.4 3.9 2.4c-.3.8-.2 1.5-.1 1.9-.5.5-.8 1.200-.8 2 0 2.600 1.600 3.300 3.400 3.500-.2.2-.4.600-.4 1.200v3",
  Less: "M4 6l4 4 4-4",
  More: "M4 10l4-4 4 4",
  "Start night": "M13 9.5A5.5 5.5 0 1 1 6.500 3a4.500 4.500 0 0 0 6.500 6.500z",
  "End night": "M4 4l8 8M12 4l-8 8",
  "Night status": "M2.500 2.500h11v8.500H7l-3 2.500V11H2.500zM9.500 7.500A2 2 0 1 1 7.500 4.500a1.600 1.600 0 0 0 2 3z",
  Recap: "M3 4h10M3 8h10M3 12h7",
  "End session": "M7 2.500H3v11h4M7 8h7M11 5l3 3-3 3",
};

export const chipSvg = (name, tone = "gray") => iconSvg(PATHS[name], tone, 16);

/** true from engine 2.1.354 on; no readable version is no */
export function drawsPictures(version) {
  const found = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version ?? ""));
  if (!found) return false;
  const [major, minor, patch] = found.slice(1).map(Number);
  return major > 2 || (major === 2 && (minor > 1 || (minor === 1 && patch >= 354)));
}
