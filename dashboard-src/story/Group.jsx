// A section's head in the story window: the name, its count, a line to the right and one action (the sheets of #1186).
export const Group = ({ title, count, action, children }) => (
  <h3 class="story-g" data-head><b>{title}</b>{count != null && <span>{count}</span>}{children}<i aria-hidden="true" />{action}</h3>
);
