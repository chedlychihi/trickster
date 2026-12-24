<!-- template: spec -->
# A green lane counts whatever line endings git wrote to the disk (#1313)

Goal: on Windows a merge does not run lanes again that were just green (feedback report 661; hotfix, owner 24-12).
Root cause: a lane's key hashed the bytes on disk, and git writes one commit with LF in one folder and CRLF in another.
Touches: `scripts/lib/source.js`, `scripts/lanes/cache.js`, `test/merge/line-endings.test.js`, `docs/rules/owner-playbook.md`, `CLAUDE.md`, `docs/changes/1313-line-endings.md`, `docs/specs/line-endings.md`

## Spec values

1. A file git calls unchanged, whose bytes with LF are exactly the tracked blob, counts by those LF bytes. Any other file counts by its bytes on disk.
2. No git call is added while a check holds its one git read.
3. A changed `.gitattributes`, in any folder, changes every lane's key: a fresh checkout gets other bytes from the same blobs.

## Test plan

Test files: `test/merge/line-endings.test.js`
1. One commit checked out with LF and with CRLF → the same lane keys; a green test file is not run again.
2. Line endings git calls changed, committed or not, and a changed word → another key.
3. `.gitattributes` added at the top or in a folder → another key.

## Status

- Done: tests, fix. Next: review, merge. Open: none.
