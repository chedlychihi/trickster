// #611 Part 1 (values 2-7): a reviewer's APPROVED at head H carries to the PR head H2 over clean
// merges of the base and #1089's subject-preserving edits, proved from git by every consumer. `carryOf` is the rule
// 2a-2e and 2g (#1142, the approval gate's own files) of one role; `atGate` is the one call merge.js (and so the train) makes: the switch, the facts (2f), the printed lines.
// Fail closed: a git fact that is unreadable, a bound of 8 s that runs out or a merge-tree exit other than 0/1 is "not carried".
// Tests: test/unit/approval-carry.test.js, test/ship/approval-carry-merge.test.js.
const { spawnSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");
const Facts = require("../story/facts");
const RC = require("../story/round-cap");
const { refOf } = require("../story/clone");
const { remoteBase } = require("../lib/branches");
const { switchLine, get } = require("../lib/switches");
const { versionParent, VERSION_FILES } = require("./merge-gate");
const { riskyHit } = require("../story/route");
const Short = require("../checks/short-path");
const { holds, latestAccept, forcedAccept, openChanges, lookCalled, CALLED } = require("./accept");
const Subject = require("./approval-subject");
const { gitWith } = require("./context");

const SHA = /^[0-9a-f]{40}$/;
const MAX_CHAIN = 32;
const GATE_FILES = ["scripts/ship/approval-carry.js", "scripts/ship/merge-gate.js", "scripts/story/route.js", "scripts/ship/accept.js", "scripts/checks/short-path.js", "scripts/ship/review-refusal.js", "scripts/lib/own-agents.js", "scripts/lib/own-gates.js", "scripts/ship/approval-subject.js", "scripts/ship/settings-diff.js", "scripts/story/steps-ship.js", "scripts/story/steps.js"]; // #1142: the files that judge a PR's approval
// a stalled fetch ends itself inside the 8 s bound (spawnSync kills git, not always its git-remote-https child)
const FETCH = ["-c", "http.lowSpeedLimit=1", "-c", "http.lowSpeedTime=6", "fetch", "--quiet", "origin"];

/** #1089: what keeps a card approval (a security approval: approval-subject.js) */
const keeps = (file, config, root) => !riskyHit([file], config, root) && (file === "CHANGELOG.md" || file.startsWith("docs/changes/"));

/** #1265: the caller's read budget (atHead) bounds every git call here; time over is not readable */
let bound = null;
const msOf = () => (bound ? bound() : 8000);

/** One git call with an argument array and the 8 s bound → { status (null: not run or cut), out } */
function run(root, ...args) {
  const done = spawnSync("git", args, { cwd: root, encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 32 * 1024 * 1024, timeout: msOf(), killSignal: "SIGKILL" });
  return { status: done.error ? null : done.status, out: done.stdout || "" };
}
const no = (rule, why) => { throw Object.assign(new Error(why), { rule }); };
/** The output of a git call that must exit 0, else the refusal */
function must(root, args, rule, why) {
  const done = run(root, ...args);
  return done.status === 0 ? done.out.trim() : no(rule, `${why} (git ${args.find((one) => /^[a-z]/.test(one) && !one.includes("="))} exit ${done.status})`);
}
/** Whether `a` is an ancestor of `b` (or the same); any exit but 0 and 1 is unreadable */
function ancestor(root, a, b) {
  const { status } = run(root, "merge-base", "--is-ancestor", a, b);
  return status === 0 ? true : status === 1 ? false : no("2a", `${a.slice(0, 9)} or ${b.slice(0, 9)} is not readable here`);
}

/** P(x): the paths differing between merge-base(x, tip) and x → Map path → "mode blob" (a version file whose JSON apart from `version` is the base's is no PR path) */
function pathsOf(root, x, tip) {
  const mb = must(root, ["merge-base", x, tip], "2d", "no merge base");
  const parts = must(root, ["diff-tree", "-r", "-z", "--no-renames", "--no-abbrev", mb, x], "2d", "the PR's paths are unreadable").split("\0");
  const out = new Map();
  for (let at = 0; at + 1 < parts.length; at += 2) {
    const meta = parts[at].split(" ");
    if (!parts[at].startsWith(":") || meta.length < 5) no("2d", "a path list cut short");
    out.set(parts[at + 1], `${meta[1]} ${meta[3]}`);
  }
  const plain = (rev, file) => { const json = JSON.parse(must(root, ["show", `${rev}:${file}`], "2d", `${file} is unreadable`)); delete json.version; return json; };
  for (const file of VERSION_FILES) {
    if (!out.has(file)) continue;
    // #730: a version file the PR itself adds counts by its content apart from `version`, so a version commit on top leaves the PR's paths as they were
    if (run(root, "cat-file", "-e", `${mb}:${file}`).status !== 0) out.set(file, `added ${out.get(file).split(" ")[0]} ${JSON.stringify(plain(x, file))}`);
    else if (isDeepStrictEqual(plain(mb, file), plain(x, file))) out.delete(file);
  }
  return out;
}

/**
 * The carry of `role` ("card" | "security") from its approved head verdictShas[role] to `headSha`, rules 2a-2e (3 is 2d for every path).
 * → { carried: true, from, files, base, chain, why } | { carried: false, rule: "2a".."2e", why }; never throws
 */
function carryOf(ctx, { root = ctx?.root, config = ctx?.config || {}, base, headSha, pr, role, verdictShas, local = false, onlyBase = false, alone }) {
  const ref = `refs/trickster-merge/carry-${process.pid}-${pr?.number}`;
  try {
    const from = String(verdictShas?.[role] || "").toLowerCase(), head = String(headSha).toLowerCase();
    if (!SHA.test(from)) no("2e", `no APPROVED verdict of the ${role}-reviewer at an ancestor of the PR head`);
    if (from === head) no("2e", `the ${role} approval is at the PR head itself: nothing to carry, the plain rule decides`);
    if (!local) {
      must(root, [...FETCH, `+refs/pull/${pr.number}/head:${ref}`], "2a", "the PR head was not fetched");
      if (must(root, ["rev-parse", ref], "2a", "the PR head is unreadable").toLowerCase() !== head || String(pr.headRefOid).toLowerCase() !== head) no("2a", "the PR head moved: run merge again");
      must(root, [...FETCH, `+refs/heads/${base}:${remoteBase(base)}`], "2a", `${base} was not fetched`);
    }
    const tip = must(root, ["rev-parse", remoteBase(base)], "2a", `${base} is unreadable`);
    if (!ancestor(root, from, head)) no("2a", `${from.slice(0, 9)} is not an ancestor of the PR head (a rebase or a forced push)`);
    if (ancestor(root, from, tip)) no("2e", `${from.slice(0, 9)} is already in ${base}: an approval of the base, not of this PR`);
    // Walk first parents: clean base merges, version commits and ordinary edits judged by their net PR delta below.
    const merges = [], chain = []; let edited = false;
    for (let at = 0, cur = head; cur !== from; at += 1) {
      const [, ...parents] = must(root, ["rev-list", "--parents", "-n", "1", cur], "2b", "a commit is unreadable").split(" ");
      if (at > MAX_CHAIN) no("2b", `more than ${MAX_CHAIN} commits since ${from.slice(0, 9)}`);
      chain.push(cur);
      if (parents.length === 2) {
        if (!ancestor(root, parents[1], tip)) no("2b", `${cur.slice(0, 9)} merges ${parents[1].slice(0, 9)}, which is not in ${base}`);
        merges.push([cur, ...parents]);
      } else if (parents.length !== 1) no("2b", `${cur.slice(0, 9)} is not on the approved first-parent chain`);
      else if (versionParent(root, cur) !== parents[0]) edited = true;
      cur = parents[0];
    }
    // 2c: git's own merge of the two parents, clean, is the merge's tree
    for (const [merge, one, other] of merges) {
      const made = run(root, "merge-tree", "--write-tree", one, other);
      if (made.status !== 0) no("2c", made.status === 1 ? `${merge.slice(0, 9)} merges with a conflict resolved by hand` : `merge-tree is not readable (exit ${made.status})`);
      if (made.out.split(/\r?\n/)[0].trim() !== must(root, ["rev-parse", `${merge}^{tree}`], "2c", "a tree is unreadable")) no("2c", `${merge.slice(0, 9)} differs from git's own merge: a hand edit or other merge settings`);
    }
    // Compare the PR's own paths, modes and blobs; unrelated base files never enter the delta.
    const before = pathsOf(root, from, tip), after = pathsOf(root, head, tip);
    const delta = [...new Set([...before.keys(), ...after.keys()])].filter((file) => before.get(file) !== after.get(file));
    if (onlyBase && (edited || delta.length)) no("2b", "more than the base was merged in"); // #1172
    const wide = delta.find((file) => !keeps(file, config, root)); // only the security rows are wider than the card's
    let moved = wide;
    if (role === "security" && delta.length) {
      // #1265 value 1: an approval that never covered the build is asked again for every file
      const asks = Subject.asksSince(root, config, { from, head, tip }, [...before.keys()], delta, gitWith(msOf));
      moved = delta.find(asks) ?? (wide !== undefined && alone?.() ? wide : undefined);
    }
    if (moved !== undefined) no(edited ? "2b" : "2d", `${moved} changed since ${from.slice(0, 9)}`);
    let why = delta.length ? `${delta.length} PR paths changed without changing the ${role} review's subject` : `clean merge of ${base} ${tip.slice(0, 7)}, ${after.size} PR files unchanged`;
    if (GATE_FILES.some((file) => after.has(file))) { // #1142: a PR that edits the approval gate keeps its approval only while the gate's own files are what the reviewers saw
      const seen = (rev) => GATE_FILES.map((file) => must(root, ["ls-tree", rev, "--", file], "2g", `${file} is unreadable at ${rev.slice(0, 9)}`));
      const [then, now] = [seen(from), seen(head)], differs = GATE_FILES.find((file, at) => then[at] !== now[at]);
      if (differs) no("2g", `${differs} differs between ${from.slice(0, 9)} and the PR head: a PR that edits the approval gate needs a fresh review`);
      const merged = must(root, ["diff", "--name-only", from, head], "2g", "the merged-in files are unreadable").split(/\r?\n/).filter(Boolean);
      why += `; merged in: ${merged.slice(0, 5).join(", ")}${merged.length > 5 ? `, +${merged.length - 5} more` : ""}`;
    }
    return { carried: true, from, files: after.size, base: tip, chain, why, code: wide !== undefined };
  } catch (error) {
    return { carried: false, rule: error.rule || "2a", why: String(error.message).replace(/\s+/g, " ").slice(0, 200) };
  } finally { if (!local) run(root, "update-ref", "-d", ref); } // local mode never fetches into the ref and takes no packed-refs lock from a hook (#1028 R2)
}

/** #1198: the PR's own paths that differ between its earlier head `from` and `head`; null: not proven */
function deltaSince(root, base, from, head) {
  try {
    if (!ancestor(root, from, head)) return null;
    const tip = must(root, ["rev-parse", remoteBase(base)], "2a", `${base} is unreadable`);
    const before = pathsOf(root, from, tip), after = pathsOf(root, head, tip);
    return [...new Set([...before.keys(), ...after.keys()])].filter((file) => before.get(file) !== after.get(file));
  } catch { return null; }
}

/** Per role the latest APPROVED verdict sha that is an ancestor of `head`, else null → { card, security }; `refs` are the story's refs */
function approvedShas(facts, refs, head, { root }) {
  const seen = new Map();
  const behind = (sha) => { if (!seen.has(sha)) seen.set(sha, SHA.test(sha) && run(root, "merge-base", "--is-ancestor", sha, head).status === 0); return seen.get(sha); };
  // a sha counts only while the newest verdict at it is still APPROVED (2e): a later CHANGES at the same H overturns it
  const of = (role) => facts.findLast((one) => one.kind === "verdict" && refs.includes(String(one.story)) && one.data?.role === `${role}-reviewer`
    && one.data.verdict === "APPROVED" && behind(String(one.data.sha).toLowerCase())
    && Facts.verdictAt(facts, refs, `${role}-reviewer`, one.data.sha) === "APPROVED")?.data.sha.toLowerCase() || null;
  return Object.fromEntries(Short.READERS.map((role) => [role, of(role)]));
}

/** Rule 2f of one role: why a carry that git allows still ends (a Done story, an open round-cap question, a later non-APPROVED verdict at one of `shas`), else null */
function endedBy(story, list, refs, role, shas) {
  if (story.stage === "done") return "the story is Done";
  if (RC.openOf(story)) return "a round-cap question is open";
  const objection = shas.find((sha) => { const value = Facts.verdictAt(list, refs, `${role}-reviewer`, sha); return value && value !== "APPROVED"; });
  return objection ? `a later verdict at ${objection.slice(0, 9)} is not APPROVED` : null;
}

/**
 * The gate's one call (merge.js `ready`, so the train too): for each required role of the story with no verdict at the PR head, the
 * carry from its approved head. Prints the switch line, one line per role and returns { roles: { card?: from, security?: from }, fact, lines }
 * (opts.carry of `settle`) or null; never throws. Rule 2f lives here: no later non-APPROVED verdict, no round-cap question, not Done.
 */
function atGate(ctx, gate, store, story, pr, { local = false, unread = false, quiet = false } = {}) {
  const say = (line) => { if (!quiet) console.log(line); };
  try {
    if (!story || unread) return null;
    const refs = [String(story.id), refOf(story.id, store.clone())], head = String(pr.headRefOid).toLowerCase();
    const list = Facts.readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
    const called = lookCalled(list, refs, ctx.root); // #1265 value 6: ends the security approval, at the head too
    const counted = require("../story/steps-ship").sinceBuilt(story, list);
    const need = Short.READERS.filter((role) => (role === "security" && called) || Facts.verdictAt(counted, refs, `${role}-reviewer`, head) !== "APPROVED");
    const verdictShas = need.length ? approvedShas(counted, refs, head, { root: ctx.root }) : {};
    if (!need.some((role) => verdictShas[role])) return null;
    say(switchLine(ctx.root, "approvalCarry"));
    if (get(ctx.root, "approvalCarry").value !== "on") return null;
    const base = pr.baseRefName || gate.config.branches.base, out = { roles: {}, lines: [], refused: {} };
    // #973: the only reader of a change keeps its approval no wider than the card-reviewer's; an unread diff counts as the only reader
    const at = { ...store, config: { ...store.config, branches: { ...store.config.branches, base } } };
    const sole = (sha) => { const found = Short.pathOf(ctx.root, at, sha); return found.why.startsWith("diff not read") || String(Short.readersOf(found, story)) === "security"; };
    for (const role of need) {
      if (!verdictShas[role]) continue;
      const alone = () => [head, verdictShas[role]].some(sole); // asked only when the delta needs it: pathOf is slow in a hook
      let got = role === "security" && called ? { carried: false, rule: "2f", why: CALLED } : carryOf(ctx, { root: ctx.root, config: gate.config, base, headSha: head, pr, role, verdictShas, local, alone });
      if (got.carried) {
        const ended = endedBy(story, list, refs, role, [got.from, ...got.chain]);
        if (ended) got = { carried: false, rule: "2f", why: ended };
      }
      if (!got.carried) { out.refused[role] = got.why; say(`not carried: ${got.rule}: ${got.why} (${role}: a fresh review is needed)`); continue; }
      out.roles[role] = got.from; out.base = got.base; out.files = got.files;
      if (role === "security" && got.code) out.code = true; // a kept security approval over code: the card-reviewer reads the head
      out.lines.push(`approval carried from ${got.from.slice(0, 9)} to ${head.slice(0, 9)}: ${got.why}`);
    }
    if (!out.lines.length) return Object.keys(out.refused).length ? out : null;
    out.lines.forEach(say);
    out.fact = { from: Object.values(out.roles)[0], roles: out.roles, base: out.base, files: out.files, why: out.lines.join("; ") };
    return out;
  } catch (error) {
    say(`not carried: 2a: ${String(error.message).replace(/\s+/g, " ").slice(0, 200)}`);
    return null;
  }
}

/**
 * #730 (docs/specs/approval-head.md): the story's non-forced `approved` facts count at the PR head only at that sha, or over version
 * commits, clean base merges and subject-preserving edits (switch off: the head itself only). → { counts, from }; `from` is the newest
 * approved sha (null: no such fact), the one a refusal names
 */
function approvedAt(ctx, gate, store, story, pr, { unread = false } = {}) {
  const refs = [String(story.id), refOf(story.id, store.clone())], head = String(pr.headRefOid).toLowerCase();
  const own = Facts.readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story)));
  const shas = require("../story/steps-ship").sinceBuilt(story, own).filter((one) => one.kind === "approved" && one.via !== "forced")
    .map((one) => String(one.data?.sha).toLowerCase()).filter((sha) => SHA.test(sha));
  const from = shas.at(-1) || null;
  if (shas.includes(head)) return { counts: true, from };
  if (unread) return { counts: false, from };
  if (get(ctx.root, "approvalCarry").value !== "on") return { counts: false, from };
  const base = pr.baseRefName || gate.config.branches.base;
  const list = Facts.readFacts(store.factsFile).facts; // rule 2f applies to an approved fact as to a verdict
  return { counts: shas.toReversed().some((sha) => { const c = carryOf(ctx, { root: ctx.root, config: gate.config, base, headSha: head, pr, role: "card", verdictShas: { card: sha }, local: !pr.number }); return c.carried && !endedBy(story, list, refs, "card", [c.from, ...c.chain]); }), from };
}

/** #730: throws the one-line refusal of an approval left behind (the approved sha, the head, the reviewer to run); `approved`: a train asks */
function staleRefusal(ctx, gate, store, story, pr, { approved, carry, unread }) {
  const head = String(pr.headRefOid).toLowerCase(), list = Facts.readFacts(store.factsFile).facts, refs = [String(story.id), refOf(story.id, store.clone())];
  // `merge <pr>`: a forced accept is the owner's, a verdict held at the head or carried releases it; a train needs an approved fact that counts
  if (forcedAccept(list, refs, ctx.root, head, { config: gate.config, pr }) && (!approved || latestAccept(list, refs).by === "orchestrator")) return;
  if (!approved && (carry?.roles.card || Facts.verdictAt(require("../story/steps-ship").sinceBuilt(story, list.filter((one) => refs.includes(String(one.story)))), refs, "card-reviewer", head) === "APPROVED")) return;
  const at = approvedAt(ctx, gate, store, story, pr, { unread });
  if (!at.counts && at.from) throw new Error(`PR #${pr.number}: #${story.id}'s approval is at ${at.from.slice(0, 7)}, not at the PR head ${head.slice(0, 7)}: run the card-reviewer on ${head.slice(0, 7)}`);
}

/** #730: the sha of the latest APPROVED verdict of `role` ("security") of the story, or null (a refusal names it) */
const lastApproved = (store, story, role) => {
  const refs = [String(story.id), refOf(story.id, store.clone())];
  const own = require("../story/steps-ship").sinceBuilt(story, Facts.readFacts(store.factsFile).facts.filter((one) => refs.includes(String(one.story))));
  return own.findLast((one) => one.kind === "verdict" && one.data?.role === `${role}-reviewer` && one.data.verdict === "APPROVED")?.data.sha || null;
};

/** #730: the words a security refusal adds when an APPROVED of the security-reviewer sits at an older sha */
const behind = (store, story) => { const left = lastApproved(store, story, "security"); return SHA.test(String(left).toLowerCase()) ? ` (its APPROVED is at ${left.slice(0, 7)}, not at the PR head; a start refused as still counting passes with a brief line "Look again: <why>")` : ""; };

/** The check and hook use the already fetched trusted base, never a supplied carry or a network read. */
function atHead(ctx, store, story, headRefOid, read = null) {
  const outer = bound;
  try {
    bound = read;
    const refs = [String(story.id), refOf(story.id, store.clone())];
    if (!Facts.readFacts(store.factsFile).facts.some((one) => one.kind === "verdict" && refs.includes(String(one.story)) && one.data?.verdict === "APPROVED" && String(one.data.sha).toLowerCase() !== headRefOid)) return null;
    const { baseGate, trustedBranches } = require("./context"), base = trustedBranches(ctx.root, { fetch: false, timeout: read }).base;
    const gate = baseGate(ctx.root, base, { fetch: false, timeout: read });
    return atGate(ctx, gate, store, story, { headRefOid, baseRefName: base }, { local: true, quiet: true });
  } catch { return null; } finally { bound = outer; }
}

module.exports = { pathsOf, deltaSince, lookCalled, carryOf, approvedShas, atGate, atHead, approvedAt, staleRefusal, behind, openChanges, forcedAccept, latestAccept, holds };
