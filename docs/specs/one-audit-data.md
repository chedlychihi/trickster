<!-- template: spec -->
# One audit with topics: data

Part of `one-audit.md`, Touches.

## Old tests

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/unit/takeover-rules.test.js` | update | help and `where` entries for audit | A1 |
| `test/docs/phase4b-docs.test.js` | update | the exact skill list | A1 |
| `test/unit/workflow-map.test.js` | update | the exact list of hidden skills | A1 |
| `test/unit/code-map-close.test.js` | update | the unknown-question line names `unused` | A1 |
| `test/docs/doc-audit.test.js` | update | the setup line's way to `audit.md` | A1 |
| `test/docs/phase4b-docs-targets.test.js` | keep | its skill list is declared, not asserted | A1 |
| `test/docs/test-audit.test.js` | keep | must still pass | A1 |
| `test/story/test-audit-offer.test.js` | update | offer line, 30 days, 20 files | A2 |

## Spec values

Values 8 (sure), 11 and 12 in full.

8. **A dead weight row is sure** only when all of these hold, else it is `unsure`:
   - no entry marker (shebang, `__main__` guard, command-line read);
   - every other module of its folder (at least one; not `__init__.py` or a type file) is imported by non-test code, so the folder is not one read by name; an import the script cannot resolve (alias, package name) counts as none;
   - no doc names it, HTML under `docs/` included;
   - no joined path names its folder;
   - none of the reasons in the spec's value 8 applies.


11. **Screens** (part C, own spec):
    - Any screen of the project, on request: one list, worst first (what is wrong, where, suggested fix). Nothing changes until rows are ticked.
    - Reading order: the picture alone, then measurements (`shot --breaks`, rows and menus closed and open, wide and narrow), then code.
    - Repeated parts that do the same thing in different ways are findings, each naming the one shared part to use; builders and the picture check use it from then on.
    - Every redesign starts with the same reading (the `Problems:` run), unasked.
    - A project without screens does not get the topic. Talked through with the owner before any build.
12. **Why slow** (part D, own spec, topic tests), rows in the same table: (1) a test much slower on one system than another; (2) a file above about half its time limit, before it turns red; (3) what it waits for: disk, process starts, work repeated for every item; (4) is the product slow or only the test. 1 and 2 come from times GitHub already has, without an agent; only the worst few files are looked into. Lane dealing by time too, if still needed.

## Test plan

None: see `one-audit.md`.

## Status

None: see `one-audit.md`.
