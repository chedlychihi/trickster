# Test quality

Read with rule `no-shortcuts`. Tests follow these thirteen rules:

- Risk-based testing: test what matters most, what would hurt a user if it broke. No filler: a test that would pass anyway is left out, unless this change could really break what it guards. [When tests are enough](https://martinfowler.com/bliki/TestCoverage.html).
- Isolation: a test makes its own temp folder and state, never reads another test's or the machine's. [Test isolation](https://playwright.dev/docs/best-practices#make-tests-as-isolated-as-possible).
- Time: every test has a bounded timeout; never a fixed-time wait: wait on the event, or poll with a deadline. [Timeouts](https://nodejs.org/api/test.html), [avoid fixed waits](https://playwright.dev/docs/api/class-page#page-wait-for-timeout).
- Processes: a test stops every child it starts, in a cleanup that runs on failure too; no server it did not start. [Test cleanup](https://nodejs.org/api/test.html#afterfn-options), [stopping children](https://nodejs.org/api/child_process.html#subprocesskillsignal).
- Cleanup: removal retries and never throws. [Removal retry options](https://nodejs.org/api/fs.html#fsrmpath-options-callback).
- One behaviour per test, named for it ("refuses X when Y"); one text or number has one test that checks it. Arrange, act and assert read in order. [Test structure](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-best-practices#arrange-act-assert).
- Load: a test passes with the whole suite running twice in parallel on the machine; a load-sensitive test proves behaviour by what happened (output, files written, order of events), never by elapsed time; a process just stopped is checked with a deadline poll, never at once. [Hermetic tests and scheduling](https://bazel.build/reference/test-encyclopedia).
- Flakes: a flaky test is fixed, or skipped with an issue linked in the skip reason; never re-run. [Non-determinism in tests](https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html).
- Sample repository: build it once per file and copy it for each test; never one `git init` or clone per test. [git init](https://git-scm.com/docs/git-init).
- Git: ask git in one call for what one call can tell (one start, not several), and start no program a test does not need. [One call for many refs](https://git-scm.com/docs/git-for-each-ref).
- Size: a file near its time limit is split before it meets it. A test that reads the whole project carries an `early:` comment with its reason in its first five lines; measure the marked files together, under 30 s on a quiet PC. [Files run apart](https://nodejs.org/api/test.html#test-runner-execution-model).
- Limits: a limit comes from a measured run on the slowest system, never a guess. [Test timeout](https://nodejs.org/api/cli.html#--test-timeout).
- Children: a child a test starts runs outside the checkout, so it cannot change the files under test. [Child cwd](https://nodejs.org/api/child_process.html#child_processspawncommand-args-options).
