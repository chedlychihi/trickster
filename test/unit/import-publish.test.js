const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, put, snapshot } = require("../helpers/import");
const { loadConfig } = require("../../scripts/lib/config");
const artifacts = require("../../scripts/lib/artifacts");
const state = require("../../scripts/import/state");
const modulePath = require.resolve("../../scripts/import/publish");

function publisher(t) {
  delete require.cache[modulePath];
  t.after(() => { delete require.cache[modulePath]; });
  return require(modulePath).publish;
}

function prepared(t) {
  const p = fixture(t);
  put(path.join(p.state, "pkg/keep.json"), { original: true });
  fs.mkdirSync(path.dirname(p.queue), { recursive: true });
  fs.writeFileSync(p.queue, '{ "items": [] }\r\n');
  p.before = snapshot(p.state);
  p.oldQueue = fs.readFileSync(p.queue);
  p.marker = { adapter: "old-workflow", sourceHash: "same" };
  p.publish = () => publisher(t)(p.main, loadConfig(p.main), p.state, p.queue, p.data, p.marker);
  p.unchanged = () => {
    assert.deepEqual(snapshot(p.state), p.before);
    assert.deepEqual(fs.readFileSync(p.queue), p.oldQueue);
    assert.deepEqual(fs.readdirSync(p.main).filter((name) => name.startsWith(".trickster.import-")), []);
  };
  return p;
}

test("import publish: state is renamed before the queue is written", (t) => {
  const p = prepared(t);
  const write = artifacts.writeJson;
  let observed = false;
  t.mock.method(artifacts, "writeJson", (file, value) => {
    if (path.basename(file) === "ship-queue.json") {
      observed = true;
      assert.ok(fs.existsSync(path.join(p.state, "import.json")));
    }
    return write(file, value);
  });
  assert.equal(p.publish(), true);
  assert.equal(observed, true);
});

test("import publish: EPERM at the stage rename restores the old directory and queue bytes", (t) => {
  const p = prepared(t);
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (path.basename(from).startsWith(".trickster.import-") && !from.endsWith(".previous") && path.basename(to) === ".trickster") {
      throw Object.assign(new Error("injected stage rename"), { code: "EPERM" });
    }
    return rename(from, to);
  });
  assert.throws(p.publish, { code: "EPERM" });
  p.unchanged();
});

test("import publish: writeState throwing after touching the queue rolls back both artifacts", (t) => {
  const p = prepared(t);
  const write = state.writeState;
  t.mock.method(state, "writeState", (...args) => {
    write(...args);
    artifacts.writeJson(p.queue, { items: p.data.shipQueue });
    throw new Error("injected writeState failure after queue");
  });
  assert.throws(p.publish, /injected writeState/);
  p.unchanged();
});

test("import publish: queue writer throwing after its write restores the published state too", (t) => {
  const p = prepared(t);
  const write = artifacts.writeJson;
  t.mock.method(artifacts, "writeJson", (file, value) => {
    write(file, value);
    if (path.basename(file) === "ship-queue.json") throw new Error("injected queue failure");
  });
  assert.throws(p.publish, /injected queue/);
  p.unchanged();
});
