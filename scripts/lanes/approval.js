// Per-clone command approvals in `<dir>/approvals.json`, dir = the clone's trust folder (main-checkout.js trustDir).
// The owner approves a lane with `trickster approve <lane>` (approve-cli.js), which setup's `ask` permission rule puts
// behind Claude Code's own prompt; a check only reads approvals and never asks (#42).
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");

// Control characters (C0, DEL, C1) and invisible or direction-changing marks can hide text in the prompt.
const HIDING = /[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/;
const passNames = (pass) => [...new Set(pass)].sort();

/** The approval covers the command and the env.pass names it gets (a PR adding a secret name asks again). */
function commandHash(command, pass = []) {
  const hash = createHash("sha256").update(command);
  if (pass.length) hash.update(`\0env.pass=${passNames(pass).join(",")}`);
  return hash.digest("hex");
}

// Checking approval must never create state or move a corrupt file.
function isApproved(dir, command, pass = []) {
  if (HIDING.test(command)) return false;
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(dir, "approvals.json"), "utf8").replace(/^﻿/, ""));
    return saved?.[commandHash(command, pass)] === true;
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return false;
    throw error;
  }
}

/** Records the approval of this exact command (with these env.pass names); throws on a command that can hide text */
function record(dir, command, pass = []) {
  if (HIDING.test(command)) throw new Error(`refused command ${JSON.stringify(command)}: it holds a control character or invisible mark that can hide text`);
  const file = path.join(dir, "approvals.json");
  fs.mkdirSync(dir, { recursive: true });
  withLock(file, () => writeJson(file, { ...readJson(file, {}), [commandHash(command, pass)]: true }));
}

/** true when approved; otherwise names the command and how the owner approves it (never asks) */
async function approve(dir, command, { pass = [], lane, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  if (isApproved(dir, command, pass)) return true;
  const names = passNames(pass);
  const how = lane ? `trickster approve ${lane}` : "trickster approve <lane>";
  err(`trickster: unapproved command ${JSON.stringify(command)}${names.length ? ` with env.pass ${JSON.stringify(names)}` : ""}; the owner approves it in this clone: ${how} (Claude Code asks them first).`);
  return false;
}

module.exports = { commandHash, isApproved, record, approve };
