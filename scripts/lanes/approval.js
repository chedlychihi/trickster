const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");

const commandHash = (command) => createHash("sha256").update(command).digest("hex");

// Checking approval must never create state or move a corrupt file.
function isApproved(state, command) {
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(state, "approvals.json"), "utf8").replace(/^\uFEFF/, ""));
    return saved?.[commandHash(command)] === true;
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

async function approve(state, command, {
  isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY), ask = askTerminal,
  err = (line) => process.stderr.write(`${line}\n`),
} = {}) {
  if (isApproved(state, command)) return true;
  if (!isTTY) {
    err(`trickster: unapproved command ${JSON.stringify(command)}; approve it in your own interactive terminal (never an agent, a pipe or a flag).`);
    return false;
  }
  const answer = await ask(`Run this exact command in this clone?\n${command}\nType yes to approve: `);
  if (String(answer ?? "").trim() !== "yes") return false;
  const file = path.join(state, "approvals.json");
  withLock(file, () => {
    const saved = readJson(file, {});
    writeJson(file, { ...saved, [commandHash(command)]: true });
  });
  return true;
}

module.exports = { commandHash, isApproved, approve };
