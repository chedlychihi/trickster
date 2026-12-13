// Counts the git starts of THIS process (#914, docs/specs/fast-tests.md value 4): wraps child_process, so require it
// before any module that destructures execFileSync. `counted(fn)` runs fn and returns { value, starts } with the
// argument list of every git start made inside it; `refuse(match)` makes a git call whose arguments match fail like a
// git that does not know the option (the only way to test "a git too old" without another git).
const cp = require("node:child_process");

let log = null;
let refusing = null;
let inside = false;
const isGit = (file) => /(^|[\\/])git(\.exe)?$/i.test(String(file));

for (const name of ["execFileSync", "execFile", "spawn", "spawnSync"]) {
  const real = cp[name];
  const wrapped = function (file, args) {
    if (isGit(file) && !inside) {
      const list = Array.isArray(args) ? args.map(String) : [];
      if (log) log.push(list);
      if (refusing && refusing(list)) throw new Error(`fatal: refused by the test (${list.join(" ")})`);
    }
    const was = inside;
    inside = true;
    try { return real.apply(this, arguments); } finally { inside = was; }
  };
  Object.defineProperties(wrapped, Object.getOwnPropertyDescriptors(real));
  cp[name] = wrapped;
}

/** { value, starts }: the git argument lists started while fn ran (a throw is rethrown, the starts kept in `error.starts`) */
function counted(fn) {
  log = [];
  try { return { value: fn(), starts: log }; } catch (error) { error.starts = log; throw error; } finally { log = null; }
}
/** every git start whose arguments match(args) fails until the returned function is called */
function refuse(match) {
  refusing = match;
  return () => { refusing = null; };
}
/** the first git word of a start, past `-c k=v` and `-C dir` */
const verb = (args) => { const a = [...args]; while (a[0] === "-c" || a[0] === "-C") a.splice(0, 2); return a[0]; };

module.exports = { counted, refuse, verb };
