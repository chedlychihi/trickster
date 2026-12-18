Reviews run beside the check (#715, #719): a card-reviewer or security-reviewer starts on a built story at once, with no green asked at the
start (only its brief's branch refusals stay). An APPROVED counts only when the check at its full sha is green, on the local route (`checks.json`)
and on the GitHub route (the story's open PR with its required runs green at that sha, read by the merge's own reader). Until then the verdict
fact is kept and the story log says the approval is held; the one writer of the `approved` fact (`settle`) writes it at the reviewer's stop, at the
end of a green check, or in the merge's `ready` and `merge <pr>`, never for an unknown (unread file, gh down or cut, moved head).
A red check and a CHANGES on one head are one fix round. New: the env `TRICKSTER_REVIEW_READ_MS` (the bound of its gh and git reads, 8000 ms by default).
