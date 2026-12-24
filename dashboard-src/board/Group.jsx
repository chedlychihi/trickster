// A group inside a section (docs/specs/board-look.md, "A group in the Plan"): name, count, rule, at most one small button. Nothing in
// it: one sentence on the same line, no count, no row.
export const Group = ({ name, count, empty, action, list, children }) => (
  <div class="grp" data-list={list}>
    <div class="gl"><b>{name}</b>{count ? <em>{count}</em> : <span>{empty}</span>}<i />{action}</div>
    {count ? children : null}
  </div>
);
