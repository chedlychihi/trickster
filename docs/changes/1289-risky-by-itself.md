# Risky work starts, gets a third round and merges by your rules (#1289)

Finished or ready risky work waited without saying why. No switch is new and no check or review is dropped.

| Change | Result |
|---|---|
| Automatic merge | An approved, green risky pull request merges by itself with `riskyMerge` on or in a night run. A merge an agent asks for is still refused. |
| Refused merge | The story's `merge refused` line says why and what to run. Refused by day, it is tried once more when your switches allow it. |
| Queued merge | A queued merge that is refused, or never ran, is told on the story's line. |
| Night run | It starts risky stories whose spec you agreed. A spec with recommended answers still waits for your yes. |
| Round cap at night | `more` may be answered once while a security finding is open. The merge still needs the security reviewer's approval. |

A head refused before this change is not retried: run `trickster merge <pr> --auto` once.
