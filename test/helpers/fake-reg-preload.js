// Preloaded (NODE_OPTIONS --require) into a copy of node.exe named reg.exe: a fake `reg` for the shim tests, never the
// real HKCU. FAKE_REG_MODE: "notfound" (query: the Path value is absent) or "denied" (query: any other failure).
// Every call is appended as one JSON line (its args) to FAKE_REG_LOG; `add` always succeeds.
const fs = require("node:fs");
const args = process.argv.slice(1); args[0] = require("node:path").basename(args[0]); // node resolved the verb to a path
fs.appendFileSync(process.env.FAKE_REG_LOG, `${JSON.stringify(args)}\n`);
if (args[0] === "query" && !args.includes("/v") && process.env.FAKE_REG_MODE !== "denied") {
  process.stdout.write("\r\nHKEY_CURRENT_USER\\Environment\r\n    TEMP    REG_EXPAND_SZ    %USERPROFILE%\\AppData\\Local\\Temp\r\n\r\n"); // the key reads; Path is absent
  process.exit(0);
}
if (args[0] === "query") {
  process.stderr.write(process.env.FAKE_REG_MODE === "denied" ? "ERROR: Access is denied.\r\n" : "ERROR: The system was unable to find the specified registry key or value.\r\n");
  process.exit(1);
}
process.exit(0);
