// The earlier days of the Done section (docs/specs/done-section-look.md, part 4): one row a day, one of them open in place. A day's line
// names as many of its results as fit whole. Every text is a string of the page.
import { Fragment } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Group } from "../Group.jsx";
import { plural } from "../../shared/words.js";
import { Closed, Open, Rest, StoryRow } from "./Rows.jsx";
import { dayName, namesThatFit } from "./words.js";

/** "a · b, and 14 more"; without a layout everything fits */
function Names({ what, merged }) {
  const box = useRef(null), [shown, setShown] = useState(what.length);
  const fit = () => {
    const el = box.current;
    if (!el?.clientWidth) return;
    const style = getComputedStyle(el), pen = document.createElement("canvas").getContext("2d");
    pen.font = `${style.fontSize} ${style.fontFamily}`;
    const stacked = style.whiteSpace === "normal"; // a narrow section: each name on its own line
    setShown(namesThatFit(what.map((one) => one.text), (names) => stacked || pen.measureText(`${names.join(" · ")}, and ${merged - names.length} more`).width + 2 <= el.clientWidth));
  };
  useLayoutEffect(fit);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [what]);
  const rest = merged - shown;
  return <span class="done-day-names" ref={box}>
    {what.slice(0, shown).map((one, at) => <Fragment key={one.id}>{at > 0 && <i> · </i>}<a href={`/story/${one.id}`} title={one.text}>{one.text}</a></Fragment>)}
    {shown > 0 && rest > 0 && <><i>, </i>and {rest} more</>}
  </span>;
}

function Day({ day, open, onDay, lists, shown, toggle, more, now, onLook }) {
  const name = dayName(day.day, now), count = day.merged ? `${day.merged} merged` : "none merged";
  const two = !open && day.what.length > 0;
  const merged = `merged&day=${day.day}`, closed = `closed&day=${day.day}`;
  const rest = day.day === "none" ? "with no date" : `on ${name.split(" ")[0]}`;
  return <div class="done-day" data-day={day.day} data-open={open ? "" : undefined}>
    <div class="done-r done-day-head" data-two={two ? "" : undefined}>
      <Open open={open} onClick={onDay}><span class="done-day-name"><b>{name}</b> </span><span class="done-day-count">{count}</span></Open>
      {two && <Names what={day.what} merged={day.merged} />}
    </div>
    {open && lists[merged]?.rows.map((row) => <StoryRow key={row.id} brief row={row} now={now} onLook={onLook} />)}
    {open && <Rest list={lists[merged]} more={() => more(merged)} word={rest} />}
    {open && day.closed > 0 && <Closed count={day.closed} open={shown[closed]} toggle={toggle(closed)} list={lists[closed]} more={() => more(closed)} />}
  </div>;
}

export const Days = ({ list, open, onDay, ...rest }) => <div data-done-group="earlier">
  <Group name="Earlier" count={plural(list.total, "day")}>
    {list.rows.map((day) => <Day key={day.day} day={day} open={open === day.day} onDay={onDay(day.day)} {...rest} />)}
  </Group>
</div>;
