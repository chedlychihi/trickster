// A --require preload for a folder that cannot be written (docs/specs/new-dashboard-data.md, #947 job B): every way to open or write a
// file of the checks folder that ends in .log fails with EACCES, in the check, its runner and its worker; the record (.json) is not touched.
const fs = require("node:fs");
const denied = (file) => typeof file === "string" && /[\\/]checks[\\/][^\\/]+\.log$/.test(file);
const refuse = (file) => Object.assign(new Error(`EACCES: permission denied, open '${file}'`), { code: "EACCES", syscall: "open", path: file });
for (const name of ["openSync", "writeFileSync", "appendFileSync", "createWriteStream"]) {
  const real = fs[name];
  fs[name] = function guarded(file, ...rest) { if (denied(String(file))) throw refuse(String(file)); return real.call(this, file, ...rest); };
}
for (const name of ["open", "writeFile", "appendFile"]) {
  const real = fs[name];
  fs[name] = function guarded(file, ...rest) { if (denied(String(file))) { const done = rest.at(-1); if (typeof done === "function") return process.nextTick(done, refuse(String(file))); throw refuse(String(file)); } return real.call(this, file, ...rest); };
  const promised = fs.promises[name];
  fs.promises[name] = function guarded(file, ...rest) { return denied(String(file)) ? Promise.reject(refuse(String(file))) : promised.call(this, file, ...rest); };
}
