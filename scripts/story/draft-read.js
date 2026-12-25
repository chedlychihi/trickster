// The draft read gate (value 7, story #938): `story spec-ready --agreed|--unattended` refuses a screen story (its
// spec has a `Targets:` line) whose pictures no ux-reviewer read. The story's newest APPROVED ux-reviewer verdict, else the spec's
// `Draft read: ux-reviewer <dd-mm> at <sha>` line (it works on a computer that never saw the verdict), must name a commit of the
// branch that holds every picture with the head's fingerprint (#1252). `at <sha>, improved at <sha>` (#1187):
// `at` is the critique's commit (some picture, the newest verdict's or later), `improved at` comes after it and holds them all. `ui.uxReviewer` off: no check. A spec with an
// Owner line passes while its pictures are those of the commit that agreed it. Reads git, never writes. Tests: test/story/draft-read-gate.test.js.
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const Facts = require("./facts");
const { refOf } = require("./clone");
const { linePieces } = require("../lib/ui-targets");

const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const SHA = /^[0-9a-f]{7,40}$/i;

/** The `{ file, sha }` of the `Targets:` and `Components:` (#1181) lines, confirmed or not: at the draft read they are not yet */
const piecesOf = (text) => [...linePieces(text, "Targets"), ...linePieces(text, "Components")];

/** The pictures of the `Targets:` line, in order, or [] */
const targetPictures = (text) => linePieces(text, "Targets").map((one) => one.file);

/** The refusal line of a screen story that no ux-reviewer read, or null (ready, or no check applies) */
function refusal(store, item, spec) {
  if (store.config?.ui?.uxReviewer === false || !store.config?.ui) return null;
  const files = [...new Set(piecesOf(spec.text).map((one) => one.file))];
  if (!files.length) return null;
  const root = fs.realpathSync.native(store.root);
  const git = (...args) => spawnSync("git", ["-c", "core.quotepath=off", ...args], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 10000 });
  const blob = (commit, file) => (git("rev-parse", "--verify", "--quiet", `${commit}:${file}`).stdout || "").trim();
  const inBranch = (commit) => SHA.test(String(commit)) && git("merge-base", "--is-ancestor", commit, spec.ref).status === 0;
  // #1252: a picture's fingerprint at a commit: the tracked blob, else the one the spec's lines hold there
  const texts = new Map();
  const mark = (commit, file) => {
    const tracked = blob(commit, file);
    if (tracked) return tracked;
    if (!texts.has(commit)) texts.set(commit, git("show", `${commit}:${spec.key}`).stdout || "");
    return piecesOf(texts.get(commit)).find((one) => one.file === file)?.sha ?? "";
  };
  const alike = (was, now) => Boolean(was && now) && (was.startsWith(now) || now.startsWith(was));
  const holds = (commit) => inBranch(commit) && files.every((file) => alike(mark(commit, file), mark(spec.ref, file)));
  const facts = Facts.readFacts(store.factsFile).facts;
  const refs = [String(item.id), refOf(item.id, store.clone?.())];
  if (spec.critique?.owner) { // agreed before: the pictures of the commit that agreed it
    const fact = facts.findLast((one) => one.kind === "spec-agreed" && refs.includes(String(one.story)) && one.data?.spec === spec.key)?.data.commit;
    const agreed = (inBranch(fact) ? fact : null) // a rebased-away commit falls through to the Owner line's commit
      || git("log", "-1", "--format=%H", "-G^Owner:", spec.ref, "--", spec.key).stdout.trim();
    if (agreed && holds(agreed)) return null;
  }
  const verdict = facts.findLast((one) => one.kind === "verdict" && refs.includes(String(one.story)) && one.data?.role === "ux-reviewer" && one.data.verdict === "APPROVED");
  const [, line, improved] = /^Draft read:\s*ux-reviewer\s+\S+\s+at\s+([0-9a-f]{7,40})(?:\s*,\s*improved at\s+([0-9a-f]{7,40}))?\b/im.exec(lf(spec.text).split(/^## Critique\s*$/m)[1]?.split(/^## /m)[0] ?? "") ?? [];
  const after = (early, late) => git("merge-base", "--is-ancestor", early, late).status === 0;
  const same = (one, other) => git("rev-parse", one).stdout.trim() === git("rev-parse", other).stdout.trim();
  // one critique, one improvement, no second read
  const critiqued = improved && inBranch(line) && inBranch(improved) && !same(line, improved) && after(line, improved) && files.some((file) => mark(line, file))
    && (!verdict || (inBranch(verdict.data.sha) && after(verdict.data.sha, line))); // a verdict the branch does not hold: read again
  if (critiqued && holds(improved)) return null;
  const newer = verdict && line && inBranch(line) && inBranch(verdict.data.sha) && !same(line, verdict.data.sha) && after(verdict.data.sha, line);
  const named = verdict && !newer ? verdict.data.sha : line; // a line after the verdict in the history replaces it
  if (named && holds(named)) return null;
  const why = named ? `its pictures are not those of ${String(named).slice(0, 9)}` : "no draft read";
  return `#${item.id}: the spec is not ready: ${files.join(", ")}: ${why}: start the ux-reviewer's draft read on them (first trickster story drawings save, the printed pieces into the spec, the spec committed), then write "Draft read: ux-reviewer <dd-mm> at <sha>" (after an improvement or a correction: "... at <sha>, improved at <sha>") into ## Critique`;
}

module.exports = { refusal, targetPictures };
