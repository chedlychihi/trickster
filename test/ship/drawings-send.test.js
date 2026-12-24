// Journey drawings-shared, the send itself (docs/specs/pictures-apart.md, Spec value 6; story #1252): what one clone's sends
// may never lose or show too early. A real local origin; gh is the fake node script.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { gitIn, templateSet } = require("../helpers/project");
const { scene } = require("../helpers/drawings-scene");
const Shelf = require("../../scripts/lib/shelf");
const Send = require("../../scripts/ship/drawings");
const { png, entries, shelf, refOf } = require("../helpers/drawings");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

// the merge's removal side without the yes (part C): the older shelf is the state another clone would still hold
test("a removed entry goes from the server, and an older shelf with the older seen version does not bring it back", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  const saved = p.keep(p.wt, "menu", [["kept.png", png("kept")], ["look.png", png("look")]]);
  p.spec("menu", 1, [saved["kept.png"]]);
  p.shipped();
  const ref = refOf(p.wt, "menu"), seen = ref.replace("/drawings/", "/drawings-seen/");
  const older = gitIn(p.wt, "rev-parse", ref).trim();
  Shelf.write(p.wt, ref, Shelf.entries(p.wt, ref).filter((one) => one.file !== "look.png"));
  p.spec("menu", 1, [saved["kept.png"]], { note: "the look goes é" });
  p.shipped();
  assert.deepEqual(p.sent("menu"), entries(saved["kept.png"]));
  p.git("update-ref", ref, older);
  p.git("update-ref", seen, older);
  const own = p.keep(p.wt, "menu", [["own.png", png("own")]])["own.png"];
  p.spec("menu", 1, [saved["kept.png"]], { note: "an older clone ships é" });
  p.shipped();
  assert.deepEqual(p.sent("menu"), entries(saved["kept.png"], own));
  assert.deepEqual(shelf(p.wt, "menu"), entries(saved["kept.png"], own));
});

/** ship's send, in this process → the lines it printed */
const sendFrom = (p) => { const lines = []; Send.shipDrawings(p.wt, "main", (line) => lines.push(line)); return lines.join("\n"); };
/** the server's shelf of menu replaced by exactly `list`, as another clone's send would leave it */
const serverHolds = (p, ref, list) => p.git("push", "-q", "-f", p.remote, `${Shelf.commitOf(p.wt, ref, list)}:${ref}`);

test("another send of this clone ending during the fetch never costs a teammate's picture", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  const first = p.keep(p.wt, "menu", [["a.png", png("a")]])["a.png"];
  p.spec("menu", 1, [first]);
  sendFrom(p);
  const ref = refOf(p.wt, "menu"), seen = ref.replace("/drawings/", "/drawings-seen/");
  const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: p.wt, input: png("c"), encoding: "utf8", windowsHide: true }).trim();
  const theirs = Shelf.commitOf(p.wt, ref, [...Shelf.entries(p.wt, ref), { entry: `${blob.slice(0, 7)}-c.png`, blob }]);
  p.git("push", "-q", "-f", p.remote, `${theirs}:${ref}`);
  const second = p.keep(p.wt, "menu", [["b.png", png("b")]])["b.png"];
  p.spec("menu", 1, [first, second]);
  // the fetch is the second upload-pack of a send: there the other send finishes, shelf and seen on the teammate's version
  const script = path.join(p.dir, "upload.sh").replace(/\\/g, "/"), wt = p.wt.replace(/\\/g, "/");
  fs.writeFileSync(script, `#!/bin/sh\necho x >> "${script}.calls"\nif [ "$(wc -l < "${script}.calls")" -eq 2 ]; then\n  env -u GIT_DIR git -C "${wt}" update-ref ${ref} ${theirs}\n  env -u GIT_DIR git -C "${wt}" update-ref ${seen} ${theirs}\nfi\nexec git-upload-pack "$@"\n`);
  p.git("config", "remote.origin.uploadpack", `sh "${script}"`);
  sendFrom(p);
  assert.ok(fs.readFileSync(`${script}.calls`, "utf8").length >= 4, "the other send ran during the fetch");
  assert.ok(p.sent("menu").includes(`${blob.slice(0, 7)}-c.png`), `the teammate's picture stays: ${p.sent("menu")}`);
});

test("a server shelf that moves between the listing and the fetch is never read as empty", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  p.push(); // the upkeep sends only shelves of specs that are on origin
  const saved = p.keep(p.wt, "menu", [["look.png", png("look")], ["old.png", png("old")]]), look = entries(saved["look.png"])[0];
  sendFrom(p);
  const ref = refOf(p.wt, "menu");
  // two newer versions that only the server has: the first is listed, the second is what the fetch gets
  const more = (word, held) => {
    const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: p.remote, input: png(word), encoding: "utf8", windowsHide: true }).trim();
    return [...held, { entry: `${blob.slice(0, 7)}-${word}.png`, blob }];
  };
  const first = more("c", Shelf.entries(p.remote, ref));
  const a = Shelf.commitOf(p.remote, ref, first), b = Shelf.commitOf(p.remote, ref, more("d", first));
  gitIn(p.remote, "update-ref", ref, a);
  // this clone removed one look and saved another since, so the upkeep has something to send
  Shelf.write(p.wt, ref, Shelf.entries(p.wt, ref).filter((one) => one.file !== "old.png"));
  p.keep(p.wt, "menu", [["rough.png", png("rough")]]);
  const script = path.join(p.dir, "upload.sh").replace(/\\/g, "/"), remote = p.remote.replace(/\\/g, "/");
  fs.writeFileSync(script, `#!/bin/sh\necho x >> "${script}.calls"\nif [ "$(wc -l < "${script}.calls")" -eq 2 ]; then GIT_DIR="${remote}" git update-ref ${ref} ${b}; fi\nexec git-upload-pack "$@"\n`);
  p.git("config", "remote.origin.uploadpack", `sh "${script}"`);
  Send.sendWaiting(p.wt);
  p.git("config", "--unset", "remote.origin.uploadpack");
  Send.sendWaiting(p.wt);
  assert.ok(shelf(p.wt, "menu").includes(look), "stays on this computer");
  assert.ok(p.sent("menu").includes(look), "and on the server");
});

test("a picture this branch's spec still names stays although another clone removed it", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  const saved = p.keep(p.wt, "menu", [["kept.png", png("kept")], ["named.png", png("named")]]);
  p.spec("menu", 1, Object.values(saved));
  sendFrom(p);
  const ref = refOf(p.wt, "menu");
  serverHolds(p, ref, Shelf.entries(p.wt, ref).filter((one) => one.file !== "named.png"));
  sendFrom(p);
  assert.deepEqual(p.sent("menu"), entries(...Object.values(saved)));
  assert.deepEqual(shelf(p.wt, "menu"), entries(...Object.values(saved)));
});

test("a waiting shelf sends only what its committed spec names; doctor names it only for those", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  const saved = p.keep(p.wt, "menu", [["kept.png", png("kept")], ["look.png", png("rough")]]);
  p.spec("menu", 1, [saved["kept.png"]]);
  p.push();
  Send.sendWaiting(p.wt);
  assert.deepEqual(p.sent("menu"), entries(saved["kept.png"]), "the rough look stays here");
  assert.deepEqual(shelf(p.wt, "menu"), entries(...Object.values(saved)), "and is not lost");
  assert.doesNotMatch(Send.notes(p.wt).join("\n"), /only on this computer/);
  assert.deepEqual(Send.sendWaiting(p.wt), [], "nothing left to try");
  p.spec("menu", 1, Object.values(saved));
  p.push();
  assert.match(Send.notes(p.wt).join("\n"), /drawings of 1 spec are only on this computer/);
  Send.sendWaiting(p.wt);
  assert.deepEqual(p.sent("menu"), entries(...Object.values(saved)));
});

test("a spec whose name git refuses as a ref stops no other shelf", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  const menu = p.keep(p.wt, "menu", [["menu.png", png("menu")]])["menu.png"];
  p.spec("menu", 1, [menu]);
  p.commit("docs/specs/a bad name.md", p.text(2, [menu]), "a spec with spaces");
  assert.match(sendFrom(p), /a bad name/);
  assert.deepEqual(p.sent("menu"), entries(menu));
});

test("ship opens the pull request before it sends the drawings", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  const menu = p.keep(p.wt, "menu", [["menu.png", png("menu")]])["menu.png"];
  p.spec("menu", 1, [menu]);
  const snap = path.join(p.dir, "gh at the send").replace(/\\/g, "/");
  const hook = path.join(p.main, ".git", "hooks", "pre-push");
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, `#!/bin/sh\ncase "$(cat)" in *refs/trickster/drawings/*) cp "${p.file.replace(/\\/g, "/")}.calls" "${snap}" ;; esac\nexit 0\n`, { mode: 0o755 });
  p.shipped();
  assert.match(fs.readFileSync(snap, "utf8"), /"pr","create"/);
});

test("a pre-push hook over the limit is ended with its whole tree, and the send says so", { timeout: 300000 }, (t) => {
  const p = scene(t, tpls);
  p.spec("menu", 1);
  const first = p.keep(p.wt, "menu", [["a.png", png("a")]])["a.png"];
  p.spec("menu", 1, [first]);
  const slash = (file) => file.replace(/\\/g, "/");
  const beat = path.join(p.dir, "beat é.txt"), script = path.join(p.dir, "beat é.js");
  // ends itself after 60 s, so a failing run leaves nothing behind
  fs.writeFileSync(script, `const fs = require("node:fs"); setInterval(() => fs.appendFileSync(${JSON.stringify(beat)}, "."), 100); setTimeout(() => process.exit(), 60000);\n`);
  const hook = path.join(p.main, ".git", "hooks", "pre-push");
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, `#!/bin/sh\ncase "$(cat)" in *refs/trickster/drawings/*) "${slash(process.execPath)}" "${slash(script)}" ;; esac\n`, { mode: 0o755 });
  const limit = Send.LIMITS.push;
  Send.LIMITS.push = 8000;
  try { assert.match(sendFrom(p), /only on this computer/); } finally { Send.LIMITS.push = limit; }
  const length = fs.statSync(beat).size;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
  assert.equal(fs.statSync(beat).size, length, "nothing of the hook still runs");
});
