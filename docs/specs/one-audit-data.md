<!-- template: spec -->
# One audit with topics: data

Part of `one-audit.md`, Spec values.

## Spec values

Value 8 (reasons) in full.

8. **A dead weight row is never sure.** No reader of imports can prove that nothing loads a file by its name, so it is always `unsure`; the row says `nothing imports it` (or `only its test uses it`), rows with neither a reason nor a test come first, and each deletion is ticked by number. It shows the first of these reasons that applies:
   - a type file, a tool config, a route, migration, plugin or command folder, a framework file (`middleware`), `__main__.py`, `index` or `__init__.py`;
   - a shebang, a `__main__` guard in a `.py` file, a command-line read;
   - published by `package.json`; a computed name may load it; a generic name found bare;
   - a joined path names its folder; a doc names it, HTML under `docs/` included.

## Test plan

None: see `one-audit.md`.

## Status

None: see `one-audit.md`.
