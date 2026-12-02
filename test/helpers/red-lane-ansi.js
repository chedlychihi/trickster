#!/usr/bin/env node
// A red lane whose failing test's name holds a colour escape and a bell (#438 review round 1): the merge refusal and the
// run record must not carry the control characters.
console.log("✖ my \x1b[31mred\x1b[0m test\x07 (3.1ms)");
for (let line = 1; line <= 60; line += 1) console.log(`noise ${line}`);
process.exitCode = 1;
