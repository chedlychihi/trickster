// #292 (docs/rules/dashboard-look.md "Edit", mock shot 3): the Edit dialog's hints stand with their labels. Pure, no server.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const { ROOT } = require("../helpers/project");

const { editDialog } = require(path.join(ROOT, "scripts", "dashboard", "edit-dialog.js"));
// a store with nothing on disk: no card and no fact fixes the kind
const missing = path.join(os.tmpdir(), "no edit dialog store é", "none");
const state = { store: { dir: missing, factsFile: missing, clone: () => "c" }, list: { items: [] }, config: {} };

test("each field's label carries its hint; the other fields carry none", { timeout: 30000 }, () => {
  const html = editDialog({ id: 7, title: "T", kind: "fix" }, state);
  const labels = html.match(/<label\b[\s\S]*?<\/label>/g);

  const hints = Object.fromEntries(labels.map((label) => [/\sname="([^"]+)"/.exec(label)[1], /<small data-hint>([^<]*)<\/small>/.exec(label)?.[1] ?? ""]));

  assert.deepEqual(hints, { title: "one line", details: "what and why", doneWhen: "one line each", needs: "who",
    kind: "", size: "", milestone: "", parent: "", pr: "", branch: "" });
});
