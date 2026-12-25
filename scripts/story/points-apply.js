// `story points <id> --apply <file> [--yes <n,…>|none]` and `--apply --unread` (#689, docs/specs/stories-stay-true-data.md):
// the answers of a read, taken only with proof (the quoted line on the base) and, for `built`, the main conversation's yes.
// Without --yes nothing is written. Tests: test/story/points-net.test.js.
const S = require("./stories");
const M = require("./management");
const { pointsOf, everyOf, answersItself, USAGE } = require("./points");
const { ended, git } = require("./checklist");
const { openLines } = require("./steps");
const { openProposals } = require("./needs-you");
const { isTestFile } = require("../checks/feature-tests");
const { clean, clip, iso, refused } = require("./text");

const LINE = /^#?(\d+\.\d+)\s+(built|twice|old|open|unclear)(?:\s+(.*))?$/;

/** The base's commit that holds the quoted line, else why not */
function quoted(store, file, quote) {
  const base = `origin/${store.config.branches.base}`;
  // a spec or a test says what should be, never that it is built
  if (/^docs\/specs\//i.test(file) || isTestFile(file, store.config)) return { error: `${file} is a spec or a test file: no proof of built` };
  if (quote.length < 10) return { error: "the quoted code is under 10 characters" };
  const shown = git(store.root, "show", `${base}:${file}`);
  const at = shown.status === 0 ? shown.stdout.split(/\r?\n/).findIndex((line) => line.trim() === quote) : -1;
  if (at < 0) return { error: `"${quote}" does not stand in ${file} on ${base}` };
  const blame = git(store.root, "blame", "--porcelain", "-L", `${at + 1},${at + 1}`, base, "--", file);
  return blame.status === 0 ? { commit: blame.stdout.slice(0, 40) } : { error: `git blame failed for ${file} on ${base}` };
}

/** The file's lines as Map(ref → { verb, value, file, quote, commit }) */
function answersOf(store, path) {
  let text;
  try { text = require("node:fs").readFileSync(path, "utf8"); } catch (error) { return { error: `${path} could not be read: ${error.message}` }; }
  const answers = new Map(), base = store.config.branches.base;
  let fetched = false;
  for (const line of text.split(/\r?\n/).map((one) => one.trim()).filter(Boolean)) {
    const [, ref, verb, rest = ""] = LINE.exec(line) || [];
    if (!ref || answers.has(ref) || (verb !== "open" && !rest.trim())) return { error: `${ref && answers.has(ref) ? "answered twice" : "not an answer"}: ${line}` };
    const answer = { verb, value: clean(rest) };
    if (verb === "built") {
      const match = /^(.+?):\s*"(.*)"$/.exec(rest.trim());
      if (!match) return { error: `${ref}: built <file>: "<one line of code>"` };
      // once: the quote is judged against the base as it is now, never an older copy
      if (!fetched && git(store.root, "fetch", "--quiet", "origin", base).status !== 0) return { error: `${ref}: git fetch origin ${base} failed, so no \`built\` answer is taken` };
      fetched = true;
      const file = require("node:path").posix.normalize(match[1].replace(/\\/g, "/"));
      const found = quoted(store, file, match[2].trim());
      if (found.error) return { error: `${ref}: ${found.error}` };
      Object.assign(answer, { file, quote: match[2].trim(), commit: found.commit });
    }
    if (verb === "twice") answer.value = rest.trim().replace(/^#/, "");
    answers.set(ref, answer);
  }
  return { answers };
}

function marked(point) {
  if (!point.due || !answersItself(point)) return null;
  if (point.mark === "twice") return { verb: "twice", value: point.keeper };
  return { verb: "old", value: point.mark === "ended" ? `ended: #${point.ended} is done` : "old plan" };
}

/** Each point of story `id` with its answer, checked against the list as it is now: { item, final } or a refusal */
function planned(list, id, answers, now, every) {
  const found = S.find(list, id);
  if (found.error) return found;
  const all = pointsOf(list, now, every);
  const mine = all.filter((point) => point.item.id === found.item.id);
  const gone = [...answers.keys()].find((ref) => !mine.some((point) => point.ref === ref));
  if (gone) return refused(409, `${gone} is no open point of #${found.item.id} (ended since the read?): nothing written`);
  const missing = mine.filter((point) => point.due && !answers.has(point.ref) && !marked(point));
  if (missing.length) return refused(409, `no answer for ${missing.map((point) => point.ref).join(", ")}: nothing written, the points stay due`);
  const final = mine.map((point) => ({ point, answer: answers.get(point.ref) || marked(point) })).filter((one) => one.answer);
  const dropped = new Set(final.filter((one) => ["twice", "old"].includes(one.answer.verb)).map((one) => one.point.ref));
  for (const { point, answer } of final) {
    if (point.step?.from !== undefined && ["old", "twice"].includes(answer.verb)) return refused(409, `${point.ref} is the wish #${point.step.from}: only built, open or unclear: nothing written`);
    if (answer.verb === "twice" && (dropped.has(answer.value) || !all.some((one) => one.ref === answer.value))) return refused(409, `${point.ref} twice ${answer.value}: the copy that stays must be an open point, not dropped too: nothing written`);
  }
  return { item: found.item, final, all };
}

/** The story with every answer written; `ticked`: the numbers of the `built` points the main conversation named */
function written(item, final, { ticked, unattended, now }) {
  const { proposal } = require("./inbox");
  let next = item;
  const said = [];
  for (const { point, answer } of final) {
    const { verb, value } = answer, n = point.n;
    const check = { checkedAt: iso(now), unclear: verb === "unclear" ? clip(value, 200) : undefined };
    if (!point.step) next = { ...next, ...check };
    else next = { ...next, steps: next.steps.map((step) => (step.id === n ? { ...step, ...check } : step)) };
    if (verb === "built" && ticked.has(n)) {
      if (!point.step) said.push(`${point.ref} is built: end the story yourself: trickster story end ${item.id} answered --why "<text>"`);
      else {
        const resolution = M.resolution("done", {}, "claude", now);
        next = M.touch({ ...next, steps: next.steps.map((one) => (one.id === n ? { ...one, done: true, doneBy: "claude", doneAt: iso(now), commit: answer.commit, resolution } : one)) }, now);
        said.push(`${point.ref} ticked (${answer.commit.slice(0, 9)})`);
      }
    } else if (verb === "old" || verb === "twice") {
      const reason = clip(verb === "old" ? value : `twice ${value}`, 200);
      // nobody watching: an `old`, and a reader's `twice` naming another story, are only proposed; the story itself always
      const across = verb === "twice" && value.split(".")[0] !== String(item.id);
      if (!point.step || (unattended && (verb === "old" || across))) {
        const head = point.step ? `step drop ${n}:` : `end #${item.id}:`, text = `${head} ${reason}`;
        if (openProposals(next).some((entry) => entry.text.startsWith(head))) { said.push(`${point.ref} is proposed already`); continue; }
        const done = proposal({ items: [next] }, next, text, { by: "claude", now, exit: point.step ? "step-drop" : "end" });
        if (done.error) return done;
        next = done.item;
        said.push(`${point.ref} proposed: ${reason}`);
      } else {
        next = M.touch(ended(next, next.steps.find((one) => one.id === n), "dropped", { reason }, now), now);
        said.push(`${point.ref} dropped: ${reason}`);
      }
    }
  }
  // with no line left the story itself is the point: it was just looked at
  if (!openLines(next).length) next = { ...next, checkedAt: iso(now) };
  return { item: next, said };
}

const put = (list, item) => ({ ...list, items: list.items.map((one) => (one.id === item.id ? item : one)) });

/** The read failed twice: every due point is looked at and stays open */
function unread(id, { store, out, err }) {
  const now = store.now();
  const done = store.change((list) => {
    const found = S.find(list, id);
    if (found.error) return found;
    const due = pointsOf(list, now, everyOf(store)).filter((point) => point.item.id === found.item.id && point.due);
    if (!due.length) return refused(409, `#${found.item.id} has no due point`);
    const numbers = new Set(due.map((point) => point.n)), at = iso(now);
    const item = { ...found.item, ...(numbers.has(0) ? { checkedAt: at } : {}), steps: found.item.steps.map((step) => (numbers.has(step.id) ? { ...step, checkedAt: at } : step)) };
    const logged = M.logEntry(item, "note", `points not read, all stay open: ${due.map((point) => point.ref).join(", ")}`.slice(0, 2000), { by: "claude", now });
    return { status: 200, item: logged.item, list: put(list, logged.item) };
  });
  if (done.error) { err(done.error); return 1; }
  out(`Points of #${done.item.id} marked as not read: they stay open`);
  return 0;
}

function run(rest, { store, out, err, local, caller }) {
  const fail = (error) => { err(error); return 1; };
  if (caller()) return fail("story points --apply: refused for a subagent: only the main conversation applies answers; report them in your hand-off");
  const words = [...rest];
  const take = (flag, size) => { const at = words.indexOf(flag); return at < 0 ? undefined : words.splice(at, size)[size - 1]; };
  const unreadAll = take("--unread", 1), yes = take("--yes", 2), file = take("--apply", unreadAll ? 1 : 2);
  if (words.length !== 1 || !file || (rest.includes("--yes") && !/^(?:none|\d+(?:,\d+)*)$/.test(yes || ""))) return fail(USAGE);
  const target = local(words[0]);
  if (target.error) return fail(target.error);
  if (unreadAll) return unread(target.id, { store, out, err });

  const read = answersOf(store, file);
  if (read.error) return fail(`${read.error}: nothing written`);
  const unattended = require("./next-start").unattendedOf(store), every = everyOf(store);
  const ticked = new Set(yes && yes !== "none" ? yes.split(",").map(Number) : []);
  const check = (list) => {
    const plan = planned(list, target.id, read.answers, store.now(), every);
    if (plan.error) return plan;
    const unknown = [...ticked].find((n) => !plan.final.some((one) => one.point.n === n && one.answer.verb === "built"));
    return unknown === undefined ? plan : refused(409, `--yes ${unknown}: no \`built\` answer for that point: nothing written`);
  };

  if (yes === undefined) {
    const plan = check(store.read());
    if (plan.error) return fail(plan.error);
    for (const { point, answer } of plan.final) {
      const kept = answer.verb === "twice" ? `: ${plan.all.find((one) => one.ref === answer.value).text}` : "";
      const said = answer.verb === "built" ? `${answer.file} (${answer.commit.slice(0, 9)}): ${answer.quote}` : `${answer.verb}${answer.value ? ` ${answer.value}` : ""}${kept}`;
      out(`${point.ref}  ${point.text}\n    ${said}`);
    }
    out("Nothing written: run it again with --yes <n,…> naming the built points to tick, or --yes none");
    return 0;
  }
  let said = [];
  const done = store.change((list) => {
    const plan = check(list);
    if (plan.error) return plan;
    const result = written(plan.item, plan.final, { ticked, unattended, now: store.now() });
    if (result.error) return result;
    said = result.said;
    return { status: 200, item: result.item, list: put(list, result.item) };
  });
  if (done.error) return fail(done.error);
  out([`Points of #${done.item.id} checked`, ...said].join("\n"));
  return 0;
}

module.exports = { run };
