// The Done section under the Plan (docs/specs/done-section.md with done-section-look.md, #1194): how much is new since you last looked,
// and what each thing does for you. The head is drawn from `doneHead` of /api/state; the rows are read while it is open (use-done.js).
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Section, Segments, HeadSign } from "../Section.jsx";
import { Group } from "../Group.jsx";
import { Foot } from "../ListFoot.jsx";
import { useSize } from "../sizes.js";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { useDone } from "./use-done.js";
import { Closed, Fixes, StoryRow, Tick, factsOf } from "./Rows.jsx";
import { Days } from "./Days.jsx";
import { Went } from "./Went.jsx";
import { timeWords } from "./words.js";

const UNIT = 8, HIGH = 51, LOW = 17; // the handle's step; 408 px and the smallest height, in steps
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

/** How many stories and days lie under the view (a folded line counts the stories it holds), how far it is scrolled, its whole height and where its last whole row ends; 0 without a layout */
function measure(box, high) {
  const view = { below: 0, days: 0, top: box.scrollTop || 0, full: box.scrollHeight || 0, cut: 0 };
  if (!box.getBoundingClientRect || !box.clientHeight) return view;
  const from = box.getBoundingClientRect().top - view.top;
  for (const row of box.querySelectorAll(".done-r,.gl")) {
    const at = row.getBoundingClientRect(), bottom = Math.ceil(at.bottom - from);
    if (bottom <= high && row.matches(".done-r")) view.cut = Math.max(view.cut, bottom);
    if (row.matches(".done-r") && at.top - from >= view.top + box.clientHeight - 1) view[row.matches(".done-day-head") ? "days" : "below"] += Number(row.dataset.count ?? 1);
  }
  return view;
}

export function Done({ meta, clock, seen, onLook, reports }) {
  const head = meta.doneHead || {};
  const fold = useRef(null), box = useRef(null), hold = useRef(null);
  const [open, setOpen] = useState(false), [shown, setShown] = useState({}), [view, setView] = useState({ below: 0, days: 0, top: 0, full: 0, cut: 0 });
  hold.current = () => (box.current?.scrollTop || 0) > 0 || Object.values(shown).some(Boolean);
  const done = useDone(fold, open, seen.base || "", head.rev, hold);
  const { data, lists, failed } = done;
  const size = useSize("done", HIGH, LOW, Math.max(LOW, Math.ceil(view.full / UNIT)));
  const high = size.value * UNIT;
  const results = lists?.results, unread = results ? results.total - results.rows.length : 0;
  const days = lists?.days, unreadDays = days ? days.total - days.rows.length : 0;
  const onward20 = () => done.more(unread > 0 ? "results" : "days");
  // nothing new: the newest day stands open until you open or close one
  const openDay = shown.day !== undefined ? shown.day : data && !data.merged ? days?.rows[0]?.day : null;

  const look = () => {
    if (!box.current) return;
    const next = measure(box.current, high);
    if (Object.keys(next).some((key) => next[key] !== view[key])) setView(next);
  };
  useLayoutEffect(look);
  useLayoutEffect(() => { done.release(); }, [shown]);
  useLayoutEffect(() => { // the last row read comes into view: the next 20
    const last = [...(box.current?.querySelectorAll(unread > 0 ? "[data-done-result]" : "[data-day]") || [])].at(-1);
    if (!(unread || unreadDays) || !last) return undefined;
    const observer = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) queueMicrotask(onward20); }, { root: box.current, rootMargin: "200px" });
    observer.observe(last);
    return () => observer.disconnect();
  }, [results?.rows.length, unread > 0, days?.rows.length, unreadDays > 0]);
  useLayoutEffect(() => { // the open day's stories; a new visit has read no list yet
    if (openDay && lists && !lists[`merged&day=${openDay}`]) done.more(`merged&day=${openDay}`);
  }, [openDay, data]);

  const toggle = (name) => () => {
    setShown((was) => ({ ...was, [name]: !was[name] }));
    if (!shown[name] && !lists?.[name]) done.more(name);
  };
  const toggleDay = (day) => () => setShown((was) => ({ ...Object.fromEntries(Object.entries(was).filter(([name]) => !name.includes("&day="))), day: openDay === day ? null : day }));
  const scrolled = () => {
    const el = box.current;
    if (el.clientHeight && el.scrollTop + el.clientHeight >= el.scrollHeight - 200) onward20();
    look();
    done.release();
  };
  const stories = view.below + unread, below = stories || view.days + unreadDays; // the footer names what comes first below
  const onward = () => {
    const el = box.current;
    if (below > 0) { onward20(); el.scrollTop = (el.scrollTop || 0) + (el.clientHeight || 0); } else el.scrollTop = 0;
    scrolled();
  };

  const kinds = data?.kinds, described = kinds ? kinds.new + kinds.better + kinds.fixed > 0 : false;
  const rows = (kind) => (results?.rows || []).filter((row) => (row.recap ? row.recap.kind : "none") === kind)
    .map((row) => <div key={row.id} data-done-result><StoryRow row={row} now={clock} onLook={onLook} /></div>);
  const group = (kind) => {
    if (!kinds[kind]) return null;
    const inside = kind === "fixed"
      ? <Fixes count={kinds.fixed} names={data.fixed} open={shown.fixed} toggle={toggle("fixed")} list={lists.fixed} more={() => done.more("fixed")} now={clock} onLook={onLook} />
      : rows(kind);
    if (kind !== "fixed" && !inside.length) return null; // its page is not read yet
    return <div data-done-group={kind} key={kind}>
      {described ? <Group name={GROUPS[kind]} count={kind === "fixed" ? " " : kinds[kind]}>{inside}</Group> : inside}
    </div>;
  };
  const line = failed && <p class="doc-failed" role="alert"><Icon name="alert" size={18} /> Could not load finished stories · <button type="button" class="lk" data-retry onClick={done.retry}>Try again</button></p>;

  return (
    <Section name="done" title="Done" foldRef={fold} inert={head.total === 0} {...headOf(head, seen.base, clock)} onOpen={setOpen}
      size={data && view.full > LOW * UNIT ? size : null} unit={UNIT} sizeSay={`${high} px high`}>
      {!data && !failed && <div class="done-wait" aria-hidden="true"><i class="sk" /><i class="sk" /><i class="sk" /></div>}
      {data && <Went data={data} meta={meta} clock={clock} reports={reports} />}
      {data && <div class="scroll done-scroll" data-done-scroll data-under={view.top ? "" : undefined} ref={box} style={{ maxHeight: `${view.full > high && view.cut ? view.cut : high}px` }} onScroll={scrolled}>
        {!data.merged && <p class="done-r done-none">Nothing finished since {sinceWords(data.since, clock)}.</p>}
        {Object.keys(GROUPS).map(group)}
        {data.closed > 0 && <Closed count={data.closed} open={shown.closed} toggle={toggle("closed")} list={lists.closed} more={() => done.more("closed")} />}
        {days?.total > 0 && <Days list={days} open={openDay} onDay={toggleDay} lists={lists} shown={shown} toggle={toggle} more={done.more} now={clock} onLook={onLook} />}
      </div>}
      {line ? <div class="lf" data-list-foot>{line}</div> : data && (below > 0 || view.top > 0) && <Foot below={below} of={!stories && below > 0 ? "days" : undefined} onClick={onward} />}
    </Section>
  );
}
