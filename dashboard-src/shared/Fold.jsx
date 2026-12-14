// A fold: a <details> that keeps its open state in this browser (keep.js); `open` only says how it starts the first time.
import { keepFold } from "./keep.js";

export const Fold = ({ name, open, summary, children }) => (
  <details class="fold" data-fold={name} open={open} ref={keepFold}>
    <summary>{summary}</summary>
    <div class="fold-body">{children}</div>
  </details>
);
