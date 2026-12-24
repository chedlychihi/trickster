// The Checks page (docs/specs/story-window-checks.md, values 12 to 16): what is red or runs now, then what ran before by night and day.
// It reads GET /api/checks, again with every new state and every few seconds: a read of GitHub changes no state.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Frame } from "../shared/Frame.jsx";
import { Button } from "../shared/Button.jsx";
import { Icon } from "../shared/Icon.jsx";
import { plural } from "../shared/words.js";
import { Row } from "./Row.jsx";
import { Segments } from "../board/Section.jsx";
import { dayName, dayOf, fullOf, groupName, hhmm } from "./data.js";

const EVERY = 5000, GROUPS = 4, ROWS = 5;
const asked = () => new URLSearchParams(location.search);
const keep = (name, value) => {
  const url = new URL(location.href);
  if (value) url.searchParams.set(name, value); else url.searchParams.delete(name);
  history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
};

/** The page's data: `count` groups, and those the address's run needs */
function useChecks(meta, count) {
  const [data, setData] = useState(null), turn = useRef(0);
  const read = async () => {
    const mine = ++turn.current, run = asked().get("run");
    let whole;
    for (let from = 0; from < count; from += GROUPS) {
      let next;
      try {
        const answer = await fetch(`/api/checks?from=${from}${run && !from ? `&run=${encodeURIComponent(run)}` : ""}`);
        if (!answer.ok) return;
        next = await answer.json();
      } catch { return; } // the frame says that the connection is lost
      if (!whole) whole = next;
      else {
        const have = new Set(whole.groups.map((group) => `${group.night}${group.day}`));
        whole = { ...whole, older: next.older, groups: [...whole.groups, ...next.groups.filter((group) => !have.has(`${group.night}${group.day}`))] };
      }
    }
    if (mine === turn.current) setData(whole);
  };
  useEffect(() => { read(); const timer = setInterval(read, EVERY); return () => clearInterval(timer); }, [meta, count]);
  return data;
}

const Head = ({ title, answer, say, tones, sign }) => <summary>
  <span class="h-c"><Icon name="right" size={14} /></span><span class="h-i"><Icon name={sign} size={15} /></span>
  <span class="b h-id"><span>{title}</span><span>{answer}</span></span>
  <span class="h-mid">{tones.length > 0 && <Segments tones={tones.map((tone) => (tone === "work" ? undefined : tone))} />}{say && <span>{say}</span>}</span>
</summary>;

/** GitHub's state of the read: nothing to say when the last one is good and whole */
function note(github) {
  if (!github) return null;
  const when = (iso) => (new Date(iso).toDateString() === new Date().toDateString() ? hhmm(iso) : `${dayOf(Date.parse(iso))} ${hhmm(iso)}`);
  const parts = [];
  if (github.failed || !github.readAt) parts.push(`GitHub not read${github.readAt ? `, last read ${when(github.readAt)}` : ""}`);
  for (const hole of github.holes) parts.push(`GitHub not read from ${dayOf(Date.parse(hole.from))} ${hhmm(hole.from)} to ${dayOf(Date.parse(hole.to))} ${hhmm(hole.to)}`);
  return parts.length ? <p class="checks-note" data-github-note role="status">{parts.join(". ")}</p> : null;
}

export function Checks({ state, store }) {
  const [count, setCount] = useState(GROUPS), data = useChecks(state.meta, count);
  const [tab, setTab] = useState(() => (asked().get("tab") === "failed" ? "failed" : "all")), [query, setQuery] = useState("");
  const [open, setOpen] = useState(null), [shut, setShut] = useState([]), [more, setMore] = useState([]), [often, setOften] = useState(false);
  const linked = useRef(asked().get("run"));
  useEffect(() => {
    const keys = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[data-dialog]")) return;
      if (event.key === "/") { event.preventDefault(); document.querySelector("[data-search]")?.focus(); }
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);

  const now = data?.now || [], groups = data?.groups || [];
  const idOf = (row, group) => `${group ? `${group.night}${group.day}` : "now"}:${row.key}`;
  const all = [...now.map((row) => [row, null]), ...groups.flatMap((group) => group.rows.map((row) => [row, group]))];
  // ?run= opens the row that holds it, once
  useLayoutEffect(() => {
    if (!linked.current || !data) return;
    const found = all.find(([row]) => row.tries.some((one) => one.ids.includes(linked.current)));
    if (!found) return;
    setOpen(idOf(...found));
    if (found[1]) setMore((list) => [...list, `${found[1].night}${found[1].day}`]);
    linked.current = null;
  }, [data]);

  const toggle = (row, group, isOpen) => {
    const id = idOf(row, group);
    if (isOpen) { setShut((list) => [...list, id]); setOpen((was) => (was === id ? null : was)); keep("run", null); return; }
    setShut((list) => list.filter((one) => one !== id)); setOpen(id); keep("run", (row.tries.findLast((one) => one.running) || row.tries.at(-1)).id);
  };
  const rowOf = (row, group) => {
    const id = idOf(row, group), running = !group && row.tries.some((one) => one.running && one.source === "pc");
    // a running check of this PC stands open until closed: its lines and Stop are what one came for
    const isOpen = open === id || (running && !shut.includes(id));
    return <Row key={id} row={row} now={!group} open={isOpen} toggle={() => toggle(row, group, isOpen)} state={state} store={store} chosenRun={asked().get("run")} />;
  };
  const fits = (row) => `${fullOf(row)} ${row.branch || ""} ${row.story ? `#${row.story}` : ""} ${row.tries.map((one) => `${one.id} ${one.branch || ""}`).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase());
  const shown = groups.map((group) => ({ ...group, shown: group.rows.filter((row) => (tab !== "failed" || row.result === "failed") && fits(row)) })).filter((group) => group.shown.length || (tab === "all" && !query));

  const red = now.filter((row) => row.result === "failed").length, running = now.filter((row) => row.running).length;
  const github = data?.github, unread = Boolean(github) && (github.failed || !github.readAt || data.main?.state === "unread");
  const answer = now.length ? <>{red ? <span class="t-bad">{red} red</span> : "None red"}, {running ? `${running} running` : "none running"}</>
    : unread ? "GitHub not read" : !data?.any ? "No checks yet" : <span data-all-green>All green</span>;
  const mains = now.filter((row) => row.main).length;
  const who = [mains ? "main" : "", now.filter((row) => row.story).length ? plural(now.filter((row) => row.story).length, "story", "stories") : "",
    now.length - mains - now.filter((row) => row.story).length ? plural(now.length - mains - now.filter((row) => row.story).length, "branch", "branches") : ""].filter(Boolean).join(" and ");

  const total = groups.reduce((sum, group) => sum + group.total, 0), passed = groups.reduce((sum, group) => sum + group.passed, 0);
  const inNow = groups.reduce((sum, group) => sum + group.inNow, 0), oldest = groups.length ? dayName(groups.at(-1).day) : "";
  const failedRows = shown.reduce((sum, group) => sum + group.shown.length, 0);
  const mainRed = now.find((row) => row.main && row.since);
  const ended = (rows, result) => rows.filter((row) => row.result === result).length;
  // what did not pass, by name: the day's failed and stopped, then what stands in Now
  const notPassed = (failed, stopped, inNow, redNow, runningNow) => [failed ? `${failed} failed` : "", stopped ? `${stopped} stopped` : "",
    ...(redNow && runningNow ? [`${redNow} red and ${runningNow} running, above in Now`] // the two counts of the Now head; a row can be both
      : [redNow ? `${redNow} ${redNow === 1 ? "is" : "are"} red now, above in Now` : "", inNow - redNow ? `${inNow - redNow} in Now, above` : ""])];
  const listed = groups.flatMap((group) => group.rows), redNow = groups.reduce((sum, group) => sum + group.redNow, 0), runningNow = groups.reduce((sum, group) => sum + group.runningNow, 0);
  const summed = notPassed(ended(listed, "failed"), ended(listed, "stopped"), inNow, redNow, runningNow).filter(Boolean).join(", ");
  const sumOf = (group, at) => [`${[group.stories ? plural(group.stories, "story", "stories") : "", group.total - group.stories ? plural(group.total - group.stories, "branch", "branches") : ""].filter(Boolean).join(" and ")}: ${group.passed} passed`,
    ...notPassed(ended(group.rows, "failed"), ended(group.rows, "stopped"), group.inNow, group.redNow, group.runningNow)].filter(Boolean).join(", ") + (at === 0 && mainRed ? `. Main is red since ${hhmm(mainRed.since)}` : "");

  const tools = <label class="head-search"><span class="vh">Search checks</span><input data-search placeholder="Search checks" value={query} onInput={(event) => setQuery(event.currentTarget.value)} /><kbd>/</kbd></label>;
  const sub = <><div class="checks-tabs">{["all", "failed"].map((name) => <button type="button" data-checks-tab={name} aria-pressed={tab === name} key={name} onClick={() => { setTab(name); keep("tab", name === "failed" ? name : null); }}>{name === "all" ? "All" : "Failed"}</button>)}</div>
    {tab === "failed" && data && <span class="sub">{failedRows} ended red{oldest ? ` since ${oldest}` : ""}</span>}</>;

  return <Frame state={state} store={store} title="Checks" sub={sub} tools={tools} lostNote={state.age ? "Stop waits until the connection is back" : undefined}
    loading={<div class="checks-loading" data-skeleton><i class="sk" /><i class="sk" /></div>}>
    {!data ? <div class="checks-loading" data-skeleton><i class="sk" /><i class="sk" /></div> : <div class="checks k-checks" data-checks>
      {note(github)}
      <details class="s4" data-now open>
        <Head title="Now" sign="shield" answer={answer} say={who || (data.main?.state === "green" ? "main passes again" : undefined)} tones={now.length ? now.map((row) => (row.running ? "work" : "red")) : unread || !data.any ? [] : ["green"]} />
        {now.length > 0 && <div class="s-body">{now.map((row) => rowOf(row, null))}</div>}
      </details>
      {often ? <section class="s4 checks-often" data-often-list>
        <div class="checks-group-head"><h3>Fails most</h3><button type="button" class="btn" data-small data-often-back onClick={() => setOften(false)}>Back to the days</button></div>
        {data.often.map((part) => <div class="checks-often-row" key={part.name} data-often-part={part.name}><b>{part.name}</b><meter min="0" max={part.total} value={part.failed} aria-label={`${part.name} failures`} /><span>{part.failed} of {part.total} failed</span></div>)}
      </section> : <details class="s4" data-earlier open>
        <Head title="Earlier" sign="clock" answer={tab === "failed" ? `${failedRows} more ended red` : total ? `${passed} of ${total} passed since ${oldest}` : "Nothing yet"}
          say={tab === "failed" ? oldest && `since ${oldest}` : summed || undefined} tones={listed.filter((row) => tab !== "failed" || row.result === "failed").map((row) => (row.result === "failed" ? "red" : "green"))} />
        <div class="s-body">
          {shown.map((group, index) => {
            const key = `${group.night}${group.day}`, every = more.includes(key) || query || tab === "failed";
            const rows = every ? group.shown : group.shown.slice(0, ROWS), cut = group.shown.length - rows.length;
            return <div data-group key={key}>
              <div class="checks-group-head" data-group-head><h3>{groupName(group)}</h3><span>{tab === "failed" ? `${group.shown.length} of ${group.total}` : sumOf(group, index)}</span></div>
              {rows.map((row) => rowOf(row, group))}
              {cut > 0 && <button type="button" class="checks-more" data-more onClick={() => setMore((list) => [...list, key])}><Icon name="right" size={12} /> {cut} more {group.night ? "of this night" : "of this day"}</button>}
            </div>;
          })}
          {query && !shown.length && <p class="checks-none">No check matches “{query}”.</p>}
          {data.older && <button type="button" class="checks-more" data-older onClick={() => setCount(count + GROUPS)}><Icon name="right" size={12} /> Older days</button>}
          {data.often[0] && <div class="checks-most" data-often><Button control="fail-often" small onClick={() => setOften(true)}><span>Fails most: <b>{data.often[0].name}</b>, {data.often[0].failed} of its last {data.often[0].total} runs on this PC</span> <Icon name="right" size={12} /></Button></div>}
        </div>
      </details>}
    </div>}
  </Frame>;
}
