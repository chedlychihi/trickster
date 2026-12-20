# The dashboard has no separate Inbox page

- The menu has Board and Checks. New ideas are cards in To do, under "New ideas", marked "idea"; ideas are sorted in chat.
- `/inbox`, `/new/inbox` and `/sweep` open the Board. The route `POST /api/inbox/<id>/triage` is gone.
- A new idea no longer shows as a track gap in the Board's "Needs you".
- Removing the page removes its buttons, search and Later and Old tabs. A snoozed idea is hidden until its date.
