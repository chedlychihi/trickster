// Per-clone command approvals in `<dir>/approvals.json`, dir = the clone's trust folder (main-checkout.js trustDir).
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
    const saved = JSON.parse(fs.readFileSync(path.join(dir, "approvals.json"), "utf8").replace(/^\uFEFF/, ""));
    return saved?.[commandHash(command, pass)] === true;
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return false;
    throw error;
  }
}

function askTerminal(question) {
  return new Promise((resolve) => {
    const prompt = require("node:readline").createInterface({ input: process.stdin, output: process.stdout });
    let answered = false;
    prompt.on("close", () => { if (!answered) resolve(""); });
    prompt.question(question, (answer) => { answered = true; prompt.close(); resolve(answer); });
  });
}

async function approve(dir, command, {
  pass = [], isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY), ask = askTerminal,
  err = (line) => process.stderr.write(`${line}\n`),
} = {}) {
  if (HIDING.test(command)) {
    err(`trickster: refused command ${JSON.stringify(command)}: it holds a control character or invisible mark that can hide text.`);
    return false;
  }
  if (isApproved(dir, command, pass)) return true;
  const names = passNames(pass);
  const shown = `${JSON.stringify(command)}${names.length ? `\nwith env.pass ${JSON.stringify(names)}` : ""}`;
  if (!isTTY) {
    err(`trickster: unapproved command ${shown}; approve it in your own interactive terminal (never an agent, a pipe or a flag).`);
    return false;
  }
  const answer = await ask(`Run this exact command in this clone?\n${shown}\nType yes to approve: `);
  if (String(answer ?? "").trim() !== "yes") return false;
  const file = path.join(dir, "approvals.json");
  withLock(file, () => {
    const saved = readJson(file, {});
    writeJson(file, { ...saved, [commandHash(command, pass)]: true });
  });
  return true;
}

module.exports = { commandHash, isApproved, approve };
