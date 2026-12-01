// Import publish step: writes the shaped stories and state into the project atomically.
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

function cleanStages(dir) {
  const parent = path.dirname(dir);
  const stages = fs.readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(`${path.basename(dir)}.import-`))
    .map((entry) => path.join(parent, entry.name));
  // A crash between the two state renames leaves the previous destination beside its stage.
  for (const stage of stages.filter((file) => file.endsWith(".previous"))) {
    if (!fs.existsSync(dir)) fs.renameSync(stage, dir);
  }
  for (const stage of stages) fs.rmSync(stage, { recursive: true, force: true });
}

function publish(root, config, dir, queue, data, marker) {
  return withLock(dir, () => {
    cleanStages(dir);
    available(dir, queue, marker);
    return withLock(queue, () => {
      if (!available(dir, queue, marker)) {
        // State may have been published just before a crash prevented the final queue write (#30): a missing queue is
        // always rewritten; while import.json says queued: false, an empty one too. An import from before the mark (no
        // key) counts as queued, so a queue drained by shipping is never refilled (its entries would ship again).
        const file = path.join(dir, "import.json");
        const previous = json(file);
        if (!fs.existsSync(queue) || (previous.queued === false && !json(queue)?.items?.length)) writeJson(queue, { items: data.shipQueue });
        if (previous.queued !== true) writeJson(file, { ...previous, queued: true });
        return false;
      }
      const stage = `${dir}.import-${randomUUID()}`;
      const backup = `${stage}.previous`;
      const oldQueue = fs.existsSync(queue) ? fs.readFileSync(queue) : null;
      let moved = false;
      let published = false;
      try {
        if (fs.existsSync(dir)) copyTree(dir, stage);
        writeState(root, config, stage, data, marker);
        if (fs.existsSync(dir)) { fs.renameSync(dir, backup); moved = true; }
        fs.renameSync(stage, dir);
        published = true;
        writeJson(queue, { items: data.shipQueue });
        writeJson(path.join(dir, "import.json"), { ...marker, queued: true });
      } catch (error) {
        if (published) fs.rmSync(dir, { recursive: true, force: true });
        if (moved) fs.renameSync(backup, dir);
        // A writer can throw after changing the queue, so restore even if it never returned.
        if (oldQueue === null) fs.rmSync(queue, { force: true }); else writeText(queue, oldQueue);
        throw error;
      } finally {
        fs.rmSync(stage, { recursive: true, force: true });
      }
      if (moved) fs.rmSync(backup, { recursive: true, force: true });
      return true;
    });
  });
}

module.exports = { publish, available };
