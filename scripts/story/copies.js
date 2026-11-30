// Copies of the story list (docs/specs/switch-part-b.md Spec values 1): inside the store's lock, before a write that
// changes stories.json, the current file is copied byte for byte to <state>/backups/list/<time>.json with a manifest
// line (time, story count, facts count, sha256); the last 50 kept, plus one daily copy (daily/<local day>.json, the
// last 14 kept). `story restore` lists them and puts one back after checking it; facts.jsonl is never replaced.
// Tests: test/story-list-safety.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const KEEP = 50;
const KEEP_DAILY = 14;
const MANIFEST = "manifest.jsonl";

const dirOf = (stateDir) => path.join(stateDir, "backups", "list");
const sha = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
const jsonIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".json")).sort() : []);
const pad = (n) => String(n).padStart(2, "0");
const localDay = (at) => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nameAt = (at) => `${new Date(at).toISOString().replace(/[:.]/g, "-")}.json`;

/** The newest files past `keep` removed (a removal that fails is left for the next copy) */
function prune(dir, keep) {
  for (const name of jsonIn(dir).slice(0, -keep)) { try { fs.rmSync(path.join(dir, name), { force: true }); } catch { /* next time */ } }
}

/** The current list copied when `text` (the list about to be written) differs from it; the caller holds the lock */
function takeCopy(stateDir, file, text, { now = Date.now(), factsFile } = {}) {
  let current;
  try { current = fs.readFileSync(file); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
  if (current.equals(Buffer.from(text))) return null;
  const dir = dirOf(stateDir);
  fs.mkdirSync(path.join(dir, "daily"), { recursive: true });
  // two writers in the same millisecond: the later takes the next free name, so none writes over another
  let at = now;
  while (fs.existsSync(path.join(dir, nameAt(at)))) at += 1;
  const name = nameAt(at);
  fs.writeFileSync(path.join(dir, name), current);
  let stories = null;
  try { stories = JSON.parse(current.toString("utf8")).items?.length ?? null; } catch { /* a broken list is still copied */ }
  let facts = 0;
  try { facts = fs.readFileSync(factsFile, "utf8").split("\n").filter((line) => line.trim()).length; } catch { /* no facts yet */ }
  fs.appendFileSync(path.join(dir, MANIFEST), `${JSON.stringify({ at: new Date(now).toISOString(), file: name, stories, facts, sha256: sha(current) })}\n`);
  const daily = path.join(dir, "daily", `${localDay(now)}.json`);
  if (!fs.existsSync(daily)) fs.writeFileSync(daily, current);
  prune(dir, KEEP);
  prune(path.join(dir, "daily"), KEEP_DAILY);
  return name;
}

/** The manifest line of a copy, or null */
function manifestOf(stateDir, name) {
  let lines = [];
  try { lines = fs.readFileSync(path.join(dirOf(stateDir), MANIFEST), "utf8").split("\n"); } catch { return null; }
  for (const line of lines.reverse()) {
    try { const entry = JSON.parse(line); if (entry?.file === name) return entry; } catch { /* a torn line */ }
  }
  return null;
}

/** The copies, oldest first, each with its manifest line */
const listCopies = (stateDir) => jsonIn(dirOf(stateDir)).map((name) => ({ name, entry: manifestOf(stateDir, name) }));

/** A copy checked (a plain name, it parses, its format this version reads, its sha256 the manifest's) → { list } or a refusal */
function checkCopy(stateDir, name, format) {
  if (!/^[\w.-]+\.json$/.test(String(name || "")) || name.startsWith(".")) return { status: 400, error: `A copy is one of the names story restore lists, not "${name ?? ""}"` };
  const file = path.join(dirOf(stateDir), name);
  if (!fs.existsSync(file)) return { status: 404, error: `No copy ${name}: story restore lists them` };
  const bytes = fs.readFileSync(file);
  const entry = manifestOf(stateDir, name);
  if (!entry || entry.sha256 !== sha(bytes)) return { status: 409, error: `Copy ${name} does not match its manifest line (changed or broken): not restored` };
  let list;
  try { list = JSON.parse(bytes.toString("utf8").replace(/^﻿/, "")); } catch (error) { return { status: 409, error: `Copy ${name} does not parse (${error.message}): not restored` }; }
  if (!list || !Array.isArray(list.items)) return { status: 409, error: `Copy ${name} is not a story list: not restored` };
  if ((list.version ?? format) > format) return { status: 409, error: `Copy ${name} was written by a newer trickster (format ${list.version}): not restored` };
  return { list };
}

module.exports = { KEEP, KEEP_DAILY, dirOf, takeCopy, listCopies, checkCopy };
