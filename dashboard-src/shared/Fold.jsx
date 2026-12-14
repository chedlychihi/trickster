// A fold: a <details> that keeps its open state in this browser (keep.js); `open` only says how it starts the first time. `strip` names
// it for the page's tests and styles ([data-strip]).
import { keepFold } from "./keep.js";

export const Fold = ({ name, strip, open, summary, children }) => (
  <details class="fold" data-fold={name} data-strip={strip} open={open} ref={keepFold}>
    <summary>{summary}</summary>
    <div class="fold-body">{children}</div>
  </details>
);
