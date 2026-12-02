#!/usr/bin/env node
// A lane that goes red the way a node test run does (#438 Fix 9d): two failing test lines, then more output than the merge
// gate's 40-line tail keeps, so a failing line reaches a reader only if the gate keeps and prints it on its own.
console.log("✖ my broken test one (3.1ms)");
console.log("✖ my broken test two (4ms)");
for (let line = 1; line <= 60; line += 1) console.log(`noise ${line}`);
process.exitCode = 1;
