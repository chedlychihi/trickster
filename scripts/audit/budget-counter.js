// The budget counter (#661 value 2): `node --require` this file, with TRICKSTER_BUDGET_LOG (a
// file) and TRICKSTER_BUDGET_ROOT (the sample project) set, and every node program started below it (NODE_OPTIONS
// carries it down) appends to the log: "start" for each program it starts, "read <path>" for each file it reads inside
// the root, "modules <n>" when it ends. It lives here, not in test/helpers, since `node scripts/audit/budgets.js` uses it
// too. Tests: test/unit/budgets.test.js.
const fs = require("node:fs");
const cp = require("node:child_process");
const path = require("node:path");

const LOG = process.env.TRICKSTER_BUDGET_LOG;
const norm = (file) => path.resolve(String(file)).replace(/\\/g, "/").toLowerCase();
const ROOT = process.env.TRICKSTER_BUDGET_ROOT ? `${norm(process.env.TRICKSTER_BUDGET_ROOT)}/` : null;

if (LOG && ROOT) {
  const append = fs.appendFileSync; // kept before the wrapping below: the counter never counts itself
  const note = (line) => append(LOG, `${line}\n`);
  let inside = false;
  for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) {
    const real = cp[name];
    const wrapped = function (file) {
      if (!inside) note(`start ${path.basename(name === "exec" || name === "execSync" ? String(file).split(" ")[0] : String(file))}`); // a path may hold a space
      const was = inside;
      inside = true; // execFileSync starts through spawnSync: one start, not two
      try { return real.apply(this, arguments); } finally { inside = was; }
    };
    Object.defineProperties(wrapped, Object.getOwnPropertyDescriptors(real));
    cp[name] = wrapped;
  }
  for (const name of ["readFileSync", "readFile", "openSync", "open", "createReadStream"]) {
    const real = fs[name];
    const wrapped = function (file) {
      if (typeof file === "string" || Buffer.isBuffer(file)) { // a URL or a file descriptor is not counted
        const full = norm(file);
        if (full.startsWith(ROOT) && !full.startsWith(`${ROOT}.trickster/pkg/`)) note(`read ${full}`); // the copy's hash is not the command's reading
      }
      return real.apply(this, arguments);
    };
    Object.defineProperties(wrapped, Object.getOwnPropertyDescriptors(real));
    fs[name] = wrapped;
  }
  process.on("exit", () => { note(`modules ${Object.keys(require.cache).length}`); process.stderr.write(''); fs.appendFileSync(process.env.TRICKSTER_BUDGET_LOG + '.list', Object.keys(require.cache).join('\n') + '\n==\n'); });
}
