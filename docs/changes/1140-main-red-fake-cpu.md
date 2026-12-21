# Main red: fake-cpu edit reaches five lanes (#1140)

- Cause: the new `workflow-gaps` lane's test names `test/helpers/fake-cpu.js` directly (faked idle 20-CPU machine for the heavy-slot check), so an edit to it plans 5 lanes: codex, workflow-gaps, ship, lib, unit. The test allowed 4.
- Checked: no narrower helper exists (the require is the fake itself); the lane's `testGlob` is already one file.
- Fix: the limit in `test/unit/helper-reach.test.js` is 5, reason written in the test. The assertion that project.js plans more lanes is unchanged.
- Added a test naming the cause.
