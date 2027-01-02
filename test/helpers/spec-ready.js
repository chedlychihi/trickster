// Shared fixture of the spec-ready tests (docs/features/reviews-and-building.md, story #857): a spec committed on a story's branch with
// a valid `## Critique` section and `Owner:` line (value 5; its values hash, value 14), the critic's stop through the
// agent-stop hook (the `critiqued` fact, value 3), and the five doors' calls. Old tests that start a test-writer or a builder
// or save a card call `readySpec` once per story, so the new gate lets them through.
// The hash is the SHA-256 of the body of "## Spec values" (the heading line left out), spaces and line breaks folded to
// one space and trimmed, first 8 characters: it gives 6bf64607 for docs/features/reviews-and-building.md's own Owner line.
const crypto = require("node:crypto");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./project");
const { v4Parts, v4Text, commitSpec, cardFile } = require("./probe-spec");

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const VALUES = "1. A value.\n2. A second value.";
const PARTS = "| Part | One concern | Build items |\n|---|---|---|\n| A | The change | 1 |"; // #987: a new spec has its sheet
const hash8 = (body) => crypto.createHash("sha256").update(String(body).replace(/\s+/g, " ").trim()).digest("hex").slice(0, 8);

/** The text of `## Critique`: header, one line per finding, the Owner line; `owner`: "agreed" | "unattended" | null (no line) */
function critiqueOf({ at, findings = ["a finding → Spec value 1"], count = findings.length, owner = "agreed", values = VALUES, hash = hash8(values), date = "12-12" }) {
  const line = { agreed: `Owner: agreed ${date}, values ${hash}`, unattended: `Owner: recommended answers, unattended ${date}, values ${hash}` }[owner] ?? null;
  return [`Critic: spec-reviewer ${date} at ${at}, ${count} findings`, ...findings.map((one) => `- ${one}`), ...(line ? [line] : [])].join("\n");
}

/** A valid spec v4 naming story `id`; critique: false leaves the section out (a draft); `at`: the sha9 of the critic's commit; `parts`: other sections' bodies (`Parts: null` drops the sheet) */
function specText(id, { critique = true, at = "0".repeat(9), values = VALUES, parts = {}, ...rest } = {}) {
  const sections = v4Parts({ "Spec values": values, ...parts });
  const sheet = parts.Parts === undefined ? PARTS : parts.Parts;
  if (sheet !== null) sections.splice(sections.findIndex(([name]) => name === "Spec values"), 0, ["Parts", sheet]);
  if (critique) sections.splice(sections.findIndex(([name]) => name === "Status"), 0, ["Critique", critiqueOf({ at, values, ...rest })]);
  return v4Text(id, { sections });
}

/** `text` with a valid `## Critique` (0 findings, the Owner line over its own Spec values) at the commit `at`, before its Status; a text that has one stays */
function withCritique(text, at) {
  if (/^## Critique\s*$/m.test(text)) return text;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const body = /^## Spec values[^\S\r\n]*\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1] ?? "";
  const section = `## Critique${eol}${eol}${critiqueOf({ at, findings: [], values: body }).split("\n").join(eol)}${eol}${eol}`;
  const status = text.search(/^## Status/m);
  return status < 0 ? `${text.replace(/\s*$/, eol + eol)}${section}` : text.slice(0, status) + section + text.slice(status);
}

/** A commit no branch of the project holds: its sha9 is no ancestor of any head */
const elsewhere = (p) => gitIn(p.main, "commit-tree", EMPTY_TREE, "-m", "elsewhere").trim().slice(0, 9);

/**
 * The spec of story `id` committed on its branch (made from main), with a critique section by default whose `at` is main's
 * head (an ancestor of the branch). → { branch, file, sha (the branch head), at }
 */
function readySpec(p, id, { branch = `feature/${id}-ready`, file = `ready-${id}.md`, at, text, ...rest } = {}) {
  at ??= gitIn(p.main, "rev-parse", "main").trim().slice(0, 9);
  const made = commitSpec(p, id, { branch, file, text: text ?? specText(id, { at, ...rest }), ready: false });
  return { ...made, sha: gitIn(p.main, "rev-parse", branch).trim(), at };
}

/** One hook event as Claude Code runs it, in the project's main checkout */
const hook = (p, input) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });

/** An agent's start with a brief naming story `id`, as the hook sees it; → { blocked, text } (exit 2 = blocked, its stderr the line) */
function start(p, role, id = 1, branch = `feature/${id}-ready`) {
  const done = hook(p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, description: "job", prompt: `Job card on story #${id}, branch ${branch}. Read it with: trickster story card show ${id}` } });
  return { blocked: done.status === 2, text: done.stderr, status: done.status };
}

/** An agent's stop whose report ends with `line` (default: a good critiqued line of `spec`); the start comes first, as in a run */
function stop(p, role, { id = 1, line, spec, branch = spec?.branch, commit = spec?.sha, file = spec?.file, findings = 1 } = {}) {
  start(p, role, id, branch);
  const last = line ?? `fact: critiqued branch=${branch} commit=${commit} spec=${file} findings=${findings}`;
  return hook(p, { hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-${id}`, last_assistant_message: `DONE: read the spec\nProcesses left: none\n${last}` });
}

/** The critic's stop with a good line for `spec` (a readySpec result) */
const critic = (p, spec, options = {}) => stop(p, "spec-reviewer", { spec, ...options });

/** The five doors but Codex, each → { blocked, text } for the story's `card` file (a story project p: run(...) is its story CLI) */
const doors = (p, card, id = 1) => ({
  "card save": () => { const done = p.run("card", "save", String(id), card); return { blocked: done.status !== 0, text: done.stderr }; },
  "card brief": () => { const done = p.run("card", "brief", String(id)); return { blocked: done.status !== 0, text: done.stderr }; },
  "test-writer start": () => start(p, "test-writer", id),
  "builder start": () => start(p, "builder", id),
});

/** A story project's facts of one kind */
const kinds = (p, kind) => p.facts().filter((one) => one.kind === kind);
/** Tests-written as a forced test setup (the test-writer's own record is not under test here) */
const written = (p, id = 1, branch = `feature/${id}-ready`) => p.run("fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch, commit: "abc1234", failing: 2 }));

/** The story CLI call that records story `id`'s first round; recommended answers follow it, by day too (#1491) */
const firstRoundLog = (id = 1) => ["log", String(id), "--kind", "decision", "--first-round", "--source", "their words é", "what they want é"];

module.exports = { firstRoundLog, hash8, critiqueOf, specText, withCritique, readySpec, elsewhere, hook, start, stop, critic, doors, kinds, written, cardFile, VALUES };
