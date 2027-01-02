// `trickster story spec-ready <id> [--agreed | --unattended]` (values 6 and 17): without a flag it prints
// whether the story's spec is ready; with one it writes the `Owner:` line into the spec, commits that one file on the story's branch,
// in the worktree that has the branch checked out, and records the fact `spec-agreed`. It refuses, and writes nothing, when another
// step is missing, the story has no branch or no worktree holds it, the spec file has other uncommitted changes, or a subagent asks.
// A screen story also needs a draft read of its pictures (draft-read.js). Tests: test/story/spec-ready-agreed.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { assess, valuesHash, firstRound } = require("./spec-ready");
const Stale = require("./stale-specs");
const { ownersAnswer } = require("./log-types");
const { worktreeOf } = require("./ready-check");
const Words = require("../lib/commit-words");

const git = (cwd, args) => spawnSync("git", ["-c", "core.quotepath=off", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 20000 });
const dayOf = (ms) => { const at = new Date(ms); return `${String(at.getDate()).padStart(2, "0")}-${String(at.getMonth() + 1).padStart(2, "0")}`; };

/** The spec text with its Owner line set: an existing line replaced, else added at the end of `## Critique` (a section made from the fact when the critic found nothing) */
function withOwner(text, owner, header) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((line) => /^## Critique\s*$/.test(line));
  if (at < 0) {
    const status = lines.findIndex((line) => /^## Status\s*$/.test(line));
    const section = ["## Critique", "", header, owner, ""];
    return (status < 0 ? [...lines, "", ...section] : [...lines.slice(0, status), ...section, ...lines.slice(status)]).join(eol);
  }
  const end = lines.findIndex((line, index) => index > at && /^## /.test(line));
  const stop = end < 0 ? lines.length : end;
  const own = lines.findIndex((line, index) => index > at && index < stop && /^Owner:/.test(line));
  if (own >= 0) {
    if (lines[own] === owner) return text;
    lines[own] = owner;
    if (/^Checked:/.test(lines[own + 1] || "")) lines.splice(own + 1, 1);
    return lines.join(eol);
  }
  let last = stop;
  while (last - 1 > at && !lines[last - 1].trim()) last -= 1;
  lines.splice(last, 0, owner);
  return lines.join(eol);
}

/** #1187: the trial page (real rows) goes at the yes: `<hand-offs>/<id>-drafts/trial-*.html`, nothing else, in every checkout it may stand in: the state folder's, the story's worktree and the caller's; a linked folder is left alone */
function dropTrials(store, id, worktree, out) {
  const roots = [path.dirname(store.dir), store.root, process.cwd(), worktree];
  const folders = [path.join(store.dir, "handoffs")];
  for (const root of roots) {
    folders.push(path.join(root, ".trickster", "handoffs"));
    try { folders.push(require("./handoff-folder").handoffDir(root, store.config)); } catch (error) { if (error.name !== "ConfigError") throw error; }
  }
  for (const folder of new Set(folders.map((one) => path.join(one, `${id}-drafts`)))) {
    try {
      if (!fs.lstatSync(folder).isDirectory()) continue;
      for (const name of fs.readdirSync(folder)) if (/^trial-.*\.html$/i.test(name)) { fs.rmSync(path.join(folder, name), { force: true }); out(`trial page deleted: ${path.join(folder, name)}`); }
    } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
}

/** #1406: the owner's own recorded answer, newer than the critic's read (no fact here: its commit's time) */
function answered(item, { fact, critique }, worktree) {
  const read = fact ? Date.parse(fact.ts) : Date.parse(git(worktree, ["show", "-s", "--format=%cI", critique?.at || "HEAD"]).stdout.trim());
  return (item.log || []).some((entry) => ownersAnswer(entry) && entry.source && !/^(orchestrator|unattended:)/i.test(entry.source) && Date.parse(entry.at) >= read);
}

/** A text set by hand stays; absent, repeated-title and earlier agreed descriptions follow the spec. */
function keepAbout(store, item, key, text, worktree) {
  const { aboutSpec } = require("../dashboard/plain-words");
  const { clip, headText, repeatsTitle } = require("./text");
  const about = (spec) => {
    const why = headText(spec, "Why"), changes = headText(spec, "What changes");
    return clip(why && changes ? `${why} ${changes}` : aboutSpec(spec), 400);
  };
  const next = about(text);
  if (!next || next === item.about) return;
  const earlier = () => git(worktree, ["log", "-n", "5", "--format=%H", "--grep=^Spec: [a-z]* on ", "--", key]).stdout.split("\n").filter(Boolean)
    .some((commit) => {
      const previous = git(worktree, ["show", `${commit}:${key}`]).stdout;
      return [about(previous), clip(aboutSpec(previous), 400)].includes(item.about);
    });
  if (item.about && !repeatsTitle(item.about, item) && !earlier()) return;
  store.change((list) => require("./stories").withItem(list, String(item.id), (one) => ({ item: { ...one, about: next } }), { now: store.now() }));
}

function run(rest, { store, env, out, err, local, caller }) {
  const fail = (line) => { err(line); return 1; };
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const item = store.read().items.find((one) => String(one.id) === target.id);
  if (!item) return fail(`No story #${target.id}`);
  const modes = ["--agreed", "--unattended", "--still-right", "--changes"].filter((flag) => rest.includes(flag));
  if (modes.length > 1) return fail(`#${item.id}: --agreed or --unattended or --still-right or --changes, not together`);
  const mode = modes[0]?.slice(2);
  if (rest.includes("--split")) return fail(`#${item.id}: --split is gone: a Parts table's rows are steps of the story (run it without --split)`);
  if (!mode) {
    const { line, warnings = [], spec } = assess(store, item);
    for (const one of warnings) out(`warning: ${one}`);
    out(line || `#${item.id}: the spec is ready`);
    const size = spec && require("./ready-check").splitLine(spec);
    if (size) out(size);
    return line ? 1 : 0;
  }
  if (mode === "changes") {
    const done = assess(store, item, { owner: false, exempt: false, stale: false, sheet: false });
    if (done.line) return fail(done.line);
    const compared = Stale.scan(store, item, done.spec);
    try { out(Stale.changes(store, item, done.spec, compared)); } catch (error) { out(`#${item.id}: git could not read the changes: ${String(error.message).split("\n")[0]}`); }
    return 0;
  }
  if (env.TRICKSTER_AGENT || caller?.()) return fail(`#${item.id}: refused for a subagent: the owner's answer is the main conversation's to write down; say in your hand-off that the user's yes is still to ask`);
  const reason = mode === "still-right" ? rest[rest.indexOf("--still-right") + 1] : null;
  if (mode === "still-right" && (!reason?.trim() || /^[\s]*--/.test(reason) || /[\r\n\u2028\u2029]/.test(reason))) return fail(`#${item.id}: --still-right needs a reason why, in one line`);
  // --subject: the project's own subject form; today's words are then the body
  const subject = rest.includes("--subject") ? (rest[rest.indexOf("--subject") + 1] || "").trim() : null;
  if (subject !== null && (!subject || subject.startsWith("--") || /[\r\n]/.test(subject))) return fail(`#${item.id}: --subject needs a subject in one line`);
  const branch = item.link?.branch;
  if (!branch) return fail(`#${item.id}: the story has no branch: start its work (trickster story card brief ${item.id}) or commit the spec on feature/<name> and set it with story set --branch`);
  const worktree = worktreeOf(store.root, branch);
  if (!worktree) return fail(`#${item.id}: no worktree has branch ${branch} checked out: run git worktree add <folder> ${branch}, then this command again`);
  const done = assess(store, item, { owner: mode === "still-right", exempt: false, stale: false });
  for (const one of done.warnings || []) out(`warning: ${one}`);
  if (done.line) return fail(done.line);
  const unattended = mode !== "still-right" && require("./round-cap").unattendedSince(store.root, store.config, store.now()) !== null;
  const unasked = unattended && mode === "unattended" && firstRound(store, item, { night: true });
  if (unasked) return fail(unasked);
  if (unattended && mode === "agreed" && !answered(item, done.spec, worktree))
    return fail(`#${item.id}: unattended and no answer of yours is recorded since the critic read this spec: record it (trickster story log ${item.id} --kind decision --source "<their words>" "<what>"), or use --unattended`);
  const { key, text } = done.spec;
  // #1192 value 3: a story the spec takes in (its `Grouped in:` line) never stands alone beside it after the yes
  const grouped = mode === "still-right" ? [] : [...(/^Grouped in:(.*)$/m.exec(text)?.[1] || "").matchAll(/#(\d+)/g)].map((one) => Number(one[1]));
  const alone = store.read().items.filter((one) => grouped.includes(one.id) && one.id !== item.id && !one.resolution && one.stage !== "done");
  if (alone.length) return fail(alone.map((one) => `#${one.id} stands alone: trickster story put ${one.id} into ${item.id}`).join("\n"));
  const unread = mode === "still-right" ? null : require("./draft-read").refusal(store, item, done.spec);
  if (unread) return fail(unread);
  const file = path.join(worktree, ...key.split("/"));
  if (!fs.existsSync(file)) return fail(`#${item.id}: ${key} is not on ${branch}; ${done.spec.ref.replace(/^refs\/remotes\//, "")} holds it: merge it into ${branch}, or give the yes on a story of that branch`);
  if (git(worktree, ["status", "--porcelain", "--", key]).stdout.trim()) return fail(`#${item.id}: ${key} has other uncommitted changes in ${worktree}: commit or undo them first, then run this command again`);
  const Parts = require("./spec-parts");
  // #1164: a Parts table's rows are steps
  const others = require("./specs").ownersOf(text).filter((id) => id !== item.id);
  const shared = store.read().items.some((one) => others.includes(one.id) && !one.resolution && one.stage !== "done");
  const parts = mode === "still-right" || shared ? { created: [], removed: [], quiet: true } : Parts.steps(store, item, done.spec);
  if (parts.error) return fail(parts.error);
  const hash = valuesHash(text);
  const day = dayOf(store.now());
  const compared = Stale.scan(store, item, done.spec);
  const previous = done.spec.critique?.owner;
  const pin = (mode === "still-right" || (previous && (compared.line || previous.hash !== hash)) ? compared.head : compared.pin || compared.mergeBase)?.slice(0, 9);
  if (!pin) return fail(`#${item.id}: cannot read the base commit to pin: run trickster doctor, then try again`);
  const owner = mode === "still-right" ? `Checked: ${day} at main ${pin}, ${reason.trim()}` : mode === "agreed" ? `Owner: agreed ${day}, values ${hash}, main ${pin}` : `Owner: recommended answers, unattended ${day}, values ${hash}, main ${pin}`;
  const header = `Critic: spec-reviewer ${day} at ${String(done.spec.fact?.data.commit || "").slice(0, 9)}, ${done.spec.fact?.data.findings ?? 0} findings`;
  const before = fs.readFileSync(file, "utf8");
  const eol = before.includes("\r\n") ? "\r\n" : "\n";
  const after = mode === "still-right" ? before.replace(/(^Owner:[^\r\n]*)(?:\r?\nChecked:[^\r\n]*)?/m, (_, line) => `${line}${eol}${owner}`)
    : require("./drawings-current").withoutOldScreen(withOwner(before, owner, header)); // #1252
  if (after !== before) {
    fs.writeFileSync(file, after);
    const words = `Spec: ${mode} on ${key} (#${item.id})`, commitWith = (message) => git(worktree, ["commit", "-q", "-m", message, "--", key]);
    const committed = subject ? commitWith(Words.plain({ subject, body: words })) : Words.real(commitWith, { subject: words });
    if (committed.status !== 0) { git(worktree, ["reset", "-q", "HEAD", "--", key]); fs.writeFileSync(file, before); return fail(`#${item.id}: the commit failed, the spec file is as it was: ${String(committed.stderr || committed.stdout).trim().split("\n")[0]} (give a subject in the project's form with --subject "<text>")`); }
  }
  const commit = git(worktree, ["rev-parse", "HEAD"]).stdout.trim();
  if (mode !== "still-right") {
    const recorded = store.record({ story: String(item.id), kind: "spec-agreed", by: "claude", data: { branch, commit, spec: key, values: hash } });
    if (recorded.error) return fail(`#${item.id}: the Owner line is committed (${commit.slice(0, 9)}) but its fact was refused: ${recorded.error}`);
  }
  if (mode === "agreed") for (const one of require("./pictures").attachTargets(store, item.id, text, worktree)) out(one); // #1086 value 1
  if (mode !== "still-right") dropTrials(store, item.id, worktree, out);
  if (mode !== "still-right") keepAbout(store, item, key, after, worktree);
  // #1252: only the current drawing is kept; a failure never undoes the yes
  if (mode !== "still-right") {
    try { require("./drawings-current").atYes(store, worktree, key, text, out); } catch (error) { out(`drawings not tidied: ${error.message.split("\n")[0]}`); }
  }
  const size = require("./ready-check").splitLine(done.spec);
  if (size) out(size);
  if (parts.doneWhen) out(`done when: ${parts.doneWhen}`);
  if (!parts.quiet) out(parts.created.length ? `parts: created ${parts.created.map((id) => `step Part ${id}`).join(", ")}` : "parts: none new");
  if (parts.removed.length) out(`parts: removed from the table: ${parts.removed.join(", ")}; its line ended as spec changed`);
  out(`#${item.id}: ${owner} (${commit.slice(0, 9)} on ${branch})`);
  return 0;
}

module.exports = { run, withOwner, worktreeOf };
