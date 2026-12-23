// The section's pictures (#1197, #1206): a button is one small chip only from engine 2.1.354; below it, and in a terminal, it is words.
import { iconSvg, esc } from "./draw.mjs";
import { TONES } from "./rows.mjs";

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

// Letter widths in px, measured in Segoe UI 600 at 12 px; an unknown letter counts 8
const WIDTHS = new Map(Object.entries({
  2.9: ",.:;·", 3.1: "'ijl", 3.3: " |", 3.5: "I`", 3.6: "!", 3.9: "‹›", 4: "()[]{}", 4.1: "f", 4.3: "t", 4.4: "r", 4.8: "-1J", 4.9: "\\", 5: "/_",
  5.2: "*s", 5.3: "\"?", 5.6: "cz", 5.9: "L", 6: "Fx", 6.1: "vy", 6.2: "E", 6.3: "ak", 6.4: "7eé", 6.5: "S", 6.6: "T", 6.7: "$0235689", 6.9: "4Y",
  7: "PZhnu", 7.1: "#", 7.2: "Bbdgopq", 7.3: "K", 7.4: "X", 7.5: "CR", 7.7: "V", 8.1: "A", 8.3: "+<=>^~", 8.4: "GU", 8.6: "&D", 8.8: "H",
  9.1: "OQw", 9.2: "N", 9.8: "…", 10.1: "%", 10.6: "m", 11.1: "M", 11.5: "@", 11.6: "W",
}).flatMap(([px, letters]) => [...letters].map((letter) => [letter, Number(px)])));
export const chipWidth = (words) => Math.round([...words].reduce((sum, letter) => sum + (WIDTHS.get(letter) ?? 8), 0) * 10) / 10;

// [ground, icon, words], each in a dark and a light app; any other tone is a state's own colours (TONES)
const LOOKS = {
  quiet: [["#2f3034", "#e9e9ec"], ["#9ea3ac", "#62666e"], ["#f2f2f2", "#1f2023"]],
  night: [["#2c2a45", "#ece7fd"], ["#b3a6ff", "#6d5aa2"], ["#b3a6ff", "#6d5aa2"]],
  yes: [["#6d5aa2", "#6d5aa2"], ["#ffffff", "#ffffff"], ["#ffffff", "#ffffff"]],
};
const LIT = ["#45464d", "#d3d4d9"];
const lookOf = (tone) => {
  if (LOOKS[tone]) return LOOKS[tone];
  const [dark, darkGround, light, lightGround] = TONES[tone] || TONES.gray;
  return [[darkGround, lightGround], [dark, light], [dark, light]];
};

/** A button's only card: ground, icon and words in one picture. `icon`: a name of PATHS, or { path, box, filled } */
export function chip({ icon, words = "", tone = "quiet", height = 26, lit = false }) {
  const [own, mark, letters] = lookOf(tone), ground = lit ? LIT : own;
  const drawn = typeof icon === "string" ? PATHS[icon] && { path: PATHS[icon], box: 16 } : icon;
  const px = chipWidth(words), left = drawn ? 26 : 9;
  const width = words ? Math.ceil(left + px + 9) : 28;
  const colours = (i) => `rect{fill:${ground[i]}}path{stroke:${mark[i]};fill:${drawn?.filled ? mark[i] : "none"}}text{fill:${letters[i]}}`;
  const picture = drawn ? `<svg x="${words ? 6 : 7}" y="${(height - 14) / 2}" width="14" height="14" viewBox="0 0 ${drawn.box} ${drawn.box}"><path d="${esc(drawn.path)}" stroke-width="${drawn.box / 8}" stroke-linecap="round" stroke-linejoin="round"/></svg>` : "";
  const text = words ? `<text x="${left}" y="${height / 2 + 4.5}" textLength="${px}" font-family="'Segoe UI', system-ui, sans-serif" font-size="12" font-weight="600">${esc(words)}</text>` : "";
  return { width, height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${colours(0)}@media(prefers-color-scheme:light){${colours(1)}}</style><rect width="${width}" height="${height}" rx="7"/>${picture}${text}</svg>` };
}

/** true from engine 2.1.354 on; no readable version is no */
export function drawsPictures(version) {
  const found = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version ?? ""));
  if (!found) return false;
  const [major, minor, patch] = found.slice(1).map(Number);
  return major > 2 || (major === 2 && (minor > 1 || (minor === 1 && patch >= 354)));
}
