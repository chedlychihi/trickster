// What a page looks like before its first data (value 12; dash-10): the layout with grey blocks, so nothing jumps when the data comes.
// The strips' names and the columns are here, in one place: three strips (the corrected drawing; the Done strip is a section, not a
// strip), and where empty stages stand next to each other one slim rail stands for all of them (the rail is 46 wide, as on the Board).
const STRIPS = ["Plan", "Checks", "Agents"];
const COLUMNS = [3, "rail", 3, "rail", 1, 1]; // cards in a column, or a slim rail of empty stages
const block = (key, style) => <div key={key} class="sk" style={style} />;

export const Skeleton = () => (
  <div class="skeleton" data-skeleton aria-hidden="true">
    <div class="sk-needs"><b>Needs you</b><div class="sk-two">{block(1, "height:50px")}{block(2, "height:50px")}</div></div>
    <div class="sk-strips">{STRIPS.map((name) => <div key={name} data-skeleton-strip class="sk-strip"><b>{name}</b>{block(name, "height:10px;flex:1;max-width:620px")}</div>)}</div>
    <div class="sk-cols">
      {COLUMNS.map((cards, at) => (cards === "rail" ? <div key={at} data-skeleton-rail class="sk sk-rail" /> : (
        <div key={at} data-skeleton-column class="sk-col">{block("head", "height:16px;width:90px")}{Array.from({ length: cards }, (_, n) => block(n, "height:118px"))}</div>
      )))}
    </div>
  </div>
);
