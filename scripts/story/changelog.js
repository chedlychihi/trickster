// `trickster changelog join [--version <heading text>]` (#668, docs/specs/changelog-fragments.md): moves the story
// fragments of the changelog folder into CHANGELOG.md and deletes them. Writes the working tree only: no commit, no push.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const NAME = /^(\d+|pr)-[a-z0-9-]{1,40}\.md$/;
const MAX_LINES = 40;
const git = (cwd, args) => execFileSync("git", ["-c", "core.quotepath=false", ...args], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });

/** Fragment names newest first: position in the first-parent log of the commit that added each; one commit: by name */
function ordered(root, folder, names) {
  const rank = new Map();
  let at = -1;
  for (const line of git(root, ["log", "--first-parent", "--diff-filter=A", "--name-only", "--format=@@%H", "--", folder]).split(/\r?\n/)) {
    if (line.startsWith("@@")) at += 1;
    else if (line && !rank.has(path.posix.basename(line))) rank.set(path.posix.basename(line), at);
  }
  return [...names].sort((a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity) || (a < b ? -1 : 1));
}

/** The text of one fragment (LF, no BOM, no trailing blank lines) or a refusal text */
function read(file, name) {
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(file)); } catch { return { error: `${name} is not UTF-8 text` }; }
  text = text.replace(/^﻿/, "").replace(/\r\n/g, "\n").replace(/(\n[ \t]*)+$/, "");
  if (text.split("\n").length > MAX_LINES) return { error: `${name} is over ${MAX_LINES} lines` };
  if (/^#{1,6}\s/m.test(text)) return { error: `${name} holds a # heading line` };
  return { text };
}

/** The exit code: 0 joined or nothing to join, 1 a refusal (named on err, nothing changed) */
function join(root, { version, config, out = console.log, err = console.error } = {}) {
  const refuse = (message) => { err(`changelog join: ${message}`); return 1; };
  const key = config?.changelog?.fragments;
  if (!key) return refuse("changelog.fragments is false: this project edits CHANGELOG.md directly");
  const folder = path.join(root, key);
  const file = path.join(root, "CHANGELOG.md");
  if (!fs.existsSync(file)) return refuse("no CHANGELOG.md");
  const dir = fs.existsSync(folder) ? fs.readdirSync(folder, { withFileTypes: true }) : [];
  const names = [];
  for (const entry of dir.filter((one) => one.name !== "README.md")) {
    if (entry.isSymbolicLink()) return refuse(`${entry.name} is a link`);
    if (!entry.isFile() || !NAME.test(entry.name)) return refuse(`${entry.name} is not a fragment name (<story id>-<slug>.md or pr-<slug>.md)`);
    names.push(entry.name);
  }
  if (!names.length) { out("No fragments to join"); return 0; }
  if (git(root, ["status", "--porcelain", "--", "CHANGELOG.md", key]).trim()) return refuse(`uncommitted changes in CHANGELOG.md or ${key}: commit them first`);
  const texts = [];
  for (const name of ordered(root, key, names)) {
    const one = read(path.join(folder, name), name);
    if (one.error) return refuse(one.error);
    texts.push(one.text);
  }
  let changelog = fs.readFileSync(file, "utf8");
  const eol = changelog.includes("\r\n") ? "\r\n" : "\n";
  const block = texts.join("\n\n").replace(/\n/g, eol);
  const first = /^## [^\r\n]*/m.exec(changelog);
  if (first && (!version || first[0].trimEnd() === `## ${version}`)) {
    const end = first.index + first[0].length;
    const rest = changelog.slice(end).replace(/^(\r?\n){1,2}/, "");
    changelog = changelog.slice(0, end) + eol + eol + block + (rest ? eol + eol + rest : eol);
  } else if (version) {
    const at = first ? first.index : changelog.length;
    const before = first ? changelog.slice(0, at) : changelog.replace(/\s+$/, "") + eol + eol;
    changelog = `${before}## ${version}${eol}${eol}${block}${eol}${first ? eol + changelog.slice(at) : ""}`;
  } else return refuse("CHANGELOG.md has no ## heading: pass --version <heading text>");
  fs.writeFileSync(file, changelog);
  for (const name of names) { fs.rmSync(path.join(folder, name)); out(`moved ${name}`); }
  out(`Joined ${names.length} fragment${names.length === 1 ? "" : "s"} into CHANGELOG.md`);
  return 0;
}

function main(args) {
  if (args[0] !== "join") { console.error("usage: trickster changelog join [--version <heading text>]"); return 1; }
  const at = args.indexOf("--version");
  if (at >= 0 && !args[at + 1]) { console.error("--version needs a heading text"); return 1; }
  const root = process.cwd();
  const { loadConfig, withDefaults } = require("../lib/config");
  return join(root, { version: at >= 0 ? args[at + 1] : undefined, config: loadConfig(root) || withDefaults({ version: 1, trickster: "dev", channel: "dev" }) });
}

module.exports = { join, main };
