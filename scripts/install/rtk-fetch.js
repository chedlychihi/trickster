// The download of the fixed rtk, its checksum and its unpacking (#908, docs/specs/only-rtk.md value 4, Build rules a, g, h).
// Never unpacked before the SHA-256 matches; unpacked with the system's tar by its full path, in a new temp folder, taking only the
// one program. Every failure is an Error whose message is the one line the command prints. Tests: test/journeys/rtk-setup.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const REAL = "https://github.com/rtk-ai/rtk/releases/download";
const MAX = 20 * 1024 * 1024;
const LOOPBACK = /^http:\/\/127\.0\.0\.1:\d{1,5}$/; // the only other address, for tests (rule h)

/** The file's address; any other base than the real one or http://127.0.0.1:<port> is refused before a connection */
function urlOf(address = REAL, table, row) {
  if (address !== REAL && !LOOPBACK.test(address)) throw new Error(`the address ${address} is not accepted: only the rtk release on github.com; nothing was downloaded`);
  return `${address}/v${table.version}/${row.file}`;
}

/** The body of `url` as a Buffer: redirects (https only) followed, above 20 MB or a cut body or the deadline is an Error */
function download(url, deadline, hops = 0) {
  return new Promise((resolve, reject) => {
    const client = require(url.startsWith("https:") ? "node:https" : "node:http");
    const request = client.get(url, { headers: { "user-agent": "trickster" } }, (res) => {
      const { statusCode: status, headers } = res;
      if ([301, 302, 303, 307, 308].includes(status) && headers.location && hops < 5) {
        res.resume();
        const next = new URL(headers.location, url).href;
        if (!next.startsWith("https:")) return reject(new Error(`the download was sent to ${next}, which is not https: nothing was installed`));
        return download(next, deadline, hops + 1).then(resolve, reject);
      }
      if (status !== 200) { res.resume(); return reject(new Error(`the download failed (HTTP ${status}): nothing was installed`)); }
      if (Number(headers["content-length"]) > MAX) { res.destroy(); return reject(new Error("the download is above 20 MB: refused, nothing was installed")); }
      const chunks = []; let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX) { res.destroy(); reject(new Error("the download is above 20 MB: refused, nothing was installed")); } else chunks.push(chunk);
      });
      res.on("end", () => (res.complete ? resolve(Buffer.concat(chunks)) : reject(new Error("the download broke off: nothing was installed"))));
      res.on("close", () => { if (!res.complete) reject(new Error("the download broke off: nothing was installed")); });
      res.on("error", (error) => reject(new Error(`the download failed (${error.code || error.message}): nothing was installed`)));
    });
    const timer = setTimeout(() => request.destroy(new Error("time")), Math.max(1, deadline - Date.now()));
    request.on("error", (error) => reject(new Error(error.message === "time" ? "the time limit passed during the download: nothing was installed" : `the download failed (${error.code || error.message}): nothing was installed`)));
    request.on("close", () => clearTimeout(timer));
  });
}

/** Runs a program by its full path, in a temp folder (never the project), with the given environment and what is left of the time.
 * A program just written can be held a moment by a Windows virus scanner (UNKNOWN, EBUSY, EACCES): tried again a few times. */
function run(file, args, { env, deadline, cwd = os.tmpdir(), start = spawnSync }) { // `start`: the one place a program starts
  for (let attempt = 0; ; attempt += 1) {
    const ran = start(file, args, { cwd, env, encoding: "utf8", windowsHide: true, timeout: Math.max(1, Math.floor(deadline - Date.now())), maxBuffer: 1 << 20 });
    if (!["UNKNOWN", "EBUSY", "EACCES", "EPERM"].includes(ran.error?.code) || attempt >= 20 || Date.now() > deadline) return ran;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
  }
}
const versionOf = (ran) => /^rtk (\S+)/.exec(String(ran.stdout || "").trim())?.[1] || null;

/**
 * Downloads, verifies and unpacks: { dir, file, version } (the caller removes `dir`, also after a failure). Errors name the cause:
 * "checksum", "download", "tar", "time". The version is checked on the program in its place (rtk.js), and taken back when it differs.
 */
async function stage({ url, row, table, tar, env, deadline, start }) {
  if (!fs.existsSync(tar)) throw new Error(`tar was not found at ${tar}: nothing was installed`);
  const bytes = await download(url, deadline);
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== row.sha256) throw new Error(`the checksum of ${row.file} differs from the tested one: nothing was unpacked or installed`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster rtk "));
  try {
    const archive = path.join(dir, row.file);
    fs.writeFileSync(archive, bytes);
    const tarRun = (args) => {
      const ran = run(tar, args, { env, deadline, cwd: dir, start });
      if (ran.error?.code === "ETIMEDOUT") throw new Error("the time limit passed while unpacking: nothing was installed");
      if (ran.status !== 0) throw new Error(`tar failed (${ran.error?.code || String(ran.stderr || "").trim().split("\n")[0] || `exit ${ran.status}`}): nothing was installed`);
      return ran.stdout;
    };
    const wanted = process.platform === "win32" ? "rtk.exe" : "rtk";
    const member = tarRun(["-tf", archive]).split(/\r?\n/).map((line) => line.trim()).find((line) => path.posix.basename(line) === wanted && !line.split("/").includes("..") && !/^([/\\]|[A-Za-z]:)/.test(line));
    if (!member) throw new Error(`tar found no ${wanted} in ${row.file}: nothing was installed`);
    tarRun(["-xf", archive, member]);
    return { dir, file: path.join(dir, ...member.split("/")), version: table.version };
  } catch (error) { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); throw error; }
}

module.exports = { urlOf, stage, run, versionOf, REAL };
