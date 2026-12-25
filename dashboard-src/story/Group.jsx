// A section's head in the story window: the name, its count, a line to the right and one action (the sheets of #1186).
import { Foot } from "../shared/Foot.jsx";

export const Group = ({ title, count, action, children }) => (
  <h3 class="story-g" data-head><b>{title}</b>{count != null && <span>{count}</span>}{children}<i aria-hidden="true" />{action}</h3>
);

/** A fold line ("3 more open", "Show all"): a row of its own, the arrow in the icon column turns when open */
export const More = ({open,onClick,children}) => <Foot say={children} expanded={open} onClick={onClick} />;
