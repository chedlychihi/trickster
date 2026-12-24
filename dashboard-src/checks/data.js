// The words of the Checks page (docs/specs/story-window-checks.md, values 13 to 15). Results and rows come from /api/checks as they are.
import { plural, span } from "../shared/words.js";
import { titleOf, cutTitle } from "../shared/title.js";

// A record that claims to run for more than 12 h (the server's own limit for one without a pid) is lost: no word came.
export const lostOf = (run, now) => run.running && now - Date.parse(run.at) > 12 * 3600000 ? { ...run, running: false } : run;
export const logLines = (text) => text ? text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n") : [];
export const failedLine = (text) => /^\s*(?:not ok\b|[✖✗×]\s|FAIL(?:ED)?\b)/.test(text.replace(/\x1b\[[0-9;]*m/g, ""));

const two = (n) => String(n).padStart(2, "0");
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const hhmm = (iso) => { const at = new Date(iso); return `${two(at.getHours())}:${two(at.getMinutes())}`; };
export const dayOf = (ms) => { const at = new Date(ms); return `${two(at.getDate())}-${two(at.getMonth() + 1)}`; };
export const dayName = (ms) => `${WEEKDAYS[new Date(ms).getDay()]} ${dayOf(ms)}`;
export const groupName = (group) => (group.night ? `Night to ${dayName(group.day)}` : dayName(group.day));
export const durationOf = (seconds) => (seconds ? span(seconds * 1000) : "");

const after = (title) => `Main after “${title}”`;
export const nameOf = (row) => (row.story ? titleOf(row) : row.commit ? after(cutTitle(row.commit)) : cutTitle(row.branch)) || "Check";
export const fullOf = (row) => row.title || (row.commit ? after(row.commit) : row.branch) || "Check";

export const triedOf = (one) => (one.parts.some((part) => part.status === "red") ? "failed" : one.parts.some((part) => part.status === "green") ? "passed" : "stopped");
/** "4 tries, 1 failed, 2 stopped"; "" for one */
export function triesWords(tries) {
  const done = tries.filter((one) => !one.running);
  if (tries.length < 2) return "";
  const count = (word) => done.filter((one) => triedOf(one) === word).length;
  return [plural(tries.length, "try", "tries"), ...["failed", "stopped"].filter(count).map((word) => `${count(word)} ${word}`)].join(", ");
}

const SYSTEMS = { windows: "Windows", ubuntu: "Linux" };
/** A part's name with its system, where that tells something: a Windows part, or the same name on two systems */
export const partLabel = (part, all) => (part.system && (part.system === "windows" || all.some((one) => one.name === part.name && one.system !== part.system)) ? `${part.name} (${SYSTEMS[part.system] || part.system})` : part.name);

/** The row's line under its parts */
export function progressOf(row, parts) {
  const count = (status) => parts.filter((part) => part.status === status).length;
  if (row.running) {
    const now = parts.find((part) => part.status === "running");
    const own = parts.filter((part) => !part.before).length;
    const before = [...new Set(parts.filter((part) => part.before).map((part) => partLabel(part, parts)))].join(", ");
    const failed = [...new Set(parts.filter((part) => !part.before && part.status === "red").map((part) => partLabel(part, parts)))].join(", ");
    return `${own ? `Running: ${count("green") + count("skipped")} of ${own} done${failed ? `, failed: ${failed}` : ""}${now ? `, now: ${now.name}` : ""}` : "Running"}${before ? `, failed before: ${before}` : ""}`;
  }
  const red = parts.filter((part) => part.status === "red");
  if (red.length) {
    const names = [...new Set(red.map((part) => partLabel(part, parts)))].join(", ");
    const both = new Set(red.map((part) => part.source)).size < new Set(parts.map((part) => part.source)).size && red.every((part) => part.source === "github");
    return `${red.length} of ${parts.length} failed: ${names}${both ? " on GitHub" : ""}${red.every((part) => part.optional) ? ", not required for a merge" : ""}`;
  }
  return count("green") ? `${count("green")} of ${parts.length} passed` : "Stopped";
}

const commandFor = (name) => (/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) ? name : "");
/** A red part without test lines: its reason in words and the command that fits → { say, command } */
export function reasonOf(part) {
  const reason = part.reason, name = commandFor(part.name), rerun = name && part.source === "pc" ? `trickster check --lane ${name}` : "";
  if (reason === "unapproved") return { say: "waits for your yes: its command is new or was changed.", command: name ? `trickster approve ${name}` : "" };
  if (reason === "timeout") return { say: `Ran out of time after ${Math.max(1, Math.round((part.seconds || 0) / 60))} min.`, command: rerun };
  if (/^reused green of /.test(reason || "")) return { say: "This code passed before.", command: rerun };
  if (reason) return { say: reason, command: rerun };
  return { say: part.source === "github" ? "failed. Its lines are on GitHub." : "failed and kept no reason.", command: rerun };
}
