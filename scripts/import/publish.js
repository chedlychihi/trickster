const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { writeJson, writeText, withLock } = require("../lib/artifacts");
const { writeState } = require("./state");

const ARTIFACTS = ["stories.json", "facts.jsonl", "clone.json", "handoffs", "worktrees.json", "prs.json", "agents-active.json"];
const json = (file) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;

function available(dir, queue, marker) {
  const previous = json(path.join(dir, "import.json"));
  if (previous) {
    if (previous.adapter === marker.adapter && previous.sourceHash === marker.sourceHash) return false;
    throw new Error("state already holds an import with another source hash; nothing replaced");
  }
  for (const name of ARTIFACTS) if (fs.existsSync(path.join(dir, name))) throw new Error(`existing ${name}; nothing replaced`);
  const held = json(queue);
  if (held && (!Array.isArray(held.items) || held.items.length)) throw new Error("existing ship queue; nothing replaced");
  return true;
}

function copyTree(from, to) {
  if (fs.lstatSync(from).isSymbolicLink()) throw new Error(`state contains a link: ${from}; nothing replaced`);
  if (!fs.statSync(from).isDirectory()) return fs.copyFileSync(from, to);
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) copyTree(path.join(from, name), path.join(to, name));
}

function publish(root, config, dir, queue, data, marker) {
  if (!available(dir, queue, marker)) return false;
  return withLock(dir, () => withLock(queue, () => {
    if (!available(dir, queue, marker)) return false;
    const stage = `${dir}.import-${randomUUID()}`;
    const backup = `${stage}.previous`;
    const oldQueue = fs.existsSync(queue) ? fs.readFileSync(queue, "utf8") : null;
    let moved = false;
    let queueWritten = false;
    try {
      if (fs.existsSync(dir)) copyTree(dir, stage);
      writeState(root, config, stage, data, marker);
      writeJson(queue, { items: data.shipQueue });
      queueWritten = true;
      if (fs.existsSync(dir)) { fs.renameSync(dir, backup); moved = true; }
      try { fs.renameSync(stage, dir); } catch (error) {
        if (moved) { fs.renameSync(backup, dir); moved = false; }
        throw error;
      }
    } catch (error) {
      if (queueWritten) {
        if (oldQueue === null) fs.rmSync(queue, { force: true }); else writeText(queue, oldQueue);
      }
      throw error;
    } finally {
      fs.rmSync(stage, { recursive: true, force: true });
    }
    if (moved) fs.rmSync(backup, { recursive: true, force: true });
    return true;
  }));
}

module.exports = { publish, available };
