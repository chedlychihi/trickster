// The Done section under the Plan (docs/specs/done-section.md, #1194; two halves: board-hotfix.md, values 5 to 9): what is new since
// you last looked at the left, the days before at the right. The head is drawn from `doneHead` of /api/state; the rows are read while
// it is open (use-done.js).
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Section, Segments, HeadSign } from "../Section.jsx";
import { Group } from "../../shared/List.jsx";
import { waitRows } from "../../shared/Skeleton.jsx";
import { Foot } from "../../shared/Foot.jsx";
import { heightOf, watch } from "../../shared/measured.js";
import { give, mark } from "../../shared/wheel.js";
import { Splitter, halfUnit } from "../Splitter.jsx";
import { useSize } from "../sizes.js";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { useDone } from "./use-done.js";
import { Closed, Fixes, StoryRow, Tick, factsOf } from "./Rows.jsx";
import { Days } from "./Days.jsx";
import { Report, Went } from "./Went.jsx";
import { countWords, dayName, daysWords, timeWords } from "./words.js";

const HEAD = 48, ROW = 51, ROWS = 7; // a group head, a row (until drawn, and a step of the handle), the rows a half starts with
const GROUPS = { new: "New", better: "Better", fixed: "Fixed", none: "Not described yet" };
const sinceWords = (since, now) => timeWords(since, now).replace(/^today, /, "");

/** The closed head (look, part 1): answer, bar with its words, and the newest story */
function headOf(head, base, now) {
  const { merged = 0, total = 0, open = { all: 0, waits: 0 }, newest, since = now } = head;
  const answer = total === 0 ? "Nothing finished yet" : !merged ? `None since ${sinceWords(since, now)}`
    : <><span class="t-new">{merged}</span> {base > 0 ? `since ${sinceWords(since, now)}` : "in the last 24 hours"}</>;
  const bar = open.all > 0 || (merged > 0 && base > 0);
  const tones = [...Array(merged).fill("green"), ...Array(open.all - open.waits).fill("work"), ...Array(open.waits).fill("you")];
  const words = !open.all ? "all finished" : `${open.all} not finished${open.waits ? `, ${open.waits} ${open.waits === 1 ? "waits" : "wait"} for you` : ""}`;
  const [name, time] = newest ? factsOf(newest, now) : [];
  const story = newest && <StoryLine line={false} id={newest.id} title={newest.recap?.what || newest.short || newest.title} full={newest.recap?.what || newest.title}
    lead={<HeadSign><Tick /></HeadSign>} facts={[name, time && (merged ? time : `the last one, ${time}`)]} />;
  return { answer, bar: bar ? <Segments tones={tones} /> : null, caption: bar ? words : undefined, lead: { closed: story } };
}

/** What scrolls a half: itself, or under 1000 px the one column around both */
const scrollerOf = (box) => {
  const pair = box.closest?.(".done-pair");
  return pair && getComputedStyle(pair).display === "block" ? pair : box; // wide, the pair is no box (contents)
};
/** A list's own rows, an open day or group whole: not the stories inside what is open */
const rowsOf = (list) => [...list.querySelectorAll("[data-of]")].filter((row) => !list.contains(row.closest(".op-body")))
  .map((row) => (row.parentElement.hasAttribute("data-opener") ? row.parentElement : row));
/** `--high` of a half, or of the one column: its first `n` rows as drawn, never one hidden row */
function cut(list, n) {
  if (!list) return;
  const rows = rowsOf(list);
  list.style.setProperty("--high", rows.length <= n + 1 ? "none" : `${heightOf(list, rows, n) ?? HEAD + n * ROW}px`);
}
/** What lies under the view of a half, by `data-of`, how far it is scrolled and its whole height; nothing below without a layout */
function measure(box) {
  const root = scrollerOf(box), view = { below: {}, top: root.scrollTop || 0, rows: 0, openHead: false };
  if (!box.getBoundingClientRect || !root.clientHeight) return view;
  view.rows = rowsOf(box).length;
  const edge = root.getBoundingClientRect().bottom + 1, under = (row) => row.getBoundingClientRect().bottom > edge;
  for (const row of box.querySelectorAll("[data-of]")) {
    if (under(row)) view.below[row.getAttribute("data-of")] = (view.below[row.getAttribute("data-of")] || 0) + Number(row.getAttribute("data-count") ?? 1);
  }
  const head = box.querySelector(".done-day[data-open]>.done-day-head");
  view.openHead = Boolean(head) && !under(head);
  return view;
}
const NONE = { below: {}, top: 0, rows: 0, openHead: false };

export function Done({ meta, clock, seen, onLook, reports }) {
  const head = meta.doneHead || {};
  const fold = useRef(null), boxes = [useRef(null), useRef(null)], pair = useRef(null), hold = useRef(null);
  const [open, setOpen] = useState(false), [shown, setShown] = useState({}), [views, setViews] = useState([NONE, NONE]), [tall,setTall]=useState([false,false]);
  const smallSay=useRef(["",""]);
  const scrolledAway = () => [pair, ...boxes].some((ref) => (ref.current?.scrollTop || 0) > 0);
  hold.current = () => scrolledAway() || Object.values(shown).some(Boolean);
  const done = useDone(fold, open, seen.base || "", head.rev, hold);
  const { data, lists, failed } = done;
  const size = useSize("done-rows", ROWS, 1, data ? Math.max(1, Math.min(20, Math.max(views[0].rows, views[1].rows))) : 20); // unread: no row is counted yet
  const half = useSize("done-half", 50, 30, 70);
  const high = HEAD + size.value * ROW;

  const nothing = Boolean(data) && (data.empty ?? (!data.merged && !data.closed)); // then the newest day takes the left half
  const days = lists?.days, today = nothing ? days?.rows[0] : undefined;
  const rest = days ? days.rows.slice(today ? 1 : 0) : [], unreadDays = days ? days.total - days.rows.length : 0;
  const todayList = today && `merged&day=${today.day}`, todayClosed = today && `closed&day=${today.day}`;
  const results = lists?.results, unread = results ? results.total - results.rows.length : 0;
  const unreadToday = today ? today.merged - (lists[todayList]?.rows.length || 0) : 0;
  const readLeft = () => { if (today) done.more(todayList); else if (unread > 0) done.more("results"); };
  const readRight = () => done.more("days");

  const look = () => {
    const next = boxes.map((ref) => (ref.current ? measure(ref.current) : NONE));
    if (JSON.stringify(next) !== JSON.stringify(views)) setViews(next);
  };
  const rowsShown = (side) => (tall[side] ? Math.max(size.value, size.value >= 12 ? 20 : 12) : size.value);
  useLayoutEffect(() => {
    const measured = () => { // one column is the left half's: its foot and its words
      cut(boxes[0].current, rowsShown(0)); cut(boxes[1].current, rowsShown(1)); cut(pair.current, rowsShown(0));
      for (const ref of [...boxes, pair]) mark(ref.current);
      look();
    };
    measured();
    return watch(boxes.flatMap((ref) => (ref.current ? rowsOf(ref.current) : [])), measured);
  });
  useLayoutEffect(() => { done.release(); }, [shown]);
  useLayoutEffect(() => { // the last row read comes into view: the next 20
    const watch = (box, on, rows, read) => {
      const last = on && [...(box.current?.querySelectorAll(rows) || [])].at(-1);
      if (!last) return undefined;
      const observer = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) queueMicrotask(read); }, { root: scrollerOf(box.current), rootMargin: "200px" });
      observer.observe(last);
      return observer;
    };
    const watched = [watch(boxes[0], unread > 0 || unreadToday > 0, "[data-done-result]", readLeft), watch(boxes[1], unreadDays > 0, "[data-day]", readRight)];
    return () => watched.forEach((observer) => observer?.disconnect());
  }, [results?.rows.length, unread > 0, days?.rows.length, unreadDays > 0, lists?.[todayList]?.rows.length]);
  useLayoutEffect(() => { // the stories of the days that show them; a new visit has read no list yet
    for (const day of [today?.day, shown.day]) if (day && lists && !lists[`merged&day=${day}`]) done.more(`merged&day=${day}`);
  }, [today?.day, shown.day, data]);

  const toggle = (name) => () => {
    setShown((was) => ({ ...was, [name]: !was[name] }));
    if (!shown[name] && !lists?.[name]) done.more(name);
  };
  const toggleDay = (day) => () => setShown((was) => ({ ...Object.fromEntries(Object.entries(was).filter(([name]) => !name.includes("&day="))), day: shown.day === day ? null : day }));
  const scrolled = (read) => (event) => {
    const el = event.currentTarget;
    if (el.clientHeight && el.scrollTop + el.clientHeight >= el.scrollHeight - 200) read();
    look();
    done.release();
  };
  const onward = (box, say, read) => () => {
    const side=boxes.indexOf(box), el=scrollerOf(box.current);
    if(!tall[side]) { give(el); read(); done.fresh(); } else el.scrollTop=0;
    const grown=box.current; // only this click moves the height; a measured one is set at once
    grown.setAttribute("data-grow",""); setTimeout(()=>grown.removeAttribute("data-grow"),400);
    setTall(was=>was.map((on,at)=>at===side ? !on : on));
    look();done.release();
  };

  const kinds = data?.kinds, described = kinds ? kinds.new + kinds.better + kinds.fixed > 0 : false;
  const [left, right] = views, below = (view, of) => view.below[of] || 0;
  const unreadKind = (kind) => kinds[kind] - (results?.rows || []).filter((row) => (row.recap ? row.recap.kind : "none") === kind).length;
  const leftParts = !data ? [] : today
    ? [[below(left, "today") + unreadToday, today.day === "none" ? "with no date" : dayName(today.day, clock).startsWith("Today") ? "today" : `on ${dayName(today.day, clock).split(" ")[0]}`], [below(left, "closed"), "closed"]]
    : [...["new", "better", "none"].map((kind) => [below(left, kind) + (results ? unreadKind(kind) : 0), kind === "none" ? (described ? "not described" : "") : kind]), [below(left, "fixed"), "fixed"], [below(left, "closed"), "closed"]];
  const daysBelow = below(right, "days") + unreadDays;
  const openName = shown.day && shown.day !== "none" ? `on ${dayName(shown.day, clock).split(" ")[0]}` : "with no date";
  const leftSay = countWords(leftParts);
  const rightSay = daysWords(right.openHead ? below(right, "open") : 0, openName, daysBelow);
  // one column: the left half's counts and the days; with nothing left above, what the right half would say
  const oneSay = leftSay ? countWords([...leftParts, [daysBelow, daysBelow === 1 ? "day" : "days"]]) : rightSay;
  const foot = (box,say,view,read,at = boxes.indexOf(box)) => { // `at`: whose words; one column has its own
    const side=boxes.indexOf(box);
    if(!tall[side] && !view.top) smallSay.current[at]=say;
    return data && size.value < 20 && (smallSay.current[at] || tall[side]) && <Foot say={smallSay.current[at]} expanded={tall[side]} below={tall[side] ? Object.values(view.below).reduce((a,b)=>a+b,0) : 0} onClick={onward(box,say,read)} />;
  };

  const rows = (kind) => (results?.rows || []).filter((row) => (row.recap ? row.recap.kind : "none") === kind)
    .map((row) => <div key={row.id} data-done-result><StoryRow row={row} now={clock} onLook={onLook} of={kind} /></div>);
  const group = (kind) => {
    if (!kinds[kind]) return null;
    const inside = kind === "fixed"
      ? <Fixes count={kinds.fixed} names={data.fixed} open={shown.fixed} toggle={toggle("fixed")} list={lists.fixed} more={failed ? undefined : () => done.more("fixed")} now={clock} onLook={onLook} />
      : rows(kind);
    if (kind !== "fixed" && !inside.length) return null; // its page is not read yet
    return <div data-done-group={kind} key={kind}>
      {described ? <Group name={GROUPS[kind]} count={kinds[kind]}>{inside}</Group> : inside}
    </div>;
  };
  const closedLine = (count, name, label, grouped) => <Closed grouped={grouped} label={label} count={count} open={shown[name]} toggle={toggle(name)} list={lists[name]} more={failed ? undefined : () => done.more(name)} of="closed" />;
  const line = failed && <p class="doc-failed" role="alert"><Icon name="alert" size={18} /> Could not load finished stories · <button type="button" class="lk" data-retry onClick={done.retry}>Try again</button></p>;

  return (
    <Section name="done" title="Done" foldRef={fold} inert={head.total === 0} {...headOf(head, seen.base, clock)} onOpen={setOpen}
      size={size.max > 1 ? size : null} sizeSay={`${size.value} rows`}>
      {!data && !failed && <div class="done-cols" data-waiting aria-hidden="true">{/* the room of the two halves' frame, from the head */}
        {head.open?.all > 0 && <div class="done-went"><div class="went-left"><div class="went-b">{waitRows(1)}</div></div></div>}
        <div class="done-half" data-half="left"><div class="gl" />{waitRows(Math.min(size.value, head.total || size.value))}{head.total > size.value + 1 && <div class="lf" />}</div>
        {head.total > size.value + 1 && <div class="done-one-foot"><div class="lf" /></div>}
      </div>}
      {data && <div class="done-cols" style={{ "--left": `${half.value}fr`, "--right": `${100 - half.value}fr`, "--high": `${high}px` }}>
        <Went data={data} meta={meta} clock={clock} />
        <div class="done-pair" ref={pair} onScroll={scrolled(() => { readLeft(); readRight(); })}>
          <div class="done-half" data-half="left">
            <div class="scroll" data-done-scroll data-under={left.top ? "" : undefined} ref={boxes[0]} onScroll={scrolled(readLeft)}>
              {data.report && <div class="done-report"><Report report={data.report} clock={clock} reports={reports} /></div>}
              {!today && Object.keys(GROUPS).map(group)}
              {!today && data.closed > 0 && closedLine(data.closed, "closed", described ? "Without a change of their own" : `${data.closed} closed without a change of their own`, described)}
              {today && <div data-done-group="today" data-day={today.day}>
                <Group name={dayName(today.day, clock)} count={today.merged ? `${today.merged} merged` : "none merged"}>
                  {lists[todayList]?.rows.map((row) => <div key={row.id} data-done-result><StoryRow hour row={row} now={clock} onLook={onLook} of="today" /></div>)}
                  {today.closed > 0 && closedLine(today.closed, todayClosed, `${today.closed} closed without a change of their own`)}
                </Group>
              </div>}
            </div>
            {foot(boxes[0], leftSay, left, readLeft)}
          </div>
          <div class="done-half" data-half="right">
            <div class="scroll" data-done-scroll data-under={right.top ? "" : undefined} ref={boxes[1]} onScroll={scrolled(readRight)}>
              {rest.length > 0 && <Days rows={rest} total={days.total - (today ? 1 : 0)} open={shown.day} onDay={toggleDay} lists={lists} shown={shown} toggle={toggle} more={done.more} failed={failed} now={clock} onLook={onLook} />}
            </div>
            {foot(boxes[1], rightSay, right, readRight)}
          </div>
        </div>
        <Splitter vertical size={half} step={2} unit={halfUnit} label="Width of the two halves" />
      </div>}
      {data && <div class="done-one-foot">{foot(boxes[0], oneSay, { ...left, below: { ...right.below, ...left.below } }, () => { readLeft(); readRight(); }, 2)}</div>}
      {line && <Foot>{line}</Foot>}
    </Section>
  );
}
