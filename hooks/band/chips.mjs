// The section's pictures (#1197, #1206): a button is one small chip only from engine 2.1.354; below it, and in a terminal, it is words.
import { iconSvg, esc } from "./draw.mjs";
import { TONES } from "./rows.mjs";
import { chipWidth } from "./letters.mjs";

export { chipWidth };

const PATHS = {
  Dashboard: "M2 2.5h12v11H2zM2 6h12M6 6v7.5",
  GitHub: "M6 14v-2.2c-2.5.6-3-1.2-3-1.2M10 14V11c0-.6-.2-1-.4-1.2 1.8-.2 3.4-.9 3.4-3.500 0-.8-.3-1.5-.8-2 .1-.4.2-1.100-.1-1.900 0 0-.700-.2-2.100.8a7 7 0 0 0-4 0C4.6 2.2 3.9 2.4 3.9 2.4c-.3.8-.2 1.5-.1 1.9-.5.5-.8 1.200-.8 2 0 2.600 1.600 3.300 3.400 3.500-.2.2-.4.600-.4 1.200v3",
  Less: "M4 6l4 4 4-4",
  More: "M4 10l4-4 4 4",
  "Start night": "M13 9.5A5.5 5.5 0 1 1 6.500 3a4.500 4.500 0 0 0 6.500 6.500z",
  "End night": "M4 4l8 8M12 4l-8 8",
  "Night status": "M2.500 2.500h11v8.500H7l-3 2.500V11H2.500zM9.500 7.500A2 2 0 1 1 7.500 4.500a1.600 1.600 0 0 0 2 3z",
  Recap: "M3 4h10M3 8h10M3 12h7",
  Questions: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM6.2 6.5a1.8 1.8 0 1 1 2.7 1.6c-.6.35-.9.7-.9 1.3M8 11.5v.1",
  "End session": "M7 2.500H3v11h4M7 8h7M11 5l3 3-3 3",
};

export const chipSvg = (name, tone = "gray") => iconSvg(PATHS[name], tone, 16);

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

// the colours of an agent label's words after its role (#1207)
const SPANS = { words: LOOKS.quiet[2], time: ["#c2c2c2", "#4a4a4a"], failed: ["#ff8f86", "#b3261e"], long: ["#d9ab2b", "#7e6319"], done: ["#5abd8c", "#137243"], stopped: ["#c2c2c2", "#4a4a4a"] };

// #1258, value 7: a chip's own ground is its progress bar; the stronger tone is as strong as the words stay readable (4.5 : 1)
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (from, to, share) => toHex(rgb(from).map((v, i) => v + (rgb(to)[i] - v) * share));
const light = (hex) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
/** [the part still to come, the done part] of a dark (0) or light (1) app */
function filled(tone, colours, i) {
  const own = lookOf(tone)[0][i];
  const quiet = tone === "quiet" || tone === "gray" || !TONES[tone];
  const target = quiet ? ["#f2f2f2", "#1f2023"][i] : TONES[tone][i * 2];
  const rest = i ? mix(own, "#ffffff", 0.5) : mix(own, "#000000", quiet ? 0 : 0.16);
  for (let share = quiet ? 0.13 : 0.5; share > 0.02; share -= 0.01) {
    const done = mix(rest, target, share);
    if (colours.every((one) => contrast(one, done) >= 4.5)) return [rest, done];
  }
  return [rest, mix(rest, i ? "#000000" : "#ffffff", 0.03)];
}

/** A button's only card: ground, icon and words in one picture. `icon`: a name of PATHS, or { path, box, filled }; `spans`:
 * the words in parts, [text, colour of SPANS]; `accent`: the role's tone of the icon and the unclassed words; `progress`
 * (0 to 1): the ground filled from the left; `mark` { path, kind }: a state's sign before the last part; `corners`: which
 * side of a piece of a block stays round, "left", "right" or "none" */
export function chip({ icon, words = "", spans, tone = "quiet", height = 26, lit = false, accent, progress, mark, corners }) {
  const [own, markColour, letters] = lookOf(tone), [, accentMark, accentLetters] = accent ? lookOf(accent) : [own, markColour, letters];
  const [sign, ink] = accent ? [accentMark, accentLetters] : [markColour, letters];
  const drawn = typeof icon === "string" ? PATHS[icon] && { path: PATHS[icon], box: 16 } : icon;
  const parts = spans ?? (words ? [[words]] : []);
  const before = mark ? parts.slice(0, -1) : parts, after = mark ? parts.slice(-1) : [];
  const text = (list) => list.map(([part]) => part).join(" ");
  const left = drawn ? 26 : 9, lead = chipWidth(text(before)), last = chipWidth(text(after));
  const px = mark ? lead + 21 + last : chipWidth(words);
  const width = words ? Math.ceil(left + px + 9) : 28;
  const fills = progress !== undefined && !lit;
  const grounds = [0, 1].map((i) => (fills ? filled(tone, parts.map(([, kind]) => (kind ? SPANS[kind][i] : ink[i])), i) : [lit ? LIT[i] : own[i]]));
  const colours = (i) => `rect{fill:${grounds[i][0]}}${fills ? `.done{fill:${grounds[i][1]}}` : ""}path{stroke:${sign[i]};fill:${drawn?.filled ? sign[i] : "none"}}text{fill:${ink[i]}}${parts.map(([, kind]) => (kind ? `.${kind}{fill:${SPANS[kind][i]}}` : "")).join("")}${mark ? `.mark{stroke:${SPANS[mark.kind][i]};fill:none}` : ""}${corners ? `.in{fill:${["#443f6b", "#ddd5fa"][i]}}` : ""}`;
  const picture = drawn ? `<svg x="${words ? 6 : 7}" y="${(height - 14) / 2}" width="14" height="14" viewBox="0 0 ${drawn.box} ${drawn.box}"><path d="${esc(drawn.path)}" stroke-width="${drawn.box / 8}" stroke-linecap="round" stroke-linejoin="round"/></svg>` : "";
  const line = (list, x, wide) => (list.length ? `<text x="${x}" y="${height / 2 + 4.5}" textLength="${wide}" font-family="'Segoe UI', system-ui, sans-serif" font-size="12" font-weight="600">${spans ? list.map(([part, kind]) => `<tspan${kind ? ` class="${kind}"` : ""}>${esc(part)}</tspan>`).join(" ") : esc(text(list))}</text>` : "");
  const marked = mark ? `<svg x="${left + lead + 4}" y="${(height - 13) / 2}" width="13" height="13" viewBox="0 0 12 12"><path class="mark" d="${esc(mark.path)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>` : "";
  const written = words ? (mark ? line(before, left, lead) + marked + line(after, left + lead + 21, last) : line(parts, left, px)) : "";
  const box = (x, wide, rx, more = "") => `<rect${more}${x ? ` x="${x}"` : ""} width="${wide}" height="${height}"${rx ? ` rx="${rx}"` : ""}/>`;
  // a flat side is a square laid over the round one
  let ground = box(0, width, corners === "none" ? 0 : 7);
  if (corners === "left") ground += box(width - 7, 7, 0);
  if (corners === "right") ground += box(0, 7, 0);
  // an action of the night block stands on a slightly lighter square inside it
  if (!words && (corners === "none" || corners === "right") && !lit) ground += `<rect class="in" x="1" y="2" width="26" height="${height - 4}" rx="5"/>`;
  const share = fills ? Math.round(width * Math.min(1, Math.max(0, progress))) : 0;
  if (share) ground += share >= width - 7 ? box(0, width, 7, ' class="done"') : box(0, Math.max(14, share), 7, ' class="done"') + box(Math.max(14, share) - 7, 7, 0, ' class="done"');
  return { width, height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${colours(0)}@media(prefers-color-scheme:light){${colours(1)}}</style>${ground}${picture}${written}</svg>` };
}

/** true from engine 2.1.354 on; no readable version is no */
export function drawsPictures(version) {
  const found = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version ?? ""));
  if (!found) return false;
  const [major, minor, patch] = found.slice(1).map(Number);
  return major > 2 || (major === 2 && (minor > 1 || (minor === 1 && patch >= 354)));
}
