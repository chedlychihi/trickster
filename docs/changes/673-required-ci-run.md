The one required CI run (#673, Part A): on `prGate.ci: "github"` `prGate.requiredChecks` picks the required run (`check (ubuntu-latest)`, `check (windows-latest)` or both);
a generated run of workflow `trickster-ci` outside the base's list never blocks a merge, whatever its state, and prints `(not required)`. Everything else still blocks as before.
Setup adds Ubuntu only when no generated name is listed; `strict` requires the picked run only; ship, the dashboard and the needs-you line sort checks by the same `kindOf`.
