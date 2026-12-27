// The Plan's document listing (value 3; #980): the report sources plus one Pictures row per story.
// Built only when a section asks; a heading is read once per file time and size (4 KB). The text itself opens through reports.js.
// A story's own documents and the reader's one read (docs/specs/story-window-checks.md, values 8 and 9, #1186) are here too.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { StringDecoder } = require("node:string_decoder");
const { NIGHT, reportSources, filesOf, folderOf, headingOf, readReport } = require("./reports");
const { githubRepo } = require("./prs");
const { roleOf, resultsOf } = require("./report-results");
const { PICTURE_NAME } = require("./actions-panel");
const { titleFields } = require("../story/text");
const { clip } = require("../story/text");

const PAGE = 20;
const RECENT = 200; // the page counts what is new among these
/** A subject has no leading story number, commit number or file path (the story stands in its own column) */
const subjectOf = (title) => title.replace(/^#\d+\b[\s:,.-]*/, "")
  .replace(/(\b(at|in|on|of) )?\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/gi, "")
  .replace(/(\b(at|in|on|of) )?(?<![\w./\\-])(?:[\w.-]+[\\/])+[\w-]+\.\w{1,5}(:\d+)?/g, "")
  .replace(/\(\s*\)/g, "").replace(/\s+/g, " ").replace(/[\s,:;-]+$/, "").trim();
// target and after screenshots, as built-gate.js and the drawings label them
const SHOT = /^(after|target)\b|:\s*(final|target)$/i;

/** Every document, newest first; `story` is its id or null, `file` the path of a text document */
function allDocuments(state) {
  const { store, config } = state, items = state.list.items;
  const known = new Set(items.map((item) => item.id));
  // a spec belongs to the first story that names it (owner 16-12), else to the whole goal
  let said;
  const namer = (name) => (said ??= [...items].sort((a, b) => a.id - b.id).map((item) => [item.id, JSON.stringify(item)]))
    .find(([, text]) => text.includes(`specs/${name}`))?.[0];
  const docs = reportSources(store.root, config).filter((source) => source.kind).flatMap((source) => {
    const files = filesOf(store.root, source);
    if (!files.length) return [];
    const folder = folderOf(store.root, source);
    const shown = path.relative(store.root, source.folder).replace(/\\/g, "/");
    return files.map(({ name, at, size }) => {
      const role = source.id === "handoff" ? roleOf(name) : null;
      const id = source.id === "spec" ? namer(name) : role?.id;
      // a user's own: a session file that is no night report, a hand-off file without a story number
      const own = source.kind === "night" ? !NIGHT.test(name) : source.id === "handoff" && !role;
      const kind = own ? "own" : role && /(^|-)reviewer$/.test(role.role) ? "review" : source.kind;
      return { dir: source.id, name, at, kind, ...(role ? { role: role.role, part: role.part } : {}), story: known.has(id) ? id : null, path: `${shown}/${name}`, file: path.join(folder, name), sig: `${at}:${size}` };
    });
  });
  for (const item of items) {
    const pictures = [].concat(item.pictures || []).flatMap((one) => {
      const name = path.basename(String(one?.path || "")), label = String(one?.label ?? "").trim();
      return SHOT.test(label) && PICTURE_NAME.test(name) && fs.existsSync(path.join(store.dir, "pictures", name)) ? [{ name, label, at: String(one.at || "") }] : [];
    });
    if (!pictures.length) continue;
    docs.push({ dir: "pictures", name: String(item.id), at: pictures.map((one) => one.at).sort().at(-1), kind: "pictures", story: item.id,
      title: `${pictures.length} screenshot${pictures.length === 1 ? "" : "s"}`, pictures: pictures.map(({ name, label }) => ({ name, label })) });
  }
  return docs.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || a.name.localeCompare(b.name));
}

/** GET /api/reports[?from&kind&track]: 20 rows, or null (a bad `from`, no such track). Without a track: no specs, no pictures */
function listDocuments(state, query) {
  const from = query.get("from") ?? "0", kind = query.get("kind"), track = query.get("track");
  if (!/^(0|[1-9]\d{0,8})$/.test(from)) return null;
  const ids = track === null ? null : require("./status-band").trackIds(state, track);
  if (track !== null && !ids) return null;
  const all = allDocuments(state).filter((one) => ids || !["spec", "pictures"].includes(one.kind)); // a spec and pictures are read in their story's window
  const found = all.filter((one) => (!kind || one.kind === kind) && (!ids || ids.has(one.story)));
  const items = new Map(state.list.items.map((item) => [item.id, item]));
  const results = resultsOf(state);
  const row = ({ dir, name, kind: type, at, story, path: shown, file, sig, title, pictures, role, part }) => ({ dir, name, kind: type, at, path: shown,
    ...(role ? { role, part, ...results(items.get(story), role, part) } : {}),
    title: title ?? (subjectOf(headingOf(file, sig)) || name.replace(/\.md$/, "")),
    story: story === null ? null : { id: story, ...titleFields(items.get(story)), short: titleFields(items.get(story)).short || titleFields(items.get(story)).title }, ...(pictures ? { pictures } : {}) });
  // the goal's latest hand-off and night report ride along, so the open Plan asks once
  const latest = kind || ids ? {} : { latest: ["handoff", "night"].map((one) => all.find((doc) => doc.kind === one)).filter(Boolean).map(row) };
  if (ids || kind) return { total: found.length, rows: found.slice(Number(from), Number(from) + PAGE).map(row) };
  const counts = {};
  for (const one of all) counts[one.kind] = (counts[one.kind] || 0) + 1;
  return { total: found.length, rows: found.slice(Number(from), Number(from) + PAGE).map(row), ...latest, counts,
    newest: all.length ? row(all[0]) : null, recent: all.slice(0, RECENT).map((one) => [`${one.dir}/${one.name}@${one.at}`, one.kind]) };
}

const LIMIT = 200 * 1024;
const SPEC_NAME = /^(?!.*\.\.)[^\\/:\x00]+\.md$/;
const WHOSE = { "card-reviewer": "Code review", "security-reviewer": "Security review", "ux-reviewer": "Screen review", "spec-reviewer": "Spec review", "isolation-reviewer": "Isolation review" };
const HANDS = { builder: "Builder's", "test-writer": "Test-writer's", "pr-shipper": "Shipper's", "ci-fixer": "Check fixer's" };

/** The story's branch while it is not done; a name with ".." reads nothing. The branch comes from the story, never from a request */
function branchOf(item) {
  const branch = String(item.link?.branch ?? "");
  return item.stage !== "done" && branch && !branch.startsWith("-") && !branch.split("/").includes("..") ? branch : null;
}
const gitOut = (root, args) => {
  const run = spawnSync("git", args, { cwd: root, windowsHide: true, timeout: 10000, maxBuffer: 4 * 1024 * 1024 });
  return run.status === 0 ? run.stdout : null;
};
/** docs/specs/<name> on the branch, local then origin: { ref, bytes }, else null */
function onBranch(root, branch, name) {
  for (const ref of branch ? [`refs/heads/${branch}`, `refs/remotes/origin/${branch}`] : []) {
    const bytes = gitOut(root, ["cat-file", "blob", `${ref}:docs/specs/${name}`]);
    if (bytes) return { ref, bytes };
  }
  return null;
}

/** The text's "#<n>" that are stories of this project */
function knownIn(state, text) {
  const ids = new Set(state.list.items.map((item) => item.id));
  return [...new Set((text.match(/#\d+\b/g) || []).map((one) => Number(one.slice(1))))].filter((id) => ids.has(id));
}

/** GET /api/reports/<group>/<name>: one document as written, or null. A spec with `story` is read from that story's branch first */
function readDocument(state, group, name, query) {
  if (query.has("file")) return null;
  const item = group === "spec" && SPEC_NAME.test(name) && state.list.items.find((one) => String(one.id) === query.get("story"));
  const found = item && onBranch(state.store.root, branchOf(item), name);
  if (found) {
    const truncated = found.bytes.length > LIMIT, decoder = new StringDecoder("utf8");
    const text = decoder.write(found.bytes.subarray(0, LIMIT)) + (truncated ? "" : decoder.end());
    return { name, size: found.bytes.length, text, truncated, known: knownIn(state, text) };
  }
  const report = readReport(state.store.root, state.config, group, name);
  if (report.status !== 200) return null;
  const { status, ...body } = report;
  return { ...body, known: knownIn(state, body.text) };
}

/** A hand-off's first sentence that says something: no heading, table or status line */
function firstSentence(file) {
  let text = "";
  try { text = fs.readFileSync(file, "utf8").slice(0, 4096); } catch { return ""; }
  const line = text.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/).map((one) => one.replace(/^\s*(?:[-*>]\s+)?/, "").replace(/`|\*\*/g, "").trim())
    .find((one) => one && !/^(#|\||status\b)/i.test(one)) || "";
  return clip(/^.*?[.!?](?=\s|$)/.exec(line)?.[0] ?? line, 120);
}
const dayMonth = (at) => { const date = new Date(at); return Number.isFinite(date.getTime()) ? `${String(date.getDate()).padStart(2, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}` : ""; };

/** The spec's row: the story's spec fact names it; a finished story without one, its own text */
function specRow(state, item, facts, spec) {
  const folder = path.join(state.store.root, "docs", "specs");
  const name = spec || (item.stage === "done" && [...JSON.stringify(item).matchAll(/specs\/([\w.-]+\.md)/g)].map((one) => one[1]).find((one) => fs.existsSync(path.join(folder, one))));
  if (!name) return [];
  const agreed = facts.filter((fact) => fact.kind === "spec-agreed").map((fact) => fact.ts).sort().at(-1);
  const branch = branchOf(item), found = onBranch(state.store.root, branch, name);
  let at = found && String(gitOut(state.store.root, ["log", "-1", "--format=%cI", found.ref, "--", `docs/specs/${name}`]) ?? "").trim();
  if (!at) try { at = fs.statSync(path.join(folder, name)).mtime.toISOString(); } catch { at = undefined; }
  const repo = branch && !found && !at ? githubRepo(state.store.root, { fresh: true }) : null;
  return [{ kind: "spec", title: "Spec", dir: "spec", name, state: agreed ? `agreed ${dayMonth(agreed)}` : "", ...(at ? { at } : {}),
    ...(repo ? { url: `https://github.com/${repo}/blob/${encodeURI(branch)}/docs/specs/${encodeURIComponent(name)}` } : {}) }];
}

/** The window's Documents tab: the spec, then the reviews, then the hand-offs, newest first */
function storyDocuments(state, item, facts, spec) {
  const root = state.store.root, source = reportSources(root, state.config).find((one) => one.id === "handoff");
  const files = filesOf(root, source).map((file) => ({ ...file, role: roleOf(file.name) })).filter((file) => file.role?.id === item.id && file.role.role !== "pr-body"); // a pull request's text is no document of its own
  const rows = files.map(({ name, at, role: { role, part } }) => {
    const review = role.endsWith("reviewer");
    const verdict = review && facts.filter((fact) => fact.kind === "verdict" && String(fact.data?.role).split("/")[0] === role).sort((a, b) => String(a.ts).localeCompare(String(b.ts))).at(-1)?.data.verdict;
    const title = review ? WHOSE[role] || `${role.replace(/-reviewer$/, "")} review` : `${HANDS[role] || role} hand-off`;
    return { kind: review ? "review" : "handoff", title: part ? `${title}, ${part}` : title, dir: "handoff", name, at,
      state: review ? { APPROVED: "approved", CHANGES: "changes asked" }[verdict] || "" : firstSentence(path.join(folderOf(root, source), name)) };
  });
  return [...specRow(state, item, facts, spec), ...rows.filter((row) => row.kind === "review"), ...rows.filter((row) => row.kind === "handoff")];
}

/** The text of the story's spec, from its branch, else this checkout; unreadable: "" */
function specText(state, item, name) {
  const found = onBranch(state.store.root, branchOf(item), name);
  return found ? found.bytes.toString("utf8") : readReport(state.store.root, state.config, "spec", name).text || "";
}

module.exports = { listDocuments, readDocument, storyDocuments, specText };
