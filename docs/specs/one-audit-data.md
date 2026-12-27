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

Values 8 (reasons), 11 and 12 in full.

8. **A dead weight row is never sure.** No reader of imports can prove that nothing loads a file by its name, so it is always `unsure`; the row says `nothing imports it` (or `only its test uses it`), rows with neither a reason nor a test come first, and each deletion is ticked by number. It shows the first of these reasons that applies:
   - a type file, a tool config, a route, migration, plugin or command folder, a framework file (`middleware`), `__main__.py`, `index` or `__init__.py`;
   - a shebang, a `__main__` guard in a `.py` file, a command-line read;
   - published by `package.json`; a computed name may load it; a generic name found bare;
   - a joined path names its folder; a doc names it, HTML under `docs/` included.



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
