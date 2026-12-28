#!/usr/bin/env node
// A fake `gh` for the review-release tests (docs/features/reviews-and-building.md, rows 25, 26, 36): test/helpers/fake-gh.js
// with two quirks. SLOW_GH_ON=<checks|view|any> hangs that call (it ends itself after 4 s, writing FAKE_GH_FILE.ended, so a
// process nobody cut never outlives the test and a cut one leaves no marker); SLOW_GH_MOVE_FROM=<n>: from the n-th
// `pr view` on, the PR's head on GitHub is another commit (a push between two reads).
const fs = require("node:fs");

const args = process.argv.slice(2);
const file = process.env.FAKE_GH_FILE;
const kind = args[0] === "pr" ? args[1] : null;
const endsAfter = Number(process.env.SLOW_GH_END_MS || "4000"); // ms until a hung call ends itself (a test may set SLOW_GH_END_MS)
const hangs = (process.env.SLOW_GH_ON || "").split(",").filter(Boolean);
if (hangs.includes(kind === "checks" ? "checks" : kind === "view" ? "view" : "never") || (hangs.includes("any") && args[0] !== "auth")) {
  fs.appendFileSync(`${file}.calls`, `${JSON.stringify(args)}\n`);
  setTimeout(() => { fs.writeFileSync(`${file}.ended`, "ended"); process.stderr.write("slow gh: ended by itself\n"); process.exitCode = 1; }, endsAfter);
} else {
  if (kind === "view" && process.env.SLOW_GH_MOVE_FROM) {
    const seen = (fs.existsSync(`${file}.views`) ? Number(fs.readFileSync(`${file}.views`, "utf8")) : 0) + 1;
    fs.writeFileSync(`${file}.views`, String(seen));
    if (seen >= Number(process.env.SLOW_GH_MOVE_FROM)) {
      const prs = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const pr of prs) pr.headRefOid = "b".repeat(40);
      fs.writeFileSync(file, JSON.stringify(prs));
    }
  }
  require("./fake-gh.js");
}
