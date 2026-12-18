// Format 8 state transaction. Every part backs up its input before writing (stories.json.before-<part>.bak). A failed or interrupted run restores
// the original state under the same story lock; update advances format.json only after this function succeeds.
const fs = require("node:fs");
const path = require("node:path");
const { writeJson, writeText, withLock } = require("../lib/artifacts");
const { refOf, cloneIdOf } = require("./clone");

function migrateWorkflow(dir) {
  const file = path.join(dir, "stories.json");
  return withLock(file, () => {
    if (!fs.existsSync(file)) return null;
    const journalFile = path.join(dir, "workflow-migration.json");
    let journal = fs.existsSync(journalFile) ? JSON.parse(fs.readFileSync(journalFile, "utf8")) : null;
    if (journal?.done) return null;
    const restore = () => {
      for (const [name, text] of Object.entries(journal.files)) {
        const target = path.join(dir, name);
        if (text === null) fs.rmSync(target, { force: true }); else writeText(target, text);
      }
    };
    if (journal) restore();
    const names = ["stories.json", "facts.jsonl", "view.json", "stage-log.jsonl"];
    journal = { files: Object.fromEntries(names.map((name) => {
      const target = path.join(dir, name);
      return [name, fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null];
    })) };
    writeJson(journalFile, journal);
    const now = Date.now(), at = new Date(now).toISOString(), clone = cloneIdOf(dir);
    const ctx = { dir, now, at, facts: [], printed: [], fact(id, data) {
      this.facts.push({ story: refOf(id, clone), kind: "workflow-migrated", by: "migration", ts: at, data });
    }, added(item) {
      const data = Object.fromEntries(["title", "details", "kind", "stage", "level", "doneWhen", "parent", "from", "expiresAt", "link", "resolution"].filter((key) => item[key] !== undefined).map((key) => [key, item[key]]));
      this.facts.push({ story: refOf(item.id, clone), kind: "added", by: "migration", ts: at, data });
    } };
    let list;
    try {
      list = JSON.parse(journal.files["stories.json"]);
      if (!Array.isArray(list?.items)) { fs.rmSync(journalFile, { force: true }); return null; }
      const parts = [["parts", require("./migrate-parts").migrateParts], ["steps", require("./migrate-task-steps").migrateTaskSteps],
        ["findings", require("./migrate-task-steps").migrateFindings], ["state", require("./migrate-stage").migrateStage]];
      for (const [name, apply] of parts) {
        fs.copyFileSync(file, `${file}.before-${name}.bak`);
        list = apply(list, ctx);
        writeJson(file, list);
      }
      const Stage = require("./migrate-stage");
      Stage.writeStageLog(ctx);
      Stage.writeFirstView(list, ctx);
      const factsFile = path.join(dir, "facts.jsonl");
      const previous = journal.files["facts.jsonl"] || "";
      writeText(factsFile, previous + (previous && !previous.endsWith("\n") ? "\n" : "") + ctx.facts.map((fact) => `${JSON.stringify(fact)}\n`).join(""));
      writeJson(journalFile, { done: true, at });
      require("./copies").baseline(dir);
    } catch (error) {
      restore();
      require("./copies").baseline(dir);
      fs.rmSync(journalFile, { force: true });
      throw error;
    }
    for (const line of ctx.printed) console.log(line);
    return null;
  });
}

module.exports = { migrateWorkflow };
