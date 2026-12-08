// #776: require this in a test that needs a real processStart/startedAtSync answer. A lane's scrubbed environment has
// no PSModuleAnalysisCachePath, so on a machine with many modules (the GitHub Windows runner) PowerShell's first
// Get-Process outlasts the product's 5 and 10 s limits, and a killed query never saves the module cache: every later one
// is cold too. A test with a private USERPROFILE (lane-lock) has no cache folder at all, so the cache gets a fixed path the
// children inherit. This runs the same query once with a long limit and, when it was slow, stays alive until the cache
// file exists, at most 60 s. Elsewhere it costs one quick query; the time is printed, so a red CI block shows it.
const { execFileSync } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");

if (process.platform === "win32") {
  const powershell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const command = `$watch = [Diagnostics.Stopwatch]::StartNew(); (Get-Process -Id ${process.pid} -ErrorAction Stop).StartTime.Ticks; if ($watch.ElapsedMilliseconds -gt 2000) { while (-not (Test-Path -LiteralPath $env:PSModuleAnalysisCachePath) -and $watch.Elapsed.TotalSeconds -lt 60) { [Threading.Thread]::Sleep(200) } }`;
  process.env.PSModuleAnalysisCachePath ||= path.join(os.tmpdir(), "trickster-test-module-cache");
  const began = Date.now();
  execFileSync(powershell, ["-NoProfile", "-NonInteractive", "-Command", command], { windowsHide: true, timeout: 120000, stdio: ["ignore", "ignore", "pipe"] });
  console.error(`powershell warm-up: ${Date.now() - began} ms`);
}
