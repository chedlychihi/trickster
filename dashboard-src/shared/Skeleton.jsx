// What a page looks like before its first data (value 12; dash-10): the Board's own classes with grey blocks, so nothing jumps when the data
// comes: the five closed sections, the stage line, the columns (board.css, columns.css).
const SECTIONS = ["Needs you", "Checks", "Agents", "Plan", "Done", "Reports"];
const COLUMNS = [3, 1, 3, 1, 1, 1]; // cards in a column
const block = (key, style) => <div key={key} class="sk" style={style} />;

/** The one grey waiting row, `n` times, as high as the list's own row (list.css gives the usual height) */
export const waitRows = (n, height) => Array.from({ length: n }, (_, at) => <div key={`wait:${at}`} class="sk wait-row" style={height ? { height: `${height}px` } : undefined} aria-hidden="true" />);
export const Waiting = ({ rows = 1, ...attrs }) => <div data-waiting {...attrs}>{waitRows(rows)}</div>;

export const Skeleton = () => (
  <div class="skeleton" data-skeleton aria-hidden="true">
    <div class="sections">{SECTIONS.map((name) => <div key={name} class="s4" data-skeleton-strip><div class="sk-sum"><span /><span /><span class="b h-id"><span>{name}</span></span></div></div>)}</div>
    <div class="kboard">
      <div class="wayrow"><div class="way" /></div>
      <div class="krow">{COLUMNS.map((cards, at) => (
        <div key={at} data-skeleton-column class="kc"><div class="kh">{block("head", "height:16px;width:90px")}</div><div class="kl">{Array.from({ length: cards }, (_, n) => block(n, "height:118px"))}</div></div>
      ))}</div>
    </div>
  </div>
);
