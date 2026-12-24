// The earlier days of the Done section (docs/specs/done-section-look.md, part 4): one row a day, one of them open in place. A day's line
// names as many of its results as fit whole (Names). Every text is a string of the page.
import { Group } from "../Group.jsx";
import { plural } from "../../shared/words.js";
import { useOpen } from "../../shared/motion.js";
import { Closed, Names, Open, Rest, StoryRow } from "./Rows.jsx";
import { dayName } from "./words.js";

function Day({ day, open, onDay, lists, shown, toggle, more, now, onLook }) {
  const name = dayName(day.day, now), count = day.merged ? `${day.merged} merged` : "none merged";
  const two = day.what.length > 0; // open or not: the head line does not move (#1316)
  const merged = `merged&day=${day.day}`, closed = `closed&day=${day.day}`;
  const rest = day.day === "none" ? "with no date" : `on ${name.split(" ")[0]}`;
  const box = useOpen(open ? `${lists[merged]?.rows.length}:${lists[closed]?.rows.length}:${Boolean(shown[closed])}` : "closed"); // its rows slide open (#1316)
  return <div class="done-day row-line" ref={box} data-day={day.day} data-open={open ? "" : undefined}>
    <div class="done-r done-day-head" data-two={two ? "" : undefined}>
      <Open open={open} onClick={onDay}><span class="done-day-name"><b>{name}</b> </span><span class="done-day-count">{count}</span></Open>
      {two && !open && <Names class="done-day-names" what={day.what} count={day.merged} />}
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
