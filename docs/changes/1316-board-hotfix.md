# Board hotfix: one shape, one sign size, one axis (#1316)

A row opens without a jump, signs of one kind share a size and an axis, and the closed Plan head says who is at work. Part A of `docs/specs/board-hotfix.md`.

| Change | Result |
|---|---|
| One rule `.row-line` (tracks, checks on Board and Checks page, Needs you, Done's days) | An open row has no box; its content follows as rows and the head does not move |
| `HeadSign` | Every section head's right sign is 18 px in a 20 px box |
| Closed Plan head | The story at work that started first, with stage and time; else the next one |
| Story card | One 18 px sign column, the facts line too |
| Open Done day | Keeps name over count in its head; only the names preview goes |
| Needs you row | The Answer button stays on its line (it wrapped under the row and shifted the head on open) |
| Done section (part B) | Two halves over 1000 px (new at the left, earlier days at the right), a day says what came in it, footers say what is still to come |
