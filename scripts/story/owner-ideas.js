// An owner's idea that joins a story (docs/specs/idea-joins-story.md, story #946, the third trigger of #894): what counts as an idea
// (a decision entry with the mark `--idea`), the `Idea <n>:` lines of a spec's `## Critique`, and the two sentences. Pure; spec-ready.js calls it.
// Tests: test/journeys/idea-joins-story.test.js.
const MAX = 100;
/** One answer line: `Idea <n>: … → Spec value <n>` or `… declined: <why>` (value 5) */
const LINE = /^-?\s*Idea (\d+):.*(?:→\s*Spec value\s*\d+|declined:\s*\S.*)$/;
const IDEA_START = /^-?\s*Idea \d+:/;

/** The idea's text as shown: control signs gone, quotes made plain, at most 100 characters */
const clean = (text) => [...String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/"/g, "'").replace(/\s+/g, " ").trim()].slice(0, MAX).join("");

/** The ideas on a story's own log: [{ n, text }] by number */
const ideasOf = (item) => (item?.log || []).filter((one) => one.type === "decision" && Number.isInteger(one.idea)).map((one) => ({ n: one.idea, text: clean(one.ideaText) }));

/** The numbers of the answered ideas in the `## Critique` lines (trimmed) */
const answers = (lines) => lines.map((line) => LINE.exec(line)?.[1]).filter(Boolean).map(Number);

/** The hold line for the first idea without an answer in this spec, or null */
function hold(item, critique) {
  const open = ideasOf(item).filter((one) => !(critique?.ideas || []).includes(one.n));
  return open.length ? `#${item.id}: the spec is stale: idea ${open[0].n} of the owner has no answer ("${open[0].text}"): change the spec, or add "Idea ${open[0].n}: declined: <why>" to ## Critique` : null;
}

/** What `story log --idea` answers: the idea's number and the next step */
const next = (id, n, hasSpec) => `idea ${n} on #${id}: ${hasSpec ? `change its spec now and answer it there: Idea ${n}: → Spec value <n> | declined: <why>` : "draft its spec now"}`;

module.exports = { clean, ideasOf, answers, hold, next, IDEA_START };
