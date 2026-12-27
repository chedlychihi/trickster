// `trickster audit [--json | --plan <file> | --stories | --check]` (#1212, docs/specs/take-over.md): reads how a project
// works today and proposes nothing itself. Only `--stories` and `--record` write. Tests: test/install/takeover.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("../install/repo-state");
const { survey, clean, read, parse, PLAN_FILE } = require("./survey");
const { remote, mainState, lastRun } = require("./remote");

const USAGE = "trickster audit [--json | --plan <file> | --stories | --check | --topics | --record <file>]";
const NEXT = "Nothing was changed. Next, in Claude Code: ";
const cell = (text) => String(text).replace(/\|/g, "\\|");

function table(found, skipped) {
  const rows = found.parts.map((part, at) => `| ${at + 1} | ${cell(part.label)} | ${cell(part.found)} |`);
  const files = [...new Set(found.secrets.map((hit) => hit.file))];
  const secrets = files.map((file) => `| ${cell(file)} | yours | ${cell(found.secrets.filter((hit) => hit.file === file).slice(0, 5).map((hit) => hit.where).join("; "))} |`);
  return ["| # | Part | Found |", "|---|---|---|", ...rows,
    ...(secrets.length ? ["", "Secrets: replace each key, then take it out. trickster changes and copies nothing from these files.", "| File | Do | Where |", "|---|---|---|", ...secrets] : []),
    ...(found.notes.length || skipped ? ["", ...found.notes, ...(skipped ? [skipped] : [])] : [])];
}

function main(args, { cwd = process.cwd(), env = process.env, out = console.log, err = console.error } = {}) {
  const [flag, file, ...rest] = args;
  const known = flag === undefined || (["--plan", "--record"].includes(flag) ? file !== undefined && !rest.length : ["--json", "--stories", "--check", "--topics"].includes(flag) && file === undefined);
  if (!known) { err(USAGE); return 1; }
  const run = git(cwd, ["rev-parse", "--show-toplevel"], env);
  if (run.status !== 0) { err("trickster audit: not in a git checkout"); return 1; }
  const top = path.resolve(run.stdout.trim());
  if (flag === "--topics" || flag === "--record") {
    const topics = require("./topics");
    try {
      if (flag === "--topics") out(topics.sizes(top).join("\n"));
      else topics.record(top, path.resolve(cwd, file));
      return 0;
    } catch (error) { err(`trickster audit: ${error.message}`); return 1; }
  }
  if (flag === "--stories") return require("./plan").stories(top, { env, out, err });
  if (flag === "--check") return require("./check").check(top, { env, out, err });
  const found = survey(top);
  if (found.stopped.length) {
    err(["trickster audit: stopped before the table: a secret in a file setup writes.", ...found.stopped,
      "Replace the key and take it out. A false hit in CLAUDE.md: mark its line `trickster: allow-secret`. Then again."].join("\n"));
    return 1;
  }
  const hub = remote(top, env);
  found.parts.push(...hub.parts);
  const state = mainState(top);
  const rows = parse(read(top, PLAN_FILE) ?? "{}").parts;
  const last = new Map((Array.isArray(rows) ? rows : []).map((row) => [row?.id, row?.do])); // a later run: the last decision beside each part
  for (const part of found.parts) {
    if (part.kind === "ci" && !hub.skipped) part.found += lastRun(top, part.file, state.main, env);
    if (flag !== "--plan" && last.has(part.id)) part.found += `, last decision: ${clean(last.get(part.id))}`;
  }
  if (flag === "--plan") return require("./plan").planCommand(top, path.resolve(cwd, file), { found, skipped: hub.skipped, state, env, out, err });
  if (flag === "--json") {
    out(JSON.stringify({ base: git(top, ["rev-parse", "HEAD"], env).stdout.trim(), main: state.main, warning: state.problem,
      parts: found.parts.map(({ id, sha, kind, label, found: what }) => ({ id, sha, kind, label, found: what })), secrets: found.secrets, unscanned: found.unscanned, skipped: hub.skipped, notes: found.notes }, null, 2));
    return 0;
  }
  out([`trickster audit: how this project works today (main branch ${clean(state.main)})`, ...(state.problem ? [`warning: ${state.problem}`] : []), "",
    ...table(found, hub.skipped), "", NEXT + (fs.existsSync(path.join(top, "trickster.config.json")) ? "type trickster audit" : "/trickster:setup")].join("\n"));
  return 0;
}

module.exports = { main };
