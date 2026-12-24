// A section's head in the story window: the name, its count, a line to the right and one action (the sheets of #1186).
import { Icon } from "../shared/Icon.jsx";

export const Group = ({ title, count, action, children }) => (
  <h3 class="story-g" data-head><b>{title}</b>{count != null && <span>{count}</span>}{children}<i aria-hidden="true" />{action}</h3>
);

/** A fold line ("3 more open", "Show all"): a row of its own, the arrow in the icon column turns when open */
export const More = ({ open, onClick, children }) => (
  <button type="button" class="story-more" aria-expanded={open} onClick={onClick}><Icon name="right" size={12} /><span>{children}</span></button>
);
