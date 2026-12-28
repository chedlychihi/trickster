// The plan file of a take over (#1212, table 4 of docs/specs/take-over-data.md): `--plan` checks and prints it, `--stories`
// makes its stories, each once, without a shell. Tests: test/install/takeover.test.js, takeover-secrets.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("../install/repo-state");
const { onlyTrickster } = require("../install/plugin-settings");
const { writeJson } = require("../lib/artifacts");
const { titleFromText } = require("../story/text");
const { read, parse, clean, holdsSecret, labelOf, SETTINGS, PLAN_FILE } = require("./survey");
const { scanText, isEnvFile } = require("../checks/secrets");

const BRANCH = "chore/trickster-takeover";
const DO = ["yours", "retire", "replace", "turn into", "finish first", "leave", "keep"]; // the table's order
const list = (value) => (Array.isArray(value) ? value.filter((one) => one && typeof one === "object") : []);

/** A plan file → { plan } or { error }; a secret in it is named by line, never shown */
function load(file) {
  let text;
  try { text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""); } catch { return { error: `no plan file: ${file}` }; }
  const at = text.split(/\r?\n/).findIndex(holdsSecret);
  if (at >= 0) return { error: `the plan file holds a secret (line ${at + 1}): take it out` };
  try {
    const raw = JSON.parse(text);
    return { plan: { ...raw, parts: list(raw.parts), items: list(raw.items), broken: list(raw.broken) } };
  } catch { return { error: "the plan file is not valid JSON" }; }
}

/** The line numbers of `text` that hold something and no item with a story or a reason covers */
function uncovered(text, items) {
  const covered = new Set();
  for (const item of items) {
    const [, from, to] = /^(\d+)(?:-(\d+))?$/.exec(String(item.lines)) || [];
    if (from && (item.story || item.title || item.left)) for (let at = Number(from); at <= Number(to || from); at += 1) covered.add(at);
  }
  return text.split(/\r?\n/).flatMap((line, at) => (line.trim() && !covered.has(at + 1) ? [at + 1] : []));
}

/** The files with uncommitted work; trickster's own lines in the settings file count as none */
function dirty(top) {
  const files = new Set(git(top, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all"]).stdout.split("\0").filter(Boolean).map((line) => line.slice(3)));
  if (files.has(SETTINGS)) {
    const head = git(top, ["show", `HEAD:${SETTINGS}`]);
    if (onlyTrickster(head.status === 0 ? head.stdout : "{}", read(top, SETTINGS) ?? "{}")) files.delete(SETTINGS);
  }
  return files;
}

/** The file of an item as the plan's base holds it has a secret hit: nothing of it goes into a story */
function secretAt(top, base, file) {
  if (isEnvFile(String(file))) return true;
  const run = git(top, ["show", `${/^[0-9a-f]{7,64}$/.test(base) ? base : "HEAD"}:${file}`]);
  return run.status === 0 && scanText(String(file), run.stdout).length > 0;
}

function faults(top, plan, parts, skipped, secrets) {
  const hidden = new Set(secrets.map((hit) => hit.file));
  const out = [], found = new Map(parts.map((part) => [part.id, part])), changed = dirty(top);
  for (const part of parts) if (!plan.parts.some((row) => row.id === part.id)) out.push(`${part.id}: no row`);
  for (const row of plan.parts) {
    const part = found.get(row.id), id = clean(row.id);
    if (!part) { if (!(skipped && /^(pr|issue):/.test(id))) out.push(`${id}: not found in the project, so git does not hold it as planned`); continue; }
    if (!DO.includes(row.do)) out.push(`${id}: "do" must be one of ${DO.join(", ")}`);
    if (!String(row.why || "").trim()) out.push(`${id}: a row without a reason`);
    // #1345: setup writes into CLAUDE.md, so --check would read it as still there for ever
    if (row.id === "rules:CLAUDE.md" && ["retire", "replace"].includes(row.do)) out.push(`${id}: "do" cannot be retire or replace, because setup writes into this file: use keep, and for each line that goes add an entry to "items" with "file", "lines" and "left" (the reason)`);
    if (row.sha !== part.sha) out.push(`${id}: changed since it was read: run trickster audit --json again`);
    for (const file of [part.file, part.script]) if (file && changed.has(file)) out.push(`${id}: uncommitted work in ${file}: commit or undo it first`);
    if ([part.file, part.script].some((file) => file && hidden.has(clean(file))) && !["yours", "keep", "leave"].includes(row.do)) out.push(`${id}: holds a secret: only yours, keep or leave`);
    if (part.kind === "plan" && ["turn into", "retire", "replace"].includes(row.do)) {
      const lines = uncovered(read(top, part.file) ?? "", plan.items.filter((item) => item.file === part.file));
      if (lines.length) out.push(`${part.file} lines ${lines.slice(0, 20).join(", ")}: no story and no reason`);
    }
  }
  for (const item of plan.items) if (secretAt(top, plan.base, item.file)) out.push(`${clean(item.file)}:${clean(item.lines)}: the file holds a secret: no item may name it`);
  return out;
}

/** A foreign title as a code span, so `fixes #12` closes nothing and `@name` calls nobody */
const code = (text) => `\`${clean(text).replace(/`/g, "'")}\``;
const cell = (text) => String(text).replace(/\|/g, "\\|");

const PAUSE = "From now until the setup pull request is merged, no other branch of this clone can commit.";

/** The one table: yours, what goes, what changes, then the keeps in one line. `parts` only adds GitHub's titles */
function render(plan, parts = [], secrets = []) {
  const found = new Map(parts.map((part) => [part.id, part]));
  const groups = new Map();
  for (const row of plan.parts) {
    if (row.do === "keep") continue;
    const why = `${row.to ? `${clean(row.to)}: ` : ""}${clean(row.why)}`;
    const [kind, ...tail] = String(row.id).split(":");
    const key = JSON.stringify([DO.indexOf(row.do), clean(row.do), why, kind]);
    const label = ["pr", "issue"].includes(kind) ? found.get(row.id)?.label || code(row.id) : labelOf(row.id);
    const where = ["rules", "plan", "ci", "githooks"].includes(kind) && tail.join(":") !== "prepare" ? ` ${code(tail.join(":"))}` : "";
    groups.set(key, [...(groups.get(key) || []), `${label}${where}`]);
  }
  const rows = [...new Set(secrets.map((hit) => hit.file))].map((file) => [clean(file), "yours", "holds a secret: trickster changes and copies nothing of it"]);
  rows.push(...[...groups].map(([key, names]) => [JSON.parse(key), names]).sort((a, b) => a[0][0] - b[0][0]).map(([[, what, why], names]) => [names.join(", "), what, why]));
  // a line of a rules file that goes is shown; a plan file's lines are covered by its own row
  const planFiles = new Set(plan.parts.filter((row) => String(row.id).startsWith("plan:")).map((row) => String(row.id).slice(5)));
  for (const item of plan.items.filter((one) => !one.title && one.left && !planFiles.has(one.file))) rows.push([`${clean(item.file)}:${clean(item.lines)}`, "line goes", clean(item.left)]);
  for (const item of plan.items.filter((one) => one.title)) rows.push([`${clean(item.file)}:${clean(item.lines)}`, "story", code(item.title)]);
  for (const one of plan.broken) rows.push([clean(one.file), "set aside", code(one.title || `Repair ${one.file}`)]);
  const kept = plan.parts.filter((row) => row.do === "keep").length;
  return ["| # | Found | Do | Becomes, or why |", "|---|---|---|---|", ...rows.map((row, at) => `| ${at + 1} | ${row.map(cell).join(" | ")} |`), "", `Keep: ${kept} parts, unchanged`, PAUSE].join("\n");
}

function planCommand(top, file, { found, skipped, state, out, err }) {
  const loaded = load(file);
  if (loaded.error) { err(`trickster audit --plan: ${loaded.error}`); return 1; }
  const open = state.problem ? [state.problem] : faults(top, loaded.plan, found.parts, skipped, found.secrets);
  if (open.length) { err(["trickster audit --plan: refused:", ...open.map((line) => `- ${line}`)].join("\n")); return 1; }
  out(render(loaded.plan, found.parts, found.secrets));
  return 0;
}

/** Every story the plan still lacks: { entry (gets `story`), title, mark, text } */
function wanted(top, plan, env) {
  const jobs = [];
  // #1345: a set-aside test titled as a plan item is that item's job: one story, both numbered
  const key = (title) => titleFromText(String(title).replace(/[^\S ]|[\p{Cc}\p{Cf}]/gu, "")).title;
  const titled = (one) => one.title || `Repair ${one.file}`;
  const pairOf = (one) => plan.items.find((item) => item.title && key(item.title) === key(titled(one)));
  for (const one of plan.broken.filter((entry) => entry.story)) { const item = pairOf(one); if (item && !item.story) item.story = one.story; }
  for (const item of plan.items.filter((one) => one.title && !one.story)) {
    if (secretAt(top, plan.base, item.file)) throw new Error(`${clean(item.file)}: holds a secret: nothing of it becomes a story`);
    const [, from, to] = /^(\d+)(?:-(\d+))?$/.exec(String(item.lines)) || [];
    const base = git(top, ["show", `${/^[0-9a-f]{7,64}$/.test(plan.base) ? plan.base : "HEAD"}:${item.file}`]);
    const whole = base.status === 0 && from ? base.stdout.split(/\r?\n/).slice(from - 1, Number(to || from)).join("\n") : "";
    jobs.push({ entry: item, also: [], title: item.title, mark: `plan:${item.file} ${item.lines}`, text: `${item.file}:${item.lines}\n${whole}` });
  }
  for (const one of plan.broken.filter((entry) => !entry.story)) {
    const title = titled(one), item = pairOf(one);
    if (item?.story) one.story = item.story;
    else if (item) jobs.find((job) => job.entry === item).also.push(one);
    else jobs.push({ entry: one, also: [], title, mark: `test:${one.file}`, text: `${one.file}, set aside since ${one.since}` });
  }
  const prs = plan.parts.filter((row) => /^(pr|issue):\d+$/.test(row.id) && row.do === "turn into" && !row.story);
  if (prs.length) {
    const titles = new Map(require("./remote").remote(top, env).parts.map((part) => [part.id, part.title]));
    for (const row of prs) {
      if (!titles.has(row.id)) throw new Error(`${row.id}: could not be read on GitHub`);
      const [kind, number] = row.id.split(":");
      jobs.push({ entry: row, also: [], title: `${kind === "pr" ? "Finish PR" : "Issue"} #${number}: ${titles.get(row.id)}`, mark: row.id, text: kind === "pr" ? `pull request #${number}: its branch stays` : `GitHub issue #${number}` });
    }
  }
  return jobs;
}

/** `--stories`, the one form that writes: only on the takeover branch, only for the main conversation */
function stories(top, { env, out, err }) {
  const refuse = (why) => { err(`trickster audit --stories: ${why}`); return 1; };
  const branch = git(top, ["symbolic-ref", "--short", "-q", "HEAD"]).stdout.trim();
  if (branch !== BRANCH) return refuse(`only on branch ${BRANCH}`);
  const store = require("../story/store").openStore(top);
  const agent = env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(store.dir, Date.now(), ["audit", "--stories"]);
  if (agent) return refuse("refused for a subagent: only the main conversation makes the stories");
  const file = path.join(top, PLAN_FILE);
  const loaded = load(file);
  if (loaded.error) return refuse(loaded.error);
  const raw = parse(read(top, PLAN_FILE));
  const plan = { ...loaded.plan, ...raw };
  const letter = require("../story/clone").cloneIdOf(store.dir);
  const nameOf = (id) => (letter ? `${letter}-${id}` : String(id));
  const taken = new Set([...list(plan.items), ...list(plan.broken), ...list(plan.parts)].map((one) => String(one.story)));
  let jobs;
  try { jobs = wanted(top, { ...plan, items: list(plan.items), broken: list(plan.broken), parts: list(plan.parts) }, env); } catch (error) { return refuse(error.message); }
  writeJson(file, plan); // an entry linked to a story made before has no job of its own
  for (const job of jobs) {
    const title = titleFromText(String(job.title).replace(/[^\S ]|[\p{Cc}\p{Cf}]/gu, ""));
    if (title.error) return refuse(`${job.mark}: ${title.error}`);
    const mark = `takeover: ${job.mark}`;
    // made by a run that died before the number was written: same mark and title, in no entry yet
    let id = store.read().items.find((one) => one.title === title.title && String(one.details).split("\n").includes(mark) && !taken.has(nameOf(one.id)))?.id;
    if (id === undefined) {
      const done = store.change((current) => require("../story/stories").addStory(current, { title: title.title, details: `${mark}\n${require("../checks/secrets").scrub(job.text, env)}`, stage: "inbox" },
        { by: "claude", now: store.now(), kinds: store.kinds, config: store.config }));
      if (done.error) return refuse(`${job.mark}: ${done.error}`);
      id = done.item.id;
    }
    for (const entry of [job.entry, ...job.also]) entry.story = nameOf(id);
    taken.add(job.entry.story);
    writeJson(file, plan); // after each one, so a stop halfway makes none twice
    out(`${job.entry.story} ${clean(title.title)}`);
  }
  out(`${jobs.length} stories in the Inbox`);
  return 0;
}

module.exports = { planCommand, stories, render, code, load, uncovered, BRANCH };
