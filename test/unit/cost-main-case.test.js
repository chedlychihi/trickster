// #1389: Claude Code names a project folder as the drive letter was typed; a lower-case one is measured too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { projectTemplate, minimalConfig } = require("../helpers/project");
const C = require("../helpers/cost");

const template = projectTemplate({ config: minimalConfig({ branches: { base: "main" } }) });
test.after(() => { try { template.check(); } finally { template.dispose(); } });
const windows = { timeout: 120000, skip: process.platform !== "win32" && "only Windows has drive letters" };

test("measures the records of a folder named with a lower-case drive letter", windows, (t) => {
  const p = template.copy(t), home = C.claudeHome(t), state = C.stories(p.main), record = C.session(home, p.main);
  record.user(1); record.answer(2, "a", { output: 101 }, "trickster story show 1");
  const folder = path.dirname(record.file), name = path.basename(folder);
  fs.renameSync(folder, path.join(path.dirname(folder), name[0].toLowerCase() + name.slice(1)));

  C.runs(p.main);

  assert.equal(C.mainSum(state, 1), 101);
});
