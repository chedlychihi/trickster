// A small run of the own-temp module (#920): `node own-temp-run.js <root> <main> <mode> [out file]`; the root goes in by useRoot (in-process).
// Prints one JSON line {pid, dir, owned, why, tmp (os.tmpdir() after begin), startTemp (TEMP when the process started)} and then, by mode:
//   wait    stays alive until stdin closes (with an out file: the line goes there, no stdin watch, ends itself after 5 minutes)
//   end     returns; throw: throws after the line; nested: runs an inner `end` with the inherited environment, then prints {inner, stillThere}
//   detach  starts a `wait` child with backgroundEnv(process.env), detached, prints {kid} (its line) and returns, the child outliving it
const fs = require("node:fs");
const os = require("node:os");
const { spawn, spawnSync } = require("node:child_process");

const [root, main, mode, out] = process.argv.slice(2);
const own = require("../../scripts/lib/own-temp");
own.useRoot(root);
const startTemp = process.env.TEMP;
const run = own.begin({ main });
const info = () => ({ pid: process.pid, dir: run.dir, owned: run.owned, why: run.why || null, tmp: os.tmpdir(), startTemp });
const say = (more = {}) => process.stdout.write(`${JSON.stringify({ ...info(), ...more })}\n`);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

if (mode === "wait") {
  if (out) { fs.writeFileSync(out, `${JSON.stringify(info())}\n`); setTimeout(() => process.exit(0), 300000); }
  else { say(); process.stdin.resume(); process.stdin.on("close", () => process.exit(0)); }
  setInterval(() => {}, 1e6);
} else if (mode === "end") say();
else if (mode === "throw") { say(); throw new Error("boom"); }
else if (mode === "nested") {
  say();
  const inner = spawnSync(process.execPath, [__filename, root, main, "end"], { encoding: "utf8", windowsHide: true, timeout: 60000 });
  say({ inner: JSON.parse(inner.stdout.split("\n")[0]), stillThere: fs.existsSync(run.dir) });
} else if (mode === "detach") {
  const file = `${root}.kid.json`;
  const kid = spawn(process.execPath, [__filename, root, main, "wait", file], { env: require("../../scripts/lib/background").backgroundEnv(process.env), detached: true, stdio: "ignore", windowsHide: true });
  kid.unref();
  for (let n = 0; n < 1200 && !(fs.existsSync(file) && fs.readFileSync(file, "utf8").endsWith("\n")); n += 1) sleep(50);
  say({ kid: JSON.parse(fs.readFileSync(file, "utf8")) });
}
