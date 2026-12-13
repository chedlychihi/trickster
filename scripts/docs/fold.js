// The read-only fold list (#906, docs/specs/docs-structure.md, values 2, 3, 10).
// Callers supply story state and open branches; this module neither removes specs nor starts a docs PR.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { loadConfig } = require("../lib/config");
const { docsOf } = require("../lib/config-work");
const { pagesOf, coveringPages } = require("./pages");
const slash = (value) => String(value ?? "").replace(/\\/g, "/");
const unique = (values) => [...new Set(values)];
const line = (value) => String(value ?? "").trim().split(/\r?\n/)[0];

function specsOf(root, problems) {
  const folder = path.join(root, "docs", "specs");
  let entries;
  try { entries = fs.readdirSync(folder, { withFileTypes: true }); }
  catch (error) { if (error.code !== "ENOENT") problems.push(`docs/specs/: cannot read specs (${error.code || line(error.message)})`); return []; }
  return entries.filter((one) => one.name.endsWith(".md") && !one.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)).map((entry) => {
    const spec = `docs/specs/${entry.name}`;
    try {
      if (!entry.isFile()) throw new Error("not a regular file");
      const text = fs.readFileSync(path.join(folder, entry.name), "utf8").replace(/\r\n?/g, "\n");
      const title = /^# .+$/m.exec(text)?.[0] ?? ""; // a template mark can precede the title
      const ids = unique([...title.matchAll(/#(\d+)/g)].map((one) => Number(one[1])));
      const touches = text.split(/^## Touches[ \t]*$/m)[1]?.split(/^#{1,2} /m)[0] ?? "";
      const files = unique([...touches.matchAll(/`([^`\n]+)`/g)].map((one) => slash(one[1])));
      return { spec, ids, files };
    } catch (error) {
      const reason = `cannot read spec (${error.code || line(error.message)})`;
      problems.push(`${spec}: ${reason}`);
      return { spec, ids: [], files: [], reason };
    }
  });
}

/** All git questions are batched across specs. A failed answer is never treated as an empty diff. */
function historyOf(root, base, branches, problems) {
  const errors = [], changed = [], byBranch = [];
  const git = (args, question) => {
    const done = spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 10000, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    if (!done.error && done.status === 0) return done.stdout;
    const reason = `${question}: ${line(done.error?.message || done.stderr) || `git exited ${done.status}`}`;
    errors.push(reason); problems.push(reason); return null;
  };
  const shallow = git(["rev-parse", "--is-shallow-repository"], "git history");
  if (shallow?.trim() === "true") {
    const reason = "git history is shallow; complete history is needed before folding specs";
    errors.push(reason); problems.push(reason);
  }
  const last = git(["log", "-1", "--first-parent", "--format=%H", base, "--", "docs/features/"], `git history on ${base}`);
  if (last !== null) {
    const range = last.trim() ? `${last.trim()}..${base}` : base;
    const files = git(["log", "--first-parent", "--merges", "--diff-merges=first-parent", "--format=", "--name-only", "-z", range, "--"], `git merged files on ${base}`);
    if (files !== null) changed.push(...files.split("\0").filter(Boolean));
  }
  for (const branch of unique(branches)) {
    const files = git(["diff", "--name-only", "-z", "--no-renames", `${base}...${branch}`, "--", "docs/specs/"], `git diff branch ${branch}`);
    if (files !== null) byBranch.push({ branch, files: new Set(files.split("\0").filter(Boolean)) });
  }
  return { errors, changed: unique(changed).sort(), byBranch };
}

function openPart(story, ids, byId) {
  const seen = new Set();
  let parent = story.parent;
  while (parent != null && !seen.has(parent)) {
    if (ids.includes(parent)) return true;
    seen.add(parent); parent = byId.get(parent)?.parent;
  }
  return false;
}

function retention(one, stories, history) {
  if (one.reason) return one.reason;
  if (!one.ids.length) return "no story IDs in the spec title";
  const byId = new Map(stories.map((story) => [story.id, story]));
  for (const id of one.ids) if (byId.get(id)?.merged !== true) return `story #${id} is not merged`;
  const open = stories.filter((story) => story.merged !== true);
  for (const story of open) if (openPart(story, one.ids, byId)) return `part #${story.id} is open`;
  for (const story of open) {
    if (slash(story.spec) === one.spec) return `open story #${story.id} has it as its spec`;
    if (slash(story.text).includes(one.spec)) return `open story #${story.id} names it`;
  }
  for (const branch of history.byBranch) if (branch.files.has(one.spec)) return `branch ${branch.branch} changes it`;
  return history.errors[0] ?? null;
}

/** { mode, fold, kept, changed, proposal, problems }; uncertainty keeps the spec with one reason. */
function foldList(root, { base = "main", stories = [], branches = [] } = {}) {
  const out = { mode: "on", fold: [], kept: [], changed: [], proposal: null, problems: [] };
  try { out.mode = docsOf(loadConfig(root)?.work).fold; }
  catch (error) { out.problems.push(`trickster.config.json: ${line(error.message)}`); return out; }
  if (out.mode === "off") return out;
  const pages = pagesOf(root);
  out.problems.push(...pages.flatMap((page) => page.problems));
  const specs = specsOf(root, out.problems);
  const history = historyOf(root, base, branches, out.problems);
  if (!history.errors.length) out.changed = pages.flatMap((page) => {
    const files = history.changed.filter((file) => coveringPages([page], file).length);
    return files.length ? [{ page: page.file, files }] : [];
  });
  let eligible = 0;
  for (const one of specs) {
    let reason = retention(one, stories, history);
    if (!reason) {
      eligible += 1;
      const scores = new Map();
      for (const file of one.files) for (const page of coveringPages(pages, file)) scores.set(page, (scores.get(page) ?? 0) + 1);
      const ranked = [...scores].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      if (!one.files.length) reason = "no Touches files; a docs agent must choose its page";
      else if (!ranked.length) reason = "no valid living page covers its Touches files";
      else if (ranked[1]?.[1] === ranked[0][1]) reason = `page coverage is tied: ${ranked.filter((entry) => entry[1] === ranked[0][1]).map((entry) => entry[0]).join(", ")}`;
      else out.fold.push({ spec: one.spec, ids: one.ids, page: ranked[0][0] });
    }
    if (reason) out.kept.push({ spec: one.spec, reason });
  }
  if (!pages.length && eligible >= 5) out.proposal = { kind: "pages", specs: eligible };
  return out;
}

module.exports = { foldList };
