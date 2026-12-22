# Dashboard sections each own a folder (#1150)

Spec: `docs/specs/dashboard-section-folders.md`. A move and a split only: nothing looks or acts differently.

| Where | Now |
|---|---|
| Board sections | `board/needs/`, `plan/`, `checks/`, `agents/`, `tools/`, `columns/`, `done/`: each its code and its sheet |
| `style.css`, `board/cards.css` | gone: split into `shared/base.css`, `frame.css`, `parts.css`, `skeleton.css` and the section sheets |
| used by two sections or more | `shared/`, `words.js`, `queue.js` and `Copy.jsx` included |
| sheets | imported once, only by `main.jsx` |
| built files | `app.js` unchanged; `app.css` holds the same rules in another order |

An open branch merges main; its edits to `style.css`, `board.css` or `cards.css` are placed by hand, then `npm run build` again.
