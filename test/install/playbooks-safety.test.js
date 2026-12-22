// Playbook creation (#647): preflight every destination, resume after an interruption and preserve a competing write.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const config = { playbook: { team: "notes é/team.md", owner: "notes é/owner.md" } };
const helper = () => require("../../scripts/lib/playbooks").playbooks;
function folder(t) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "playbooks é ü "))); // the helper writes under the real path
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return root;
}

test("an interruption after the first playbook leaves it intact; the next run creates the other", (t) => {
  const root = folder(t);
  const playbooks = helper();
  const write = fs.writeFileSync;
  const stop = t.mock.method(fs, "writeFileSync", (file, ...args) => {
    if (file === path.join(root, config.playbook.owner)) throw new Error("interrupted before the second file");
    return write(file, ...args);
  });
  assert.throws(() => playbooks(root, config, { create: true }), /interrupted/);
  stop.mock.restore();
  const first = fs.readFileSync(path.join(root, config.playbook.team));
  assert.equal(fs.existsSync(path.join(root, config.playbook.owner)), false);
  playbooks(root, config, { create: true });
  assert.deepEqual(fs.readFileSync(path.join(root, config.playbook.team)), first);
  assert.match(fs.readFileSync(path.join(root, config.playbook.owner), "utf8"), /^# Owner playbook/m);
});

test("a competing writer between the check and create keeps its bytes", (t) => {
  const root = folder(t);
  const playbooks = helper();
  const write = fs.writeFileSync;
  const target = path.join(root, config.playbook.team);
  const edited = Buffer.from("\uFEFF# Already ours\r\ncafé");
  let raced = false;
  t.mock.method(fs, "writeFileSync", (file, ...args) => {
    if (file === target && !raced) { raced = true; write(file, edited); }
    return write(file, ...args);
  });
  playbooks(root, config, { create: true });
  assert.equal(raced, true);
  assert.deepEqual(fs.readFileSync(target), edited);
  assert.equal(fs.existsSync(path.join(root, config.playbook.owner)), true);
});

test("missing playbooks are read from disk every time without creating folders", (t) => {
  const root = folder(t);
  const playbooks = helper();
  assert.deepEqual(playbooks(root, config).map((one) => one.file), Object.values(config.playbook));
  assert.deepEqual(fs.readdirSync(root), []);
  playbooks(root, config, { create: true });
  assert.deepEqual(playbooks(root, config), []);
  fs.unlinkSync(path.join(root, config.playbook.team));
  assert.deepEqual(playbooks(root, config).map((one) => one.file), [config.playbook.team]);
});

test("an absolute configured destination is refused before any folder or file is created", (t) => {
  const root = folder(t);
  const bad = path.join(folder(t), "owner.md");
  assert.throws(() => helper()(root, { playbook: { ...config.playbook, owner: bad } }, { create: true }), (error) => error.message.includes(JSON.stringify(bad)));
  assert.deepEqual(fs.readdirSync(root), []);
  assert.equal(fs.existsSync(bad), false);
});

test("a junction to a folder inside the project is still refused before creating the team file", (t) => {
  const root = folder(t);
  fs.mkdirSync(path.join(root, "actual"));
  fs.symlinkSync(path.join(root, "actual"), path.join(root, "linked"), "junction");
  const bad = "linked/owner.md";
  assert.throws(() => helper()(root, { playbook: { ...config.playbook, owner: bad } }, { create: true }), (error) => error.message.includes(bad));
  assert.deepEqual(fs.readdirSync(path.join(root, "actual")), []);
  assert.equal(fs.existsSync(path.join(root, config.playbook.team)), false);
});

test("a file used as a parent is refused before creating the other playbook", (t) => {
  const root = folder(t);
  fs.writeFileSync(path.join(root, "blocked.md"), "keep this file");
  assert.throws(() => helper()(root, { playbook: { ...config.playbook, owner: "blocked.md/owner.md" } }, { create: true }), /blocked.md\/owner.md/);
  assert.equal(fs.existsSync(path.join(root, config.playbook.team)), false);
});

for (const [name, bad] of [["a newline", "x.md\n\ninjected line"], ["a C1 control", "x\u0085.md"], ["U+2028", "x\u2028y.md"], ["U+2029", "x\u2029y.md"]]) {
  test(`a path with ${name} is refused, quoted on one line, and nothing is written`, (t) => {
    const root = folder(t);
    assert.throws(() => helper()(root, { playbook: { ...config.playbook, owner: bad } }, { create: true }),
      (error) => /Playbook path refused: "x/.test(error.message) && !/[\p{Cc}\u2028\u2029]/u.test(error.message));
    assert.deepEqual(fs.readdirSync(root), []);
  });
}

for (const bad of [".git/hooks/pre-push", "docs/.GiT/owner.md", ".git"]) {
  test(`the git path ${bad} is refused and nothing is written`, (t) => {
    const root = folder(t);
    assert.throws(() => helper()(root, { playbook: { ...config.playbook, owner: bad } }, { create: true }), /Playbook path refused/);
    assert.deepEqual(fs.readdirSync(root), []);
  });
}
