// What a page looks like before its first data (value 12; dash-10): the layout with grey blocks, no motion, so nothing jumps when the
// data comes. The strips' names and the columns are here, in one place (the drawing of the spec has four strips, the corrected copy three).
const STRIPS = ["Plan", "Checks", "Agents", "Done"];
const COLUMNS = [3, "rail", "rail", 3, "rail", 1, 1]; // cards in a column, or a slim rail of an empty stage
const block = (key, style) => <div key={key} class="sk" style={style} />;

export const Skeleton = () => (
  <div class="skeleton" aria-hidden="true">
    <div class="sk-needs"><b>Needs you</b><div class="sk-two">{block(1, "height:50px")}{block(2, "height:50px")}</div></div>
    <div class="sk-strips">{STRIPS.map((name) => <div key={name} class="sk-strip"><b>{name}</b>{block(name, "height:10px;width:60%")}</div>)}</div>
    <div class="sk-cols">
      {COLUMNS.map((cards, at) => (cards === "rail" ? block(at, "width:var(--rail-w);height:96px;flex:none") : (
        <div key={at} class="sk-col">{block("head", "height:16px;width:90px")}{Array.from({ length: cards }, (_, n) => block(n, "height:118px"))}</div>
      )))}
    </div>
  </div>
);
