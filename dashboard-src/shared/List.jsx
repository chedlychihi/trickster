// The same head, count and empty line for every section list; only its rows differ.
export const List = ({ name, count, empty, action, list, show = count, children }) => <div class="grp" data-list={list}>
  <div class="gl"><b>{name}</b>{count ? <em>{count}</em> : <span>{empty}</span>}<i />{action}</div>
  {show ? children : null}
</div>;
export { List as Group };
